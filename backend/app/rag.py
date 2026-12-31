import io
import hashlib
import os
import re
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from httpx import HTTPError
from pydantic import BaseModel, Field
from qdrant_client import QdrantClient
from qdrant_client.http.exceptions import ApiException, ResponseHandlingException
from qdrant_client.models import Distance, PointStruct, VectorParams
from sqlalchemy.exc import SQLAlchemyError

from app.config import get_settings
from app.database import SessionLocal
from app.models import SafetyDocument, SafetyDocumentChunk

try:
    from pypdf import PdfReader
except Exception:  # pragma: no cover
    PdfReader = None

try:
    from docx import Document as DocxDocument
except Exception:  # pragma: no cover
    DocxDocument = None

TOKEN_RE = re.compile(r"[a-z0-9]+(?:['-][a-z0-9]+)?")


@dataclass
class RAGChunk:
    id: str
    document_name: str
    source_path: str
    chunk_index: int
    section: str
    page: int | None
    text: str
    metadata: dict[str, Any] = field(default_factory=dict)


class KnowledgeSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2048)
    limit: int = Field(default=5, ge=1, le=20)


class KnowledgeSearchResult(BaseModel):
    chunk_id: str
    document_name: str
    page: int | None = None
    section: str = "overview"
    excerpt: str
    score: float
    source: str
    citation_valid: bool = True


class HybridRAGIndex:
    vector_size = 384

    def __init__(self) -> None:
        settings = get_settings()
        self.qdrant_collection = os.getenv("QDRANT_COLLECTION", "crowdguard_knowledge")
        self.embedding_model = settings.embedding_model
        self.qdrant_client = (
            QdrantClient(location=":memory:")
            if settings.environment == "test"
            else QdrantClient(url=settings.qdrant_url, api_key=os.getenv("QDRANT_API_KEY"))
        )
        self._embedding_model: Any | None = None

    @property
    def encoder(self) -> Any:
        if self._embedding_model is None:
            if get_settings().environment == "test":
                self._embedding_model = "test"
            else:
                from fastembed import TextEmbedding

                self._embedding_model = TextEmbedding(model_name=self.embedding_model)
        return self._embedding_model

    def _embed(self, text: str) -> list[float]:
        if get_settings().environment == "test":
            values = [0.0] * self.vector_size
            for token in TOKEN_RE.findall(text.casefold()):
                digest = hashlib.sha256(token.encode("utf-8")).digest()
                index = int.from_bytes(digest[:4], "big") % self.vector_size
                values[index] += 1.0 if digest[4] & 1 else -1.0
            magnitude = sum(value * value for value in values) ** 0.5
            return [value / magnitude for value in values] if magnitude else values
        return next(iter(self.encoder.embed([text]))).tolist()

    def initialize(self) -> None:
        for attempt in range(30):
            try:
                collection_exists = self.qdrant_client.collection_exists(self.qdrant_collection)
                break
            except (ApiException, ResponseHandlingException, HTTPError):
                if attempt == 29:
                    raise
                time.sleep(1)
        if not collection_exists:
            self.qdrant_client.create_collection(
                collection_name=self.qdrant_collection,
                vectors_config=VectorParams(size=self.vector_size, distance=Distance.COSINE),
            )
        session = SessionLocal()
        try:
            chunks = session.query(SafetyDocumentChunk).all()
            if chunks:
                self.qdrant_client.upsert(
                    collection_name=self.qdrant_collection,
                    points=[
                        PointStruct(
                            id=chunk.id,
                            vector=self._embed(chunk.text),
                            payload={"chunk_id": chunk.id},
                        )
                        for chunk in chunks
                    ],
                    wait=True,
                )
        finally:
            session.close()

    def health(self) -> dict[str, object]:
        session = SessionLocal()
        try:
            document_count = session.query(SafetyDocument).count()
            chunk_count = session.query(SafetyDocumentChunk).count()
            return {
                "ready": self.qdrant_client.collection_exists(self.qdrant_collection),
                "document_count": document_count,
                "chunk_count": chunk_count,
            }
        finally:
            session.close()

    def ingest_text(
        self,
        document_name: str,
        content: str,
        source_path: str,
        section: str = "overview",
    ) -> list[RAGChunk]:
        text = content.strip()
        if not text:
            return []
        chunks = self._chunk_text(document_name, text, source_path, section)
        checksum = hashlib.sha256(text.encode("utf-8")).hexdigest()
        previous_chunk_ids: list[str] = []
        session = SessionLocal()
        try:
            document = session.query(SafetyDocument).filter(SafetyDocument.title == document_name).first()
            if document is not None and document.checksum == checksum:
                return self._load_document_chunks(session, document_name)
            if document is None:
                document = SafetyDocument(
                    title=document_name,
                    source=source_path,
                    checksum=checksum,
                    created_at=datetime.now(timezone.utc).replace(tzinfo=None),
                )
                session.add(document)
            else:
                previous_chunk_ids = [
                    chunk_id
                    for (chunk_id,) in session.query(SafetyDocumentChunk.id)
                    .filter(SafetyDocumentChunk.document_name == document_name)
                    .all()
                ]
                document.source = source_path
                document.checksum = checksum
                document.created_at = datetime.now(timezone.utc).replace(tzinfo=None)
                session.query(SafetyDocumentChunk).filter(
                    SafetyDocumentChunk.document_name == document_name
                ).delete(synchronize_session=False)
            session.add_all(
                [
                    SafetyDocumentChunk(
                        id=chunk.id,
                        document_name=chunk.document_name,
                        source_path=chunk.source_path,
                        chunk_index=chunk.chunk_index,
                        section=chunk.section,
                        page=chunk.page,
                        text=chunk.text,
                    )
                    for chunk in chunks
                ]
            )
            session.commit()
        except SQLAlchemyError:
            session.rollback()
            raise
        finally:
            session.close()

        if previous_chunk_ids:
            self.qdrant_client.delete(
                collection_name=self.qdrant_collection,
                points_selector=previous_chunk_ids,
                wait=True,
            )
        self.qdrant_client.upsert(
            collection_name=self.qdrant_collection,
            points=[
                PointStruct(
                    id=chunk.id,
                    vector=self._embed(chunk.text),
                    payload={"chunk_id": chunk.id},
                )
                for chunk in chunks
            ],
            wait=True,
        )
        return chunks

    @staticmethod
    def _load_document_chunks(session: Any, document_name: str) -> list[RAGChunk]:
        return [
            RAGChunk(
                id=chunk.id,
                document_name=chunk.document_name,
                source_path=chunk.source_path,
                chunk_index=chunk.chunk_index,
                section=chunk.section,
                page=chunk.page,
                text=chunk.text,
            )
            for chunk in session.query(SafetyDocumentChunk)
            .filter(SafetyDocumentChunk.document_name == document_name)
            .order_by(SafetyDocumentChunk.chunk_index)
            .all()
        ]

    @staticmethod
    def _chunk_text(document_name: str, text: str, source_path: str, section: str = "overview") -> list[RAGChunk]:
        chunk_size = 600
        overlap = 120
        paragraphs = re.split(r"\n\s*\n+", text)
        segments: list[str] = []
        for paragraph in paragraphs:
            if not paragraph.strip():
                continue
            segments.extend(_split_by_window(paragraph, chunk_size, overlap))

        chunks: list[RAGChunk] = []
        for index, segment in enumerate(segments[:25]):
            segment = segment.strip()
            if not segment:
                continue
            chunks.append(
                RAGChunk(
                    id=uuid.uuid4().hex,
                    document_name=document_name,
                    source_path=source_path,
                    chunk_index=index,
                    section=section,
                    page=None,
                    text=segment,
                )
            )
        return chunks

    def retrieve(self, query: str, limit: int = 5) -> list[KnowledgeSearchResult]:
        if not query.strip():
            return []
        limit = min(20, max(1, int(limit)))
        matches = self.qdrant_client.query_points(
            collection_name=self.qdrant_collection,
            query=self._embed(query),
            limit=limit,
            with_payload=True,
        ).points
        chunk_ids = [str(match.payload["chunk_id"]) for match in matches if match.payload and match.payload.get("chunk_id")]
        if not chunk_ids:
            return []
        session = SessionLocal()
        try:
            chunks = {
                chunk.id: chunk
                for chunk in session.query(SafetyDocumentChunk)
                .filter(SafetyDocumentChunk.id.in_(chunk_ids))
                .all()
            }
            return [
                KnowledgeSearchResult(
                    chunk_id=chunk.id,
                    document_name=chunk.document_name,
                    page=chunk.page,
                    section=chunk.section,
                    excerpt=chunk.text[:280],
                    score=round(match.score, 5),
                    source=chunk.source_path,
                    citation_valid=bool(chunk.source_path),
                )
                for match in matches
                if (chunk := chunks.get(str(match.payload["chunk_id"]))) is not None
            ]
        finally:
            session.close()


def _split_by_window(text: str, chunk_size: int, overlap: int) -> list[str]:
    words = text.split()
    if not words:
        return []
    windows: list[str] = []
    start = 0
    while start < len(words):
        end = min(len(words), start + chunk_size)
        window = " ".join(words[start:end])
        windows.append(window)
        if end == len(words):
            break
        start += max(1, chunk_size - overlap)
    return windows


def extract_text_from_upload(filename: str, contents: bytes) -> tuple[str, str]:
    suffix = Path(filename).suffix.lower()
    if suffix in {".txt", ".md", ".markdown"}:
        return contents.decode("utf-8", errors="ignore"), "text"
    if suffix == ".pdf":
        if PdfReader is None:
            raise RuntimeError("PyPDF is not installed. Add pypdf to the backend requirements.")
        reader = PdfReader(io.BytesIO(contents))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n\n".join(pages), "pdf"
    if suffix == ".docx":
        if DocxDocument is None:
            raise RuntimeError("python-docx is not installed.")
        document = DocxDocument(io.BytesIO(contents))
        paragraphs = [paragraph.text for paragraph in document.paragraphs]
        return "\n".join(paragraphs), "docx"
    raise ValueError(f"Unsupported knowledge document type: {suffix}")


def seed_default_knowledge(index: HybridRAGIndex | None = None) -> HybridRAGIndex:
    rag_index = index or build_rag_index()
    default_docs = {
        "crowdguard_operations_manual.txt": """
        CrowdGuard AI monitors crowd density, zone occupancy, and motion anomalies in real time.
        If the total occupancy exceeds 85% of the safe threshold for a site, trigger a review alert.
        Operators should verify camera health before escalating an incident because degraded streams can hide motion spikes.
        Escalation paths include security dispatch, medical support, and controlled evacuation if the crowd behavior becomes erratic.
        """,
        "emergency_response_policy.md": """
        ## Safety briefing
        The site should maintain clear egress routes and avoid blocking doorways during crowded conditions.
        If fire or smoke is detected, notify the incident commander and route staff to the nearest safe exit.
        CrowdGuard AI can support situational awareness by highlighting crowd hotspots and camera health deviations.
        """,
    }
    for document_name, content in default_docs.items():
        rag_index.ingest_text(document_name, content, f"embedded://{document_name}", section="operations")
    return rag_index


def build_rag_index() -> HybridRAGIndex:
    return HybridRAGIndex()
