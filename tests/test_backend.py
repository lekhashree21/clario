import asyncio
import os

os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ.setdefault("DB_NAME", "test_db")
os.environ.setdefault("GEMINI_API_KEY", "test-key")

from fastapi import HTTPException
from fastapi.testclient import TestClient

import backend.server as server


client = TestClient(server.app)


class DummyCollection:
    def __init__(self, captured):
        self.captured = captured

    async def insert_one(self, doc):
        self.captured.update(doc)


def test_analyze_returns_star_and_confidence_fields(monkeypatch):
    async def fake_analyze(audio_bytes, mime_type, duration_sec):
        return {
            "transcript": "I led a project and delivered it on time.",
            "clarity": 84,
            "filler_words": 2,
            "pace_wpm": 140,
            "grammar": 88,
            "overall": 86,
            "strengths": ["Clear structure"],
            "feedback": ["Trim fillers"],
            "summary": "Solid delivery.",
            "confidence": 8,
            "star_breakdown": {
                "situation": True,
                "task": True,
                "action": True,
                "result": True,
                "missing_note": "The answer did not include a clear lesson learned.",
            },
        }

    captured = {}
    monkeypatch.setattr(server, "analyze_audio_with_gemini", fake_analyze)
    monkeypatch.setattr(server, "db", type("DummyDB", (), {"attempts": DummyCollection(captured)})())

    response = client.post(
        "/api/analyze",
        files={"audio": ("sample.wav", b"fake-audio", "audio/wav")},
        data={"duration_sec": "3.5"},
    )

    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["confidence"] == 8
    assert payload["star_breakdown"]["situation"] is True
    assert payload["star_breakdown"]["missing_note"] == "The answer did not include a clear lesson learned."
    assert captured["confidence"] == 8
    assert captured["star_breakdown"]["result"] is True


def test_analyze_falls_back_when_gemini_is_quota_exceeded(monkeypatch):
    def raise_quota(**kwargs):
        raise HTTPException(status_code=429, detail="Gemini quota exceeded")

    monkeypatch.setattr(server, "_gemini_generate", raise_quota)

    result = asyncio.run(server.analyze_audio_with_gemini(b"fake", "audio/wav", 3.0))

    assert result["transcript"] == ""
    assert result["summary"].startswith("Fallback")
    assert result["overall"] >= 0


def test_analyze_returns_result_even_when_database_is_unavailable(monkeypatch):
    async def fake_analyze(audio_bytes, mime_type, duration_sec):
        return {
            "transcript": "I delivered the launch on time.",
            "clarity": 80,
            "filler_words": 1,
            "pace_wpm": 130,
            "grammar": 85,
            "overall": 82,
            "strengths": ["Clear structure"],
            "feedback": ["Keep it concise"],
            "summary": "Good delivery.",
            "confidence": 7,
            "star_breakdown": {
                "situation": True,
                "task": True,
                "action": True,
                "result": True,
                "missing_note": "",
            },
        }

    async def fail_insert(self, doc):
        raise RuntimeError("db down")

    monkeypatch.setattr(server, "analyze_audio_with_gemini", fake_analyze)
    monkeypatch.setattr(server, "db", type("DummyDB", (), {"attempts": type("DummyCollection", (), {"insert_one": fail_insert})()})())

    response = client.post(
        "/api/analyze",
        files={"audio": ("sample.wav", b"fake-audio", "audio/wav")},
        data={"duration_sec": "3.5"},
    )

    assert response.status_code == 200, response.text
    assert response.json()["transcript"] == "I delivered the launch on time."
