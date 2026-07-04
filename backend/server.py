import os
import uuid
import json
import logging
import base64
from pathlib import Path
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException, Form
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, ConfigDict
from dotenv import load_dotenv

from google import genai
from google.genai import types as gtypes


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="Communication Assessment Agent")
api = APIRouter(prefix="/api")


# --------------------- Models ---------------------
class AttemptScores(BaseModel):
    clarity: int
    filler_words: int
    pace_wpm: int
    grammar: int
    overall: int


class Attempt(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    duration_sec: float = 0.0
    transcript: str = ""
    scores: AttemptScores
    filler_breakdown: dict = Field(default_factory=dict)
    feedback: List[str] = Field(default_factory=list)
    strengths: List[str] = Field(default_factory=list)
    summary: str = ""


# --------------------- Gemini logic ---------------------
ANALYSIS_PROMPT = """You are a professional communication coach. Analyze the attached voice recording of a person speaking.

Return ONLY a strict JSON object matching this schema (no markdown, no code fences):
{
  "transcript": "verbatim transcript of the speech",
  "clarity": <integer 0-100, how clear and articulate>,
  "filler_words": <integer, total count of filler words like um, uh, like, actually, basically, you know, so, right>,
  "filler_breakdown": {"um": 0, "uh": 0, "like": 0, "actually": 0, "basically": 0, "you know": 0, "so": 0},
  "pace_wpm": <integer, words per minute>,
  "grammar": <integer 0-100>,
  "overall": <integer 0-100 weighted composite>,
  "strengths": ["<3 short bullet strengths>"],
  "feedback": ["<3-5 short actionable improvement bullets>"],
  "summary": "<one-sentence overall summary>"
}

Base pace_wpm on the actual audio duration if audible. If the audio is silent/inaudible, return zeros and a message in summary."""


def _extract_json(text: str) -> dict:
    """Robust JSON extraction from LLM text."""
    text = text.strip()
    if text.startswith("```"):
        # strip fences
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()
    # find first { and last }
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("No JSON object in response")
    return json.loads(text[start : end + 1])


async def analyze_audio_with_gemini(audio_bytes: bytes, mime_type: str, duration_sec: float) -> dict:
    if not GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")

    gclient = genai.Client(api_key=GEMINI_API_KEY)

    audio_part = gtypes.Part.from_bytes(data=audio_bytes, mime_type=mime_type)

    prompt = ANALYSIS_PROMPT + f"\n\nRecording duration (seconds): {duration_sec:.1f}"

    try:
        response = gclient.models.generate_content(
            model="gemini-2.5-flash",
            contents=[audio_part, prompt],
            config=gtypes.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.3,
            ),
        )
        raw = response.text or ""
        return _extract_json(raw)
    except Exception as e:
        logger.exception("Gemini analysis failed: %s", e)
        raise HTTPException(status_code=502, detail=f"Gemini analysis failed: {e}")


# --------------------- Endpoints ---------------------
@api.get("/")
async def root():
    return {"message": "Communication Assessment Agent API", "status": "ok"}


@api.post("/analyze", response_model=Attempt)
async def analyze(
    audio: UploadFile = File(...),
    duration_sec: float = Form(0.0),
):
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio upload")

    mime = audio.content_type or "audio/webm"
    # Gemini supports: audio/wav, audio/mp3, audio/aiff, audio/aac, audio/ogg, audio/flac
    # webm from browser: map ogg-container-like -> use audio/ogg if webm; Gemini also accepts audio/webm
    if mime not in {"audio/wav", "audio/mp3", "audio/mpeg", "audio/aiff", "audio/aac", "audio/ogg", "audio/flac", "audio/webm"}:
        mime = "audio/webm"

    data = await analyze_audio_with_gemini(audio_bytes, mime, duration_sec)

    scores = AttemptScores(
        clarity=int(data.get("clarity", 0)),
        filler_words=int(data.get("filler_words", 0)),
        pace_wpm=int(data.get("pace_wpm", 0)),
        grammar=int(data.get("grammar", 0)),
        overall=int(data.get("overall", 0)),
    )

    attempt = Attempt(
        duration_sec=duration_sec,
        transcript=str(data.get("transcript", "")).strip(),
        scores=scores,
        filler_breakdown=dict(data.get("filler_breakdown", {})),
        feedback=list(data.get("feedback", []))[:8],
        strengths=list(data.get("strengths", []))[:5],
        summary=str(data.get("summary", "")).strip(),
    )

    doc = attempt.model_dump()
    await db.attempts.insert_one(doc)
    return attempt


@api.get("/history", response_model=List[Attempt])
async def history(limit: int = 100):
    docs = await db.attempts.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return docs


@api.get("/attempts/{attempt_id}", response_model=Attempt)
async def get_attempt(attempt_id: str):
    doc = await db.attempts.find_one({"id": attempt_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Attempt not found")
    return doc


@api.delete("/attempts/{attempt_id}")
async def delete_attempt(attempt_id: str):
    res = await db.attempts.delete_one({"id": attempt_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Attempt not found")
    return {"deleted": True}


@api.get("/stats")
async def stats():
    total = await db.attempts.count_documents({})
    if total == 0:
        return {"total": 0, "avg_overall": 0, "best_overall": 0, "avg_filler": 0}
    pipeline = [
        {
            "$group": {
                "_id": None,
                "avg_overall": {"$avg": "$scores.overall"},
                "best_overall": {"$max": "$scores.overall"},
                "avg_filler": {"$avg": "$scores.filler_words"},
            }
        }
    ]
    agg = await db.attempts.aggregate(pipeline).to_list(1)
    row = agg[0] if agg else {}
    return {
        "total": total,
        "avg_overall": round(row.get("avg_overall", 0) or 0, 1),
        "best_overall": int(row.get("best_overall", 0) or 0),
        "avg_filler": round(row.get("avg_filler", 0) or 0, 1),
    }


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def _shutdown():
    client.close()
