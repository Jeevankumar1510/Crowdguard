import io
import os
import re
import uuid
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pydantic import BaseModel

try:
    from pypdf import PdfReader
except Exception:  # pragma: no cover
    PdfReader = None

try:
    from docx import Document as DocxDocument
except Exception:  # pragma: no cover
    DocxDocument = None

try:
    from qdrant_client import QdrantClient
    from qdrant_client.models import Distance, PointStruct, VectorParams
except Exception:  # pragma: no cover
    QdrantClient = None
    Distance = None
    PointStruct = None
    VectorParams = None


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
    query: str
    limit: int = 5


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
    def __init__(self) -> None:
        self.chunks: list[RAGChunk] = []
        self.documents: dict[str, str] = {}
        self.qdrant_client: Any | None = None
        self.qdrant_collection = os.getenv("QDRANT_COLLECTION", "crowdguard_knowledge")
        self._initialize_qdrant()

    def _initialize_qdrant(self) -> None:
        if QdrantClient is None or not os.getenv("QDRANT_URL"):
            self.qdrant_client = None
            return
        try:
            self.qdrant_client = QdrantClient(url=os.getenv("QDRANT_URL"), api_key=os.getenv("QDRANT_API_KEY"))
            self.qdrant_client.get_collection(self.qdrant_collection)
        except Exception:
            self.qdrant_client = None

    def ingest_text(self, document_name: str, content: str, source_path: str, section: str = "overview") -> list[RAGChunk]:
        text = content.strip()
        if not text:
            return []
        chunks = self._chunk_text(document_name, text, source_path, section)
        self.chunks.extend(chunks)
        self.documents[document_name] = source_path
        return chunks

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
                    id=f"{uuid.uuid4().hex[:12]}",
                    document_name=document_name,
                    source_path=source_path,
                    chunk_index=index,
                    section=section,
                    page=None,
                    text=segment,
                )
            )
        return chunks

    @staticmethod
    def _keyword_tokens(value: str) -> list[str]:
        return TOKEN_RE.findall(value.lower())

    @staticmethod
    def _build_vector(query: str, chunk: RAGChunk) -> float:
        query_tokens = Counter(HybridRAGIndex._keyword_tokens(query))
        chunk_tokens = Counter(HybridRAGIndex._keyword_tokens(chunk.text))
        if not query_tokens or not chunk_tokens:
            return 0.0
        numerator = sum(query_tokens[token] * chunk_tokens[token] for token in set(query_tokens) & set(chunk_tokens))
        denom_left = sum(value * value for value in query_tokens.values()) ** 0.5
        denom_right = sum(value * value for value in chunk_tokens.values()) ** 0.5
        if denom_left == 0 or denom_right == 0:
            return 0.0
        return numerator / (denom_left * denom_right)

    @staticmethod
    def _bm25_score(query: str, chunk: RAGChunk) -> float:
        query_terms = HybridRAGIndex._keyword_tokens(query)
        if not query_terms:
            return 0.0
        doc_terms = HybridRAGIndex._keyword_tokens(chunk.text)
        if not doc_terms:
            return 0.0
        doc_freq = Counter(doc_terms)
        total_terms = max(1, len(doc_terms))
        score = 0.0
        for term in set(query_terms):
            tf = doc_freq.get(term, 0)
            if tf == 0:
                continue
            score += (tf / (total_terms + 1.0)) * (1.0 + (1.0 if term in query_terms else 0.0))
        return score

    def retrieve(self, query: str, limit: int = 5) -> list[KnowledgeSearchResult]:
        if not query.strip():
            return []
        limit = max(1, int(limit))

        scored_chunks: list[tuple[float, RAGChunk]] = []
        for chunk in self.chunks:
            bm25 = self._bm25_score(query, chunk)
            semantic = self._build_vector(query, chunk)
            combined = bm25 + semantic
            scored_chunks.append((combined, chunk))

        ranked_chunks = sorted(scored_chunks, key=lambda item: item[0], reverse=True)

        results: list[KnowledgeSearchResult] = []
        for score, chunk in ranked_chunks[:limit]:
            excerpt = chunk.text[:280]
            results.append(
                KnowledgeSearchResult(
                    chunk_id=chunk.id,
                    document_name=chunk.document_name,
                    page=chunk.page,
                    section=chunk.section,
                    excerpt=excerpt,
                    score=round(score, 5),
                    source=chunk.source_path,
                    citation_valid=bool(chunk.source_path),
                )
            )
        return results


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
