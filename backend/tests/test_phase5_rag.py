from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_knowledge_search_returns_seeded_results() -> None:
    response = client.post("/api/v1/knowledge/search", json={"query": "crowd density threshold", "limit": 3})

    assert response.status_code == 200
    results = response.json()
    assert isinstance(results, list)
    assert len(results) > 0
    assert results[0]["document_name"]
    assert results[0]["excerpt"]


def test_knowledge_upload_endpoint_indexes_text() -> None:
    response = client.post(
        "/api/v1/knowledge/upload",
        files={"file": ("safety_notes.txt", b"Medical support should be dispatched when crowd density exceeds safe thresholds.")},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "indexed"
    assert payload["chunks_ingested"] >= 1
