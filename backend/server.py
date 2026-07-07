import os
import uuid
import json
import logging
import base64
from pathlib import Path
from datetime import datetime, timezone, timedelta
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

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "clario_db")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")

client = AsyncIOMotorClient(MONGO_URL, serverSelectionTimeoutMS=2000)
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
    confidence: int = 0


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
    confidence: int = 0
    star_breakdown: dict = Field(default_factory=dict)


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
  "confidence": <integer 1-10, how assertive and confident the delivery sounds>,
  "star_breakdown": {
    "situation": <boolean>,
    "task": <boolean>,
    "action": <boolean>,
    "result": <boolean>,
    "missing_note": "<short note if any STAR element is missing>"
  },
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


def _is_transient_gemini_error(err: Exception) -> bool:
    """Retry on 5xx/network/timeout; do NOT retry on 4xx (quota, bad request)."""
    msg = str(err)
    if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower():
        return False
    if "400" in msg or "INVALID_ARGUMENT" in msg or "PERMISSION_DENIED" in msg or "403" in msg:
        return False
    transient_markers = (
        "500", "502", "503", "504",
        "INTERNAL", "UNAVAILABLE", "DEADLINE_EXCEEDED",
        "timeout", "Timeout", "ConnectionError", "ConnectionReset",
        "Temporary", "TransientError",
    )
    return any(m in msg for m in transient_markers) or isinstance(err, (TimeoutError, ConnectionError))


def _gemini_generate(*, model: str, contents, config, max_attempts: int = 3, base_delay: float = 0.75):
    """Call Gemini generate_content with retry on transient errors (5xx/network/timeout).
    Fast-fails on 4xx (quota, bad request). Sleeps with exponential backoff between attempts.
    """
    import time
    gclient = _gemini_client()
    last_err: Optional[Exception] = None
    for attempt in range(1, max_attempts + 1):
        try:
            return gclient.models.generate_content(model=model, contents=contents, config=config)
        except Exception as e:
            last_err = e
            if not _is_transient_gemini_error(e) or attempt == max_attempts:
                raise
            delay = base_delay * (2 ** (attempt - 1))
            logger.warning("Transient Gemini error (attempt %d/%d), retrying in %.2fs: %s",
                           attempt, max_attempts, delay, e)
            time.sleep(delay)
    # unreachable
    raise last_err  # type: ignore


async def analyze_audio_with_gemini(audio_bytes: bytes, mime_type: str, duration_sec: float) -> dict:
    if not GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")

    audio_part = gtypes.Part.from_bytes(data=audio_bytes, mime_type=mime_type)
    prompt = ANALYSIS_PROMPT + f"\n\nRecording duration (seconds): {duration_sec:.1f}"

    try:
        response = _gemini_generate(
            model="gemini-2.0-flash",
            contents=[audio_part, prompt],
            config=gtypes.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.3,
            ),
        )
        raw = response.text or ""
        return _extract_json(raw)
    except Exception as e:
        msg = str(e)
        if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower():
            return {
                "transcript": "",
                "clarity": 0,
                "filler_words": 0,
                "filler_breakdown": {},
                "pace_wpm": 0,
                "grammar": 0,
                "overall": 0,
                "confidence": 0,
                "star_breakdown": {
                    "situation": False,
                    "task": False,
                    "action": False,
                    "result": False,
                    "missing_note": "Gemini quota exceeded. Please try again later.",
                },
                "strengths": [],
                "feedback": ["Gemini quota exceeded. Please try again later."],
                "summary": "Fallback analysis: Gemini quota exceeded. Please try again later.",
            }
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

    try:
        data = await analyze_audio_with_gemini(audio_bytes, mime, duration_sec)

        confidence = max(0, min(10, int(data.get("confidence", 0))))
        star_breakdown = {
            "situation": bool(data.get("star_breakdown", {}).get("situation", False)),
            "task": bool(data.get("star_breakdown", {}).get("task", False)),
            "action": bool(data.get("star_breakdown", {}).get("action", False)),
            "result": bool(data.get("star_breakdown", {}).get("result", False)),
            "missing_note": str(data.get("star_breakdown", {}).get("missing_note", "")).strip(),
        }

        scores = AttemptScores(
            clarity=int(data.get("clarity", 0)),
            filler_words=int(data.get("filler_words", 0)),
            pace_wpm=int(data.get("pace_wpm", 0)),
            grammar=int(data.get("grammar", 0)),
            overall=int(data.get("overall", 0)),
            confidence=confidence,
        )

        attempt = Attempt(
            duration_sec=duration_sec,
            transcript=str(data.get("transcript", "")).strip(),
            scores=scores,
            filler_breakdown=dict(data.get("filler_breakdown", {})),
            feedback=list(data.get("feedback", []))[:8],
            strengths=list(data.get("strengths", []))[:5],
            summary=str(data.get("summary", "")).strip(),
            confidence=confidence,
            star_breakdown=star_breakdown,
        )

        doc = attempt.model_dump()
        try:
            await db.attempts.insert_one(doc)
        except Exception as exc:
            logger.exception("Failed to store attempt: %s", exc)
            logger.warning("Continuing without persisting attempt because MongoDB is unavailable")
        return attempt
    except Exception as exc:
        logger.exception("Failed to build analysis response: %s", exc)
        return Attempt(
            duration_sec=duration_sec,
            transcript="",
            scores=AttemptScores(
                clarity=0,
                filler_words=0,
                pace_wpm=0,
                grammar=0,
                overall=0,
                confidence=0,
            ),
            filler_breakdown={},
            feedback=[f"Analysis unavailable: {exc}"],
            strengths=[],
            summary="Analysis unavailable due to a backend error.",
            confidence=0,
            star_breakdown={
                "situation": False,
                "task": False,
                "action": False,
                "result": False,
                "missing_note": str(exc)[:200],
            },
        )


@api.get("/history", response_model=List[Attempt])
async def history(limit: int = 100):
    try:
        docs = await db.attempts.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    except Exception as exc:
        logger.exception("Failed to read attempt history: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    return docs


@api.get("/attempts/{attempt_id}", response_model=Attempt)
async def get_attempt(attempt_id: str):
    try:
        doc = await db.attempts.find_one({"id": attempt_id}, {"_id": 0})
    except Exception as exc:
        logger.exception("Failed to read attempt: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    if not doc:
        raise HTTPException(status_code=404, detail="Attempt not found")
    return doc


@api.delete("/attempts/{attempt_id}")
async def delete_attempt(attempt_id: str):
    try:
        res = await db.attempts.delete_one({"id": attempt_id})
    except Exception as exc:
        logger.exception("Failed to delete attempt: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Attempt not found")
    return {"deleted": True}


@api.get("/stats")
async def stats():
    try:
        total = await db.attempts.count_documents({})
    except Exception as exc:
        logger.exception("Failed to read attempt stats: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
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


# =========================================================================
# Mock Interview Mode (additive)
# =========================================================================

TOTAL_INTERVIEW_ROUNDS = 4

INTERVIEW_STARTERS = [
    "Tell me about yourself and what drives you professionally.",
    "Walk me through a recent project you're proud of.",
    "Describe a challenge you overcame at work and what you learned.",
    "Why are you interested in this role, and what makes you a strong fit?",
    "Tell me about a time you disagreed with a teammate and how you resolved it.",
]


class InterviewStartResponse(BaseModel):
    session_id: str
    question: str
    round: int
    total_rounds: int


class InterviewRespondResponse(BaseModel):
    session_id: str
    round: int
    total_rounds: int
    status: str  # in-progress | completed
    transcript: str
    per_answer: dict  # {clarity, filler_words, confidence, feedback}
    next_question: Optional[str] = None
    final_summary: Optional[dict] = None


class InterviewSession(BaseModel):
    model_config = ConfigDict(extra="ignore")
    session_id: str
    status: str = "in-progress"
    created_at: str
    updated_at: str
    questions_and_answers: List[dict] = Field(default_factory=list)
    final_summary: Optional[dict] = None


def _gemini_client():
    if not GEMINI_API_KEY:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")
    return genai.Client(api_key=GEMINI_API_KEY)


def _gemini_text_json(prompt: str) -> dict:
    try:
        resp = _gemini_generate(
            model="gemini-2.0-flash",
            contents=[prompt],
            config=gtypes.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.6,
            ),
        )
        return _extract_json(resp.text or "")
    except HTTPException:
        raise
    except Exception as e:
        msg = str(e)
        if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower():
            raise HTTPException(status_code=429, detail="Gemini quota exceeded. Please try again later.")
        logger.exception("Gemini text call failed: %s", e)
        raise HTTPException(status_code=502, detail=f"Gemini call failed: {e}")


ANSWER_ANALYSIS_PROMPT = """You are a professional interview coach. Analyze the attached audio of a candidate's answer to the interview question below.

Question: {question}

Return ONLY strict JSON (no markdown, no code fences):
{{
  "transcript": "verbatim transcript",
  "clarity": <int 0-100>,
  "filler_words": <int total count of um/uh/like/actually/basically/you know/so>,
  "confidence": <int 0-100 how confident the delivery sounds>,
  "feedback": "<one concise sentence of advice>"
}}

If the audio is silent/inaudible, return zeros and a transcript of "" and feedback explaining that."""


NEXT_QUESTION_PROMPT = """You are an interviewer conducting a mock interview.
So far you have asked and received these Q&A pairs:

{history}

The candidate just answered your latest question with this transcript:
"{last_answer}"

Ask ONE natural, contextual follow-up question that probes deeper into their most recent answer (like a real interviewer). Do NOT restart with a generic question. Do NOT number it. Keep it under 30 words.

Return ONLY strict JSON:
{{ "question": "<the follow-up question>" }}"""


FINAL_SUMMARY_PROMPT = """You are a professional interview coach summarising a full mock interview.

Here is the transcript of the {n} rounds:

{full}

Return ONLY strict JSON:
{{
  "overall_score": <int 0-100 weighted composite>,
  "clarity_trend": [<int 0-100 for each round in order>],
  "confidence_trend": [<int 0-100 for each round in order>],
  "strengths": ["<up to 4 short bullets>"],
  "weaknesses": ["<up to 4 short bullets>"],
  "final_verdict": "<2-3 sentences of coaching wrap-up>"
}}"""


async def _analyze_answer(audio_bytes: bytes, mime: str, question: str) -> dict:
    audio_part = gtypes.Part.from_bytes(data=audio_bytes, mime_type=mime)
    prompt = ANSWER_ANALYSIS_PROMPT.format(question=question)
    try:
        resp = _gemini_generate(
            model="gemini-2.0-flash",
            contents=[audio_part, prompt],
            config=gtypes.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.3,
            ),
        )
        return _extract_json(resp.text or "")
    except Exception as e:
        msg = str(e)
        if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower():
            raise HTTPException(status_code=429, detail="Gemini quota exceeded. Please try again later.")
        logger.exception("Gemini answer analysis failed: %s", e)
        raise HTTPException(status_code=502, detail=f"Gemini analysis failed: {e}")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@api.post("/interview/start", response_model=InterviewStartResponse)
async def interview_start():
    import random
    starter = random.choice(INTERVIEW_STARTERS)
    session_id = str(uuid.uuid4())
    now = _now_iso()
    doc = {
        "session_id": session_id,
        "status": "in-progress",
        "created_at": now,
        "updated_at": now,
        "questions_and_answers": [{"round": 1, "question": starter, "answer": None}],
        "final_summary": None,
    }
    try:
        await db.interview_sessions.insert_one(doc)
    except Exception as exc:
        logger.exception("Failed to create interview session: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    return InterviewStartResponse(
        session_id=session_id, question=starter, round=1, total_rounds=TOTAL_INTERVIEW_ROUNDS
    )


@api.post("/interview/respond", response_model=InterviewRespondResponse)
async def interview_respond(
    session_id: str = Form(...),
    audio: UploadFile = File(...),
):
    try:
        session = await db.interview_sessions.find_one({"session_id": session_id}, {"_id": 0})
    except Exception as exc:
        logger.exception("Failed to read interview session: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found")
    if session.get("status") == "completed":
        raise HTTPException(status_code=400, detail="Session already completed")

    qas: List[dict] = session.get("questions_and_answers", [])
    # Find the last pending question (answer is None)
    pending = next((q for q in qas if q.get("answer") is None), None)
    if not pending:
        raise HTTPException(status_code=400, detail="No pending question to respond to")

    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio upload")
    mime = audio.content_type or "audio/webm"
    if mime not in {"audio/wav", "audio/mp3", "audio/mpeg", "audio/aiff", "audio/aac",
                    "audio/ogg", "audio/flac", "audio/webm"}:
        mime = "audio/webm"

    analysis = await _analyze_answer(audio_bytes, mime, pending["question"])

    per_answer = {
        "transcript": str(analysis.get("transcript", "")).strip(),
        "clarity": int(analysis.get("clarity", 0)),
        "filler_words": int(analysis.get("filler_words", 0)),
        "confidence": int(analysis.get("confidence", 0)),
        "feedback": str(analysis.get("feedback", "")).strip(),
    }

    pending["answer"] = per_answer
    current_round = pending["round"]

    status = "in-progress"
    next_question_text: Optional[str] = None
    final_summary: Optional[dict] = None

    if current_round >= TOTAL_INTERVIEW_ROUNDS:
        # generate final summary
        full_lines = []
        for qa in qas:
            ans = qa.get("answer") or {}
            full_lines.append(f"Q{qa['round']}: {qa['question']}\nA{qa['round']}: {ans.get('transcript', '')}")
        prompt = FINAL_SUMMARY_PROMPT.format(n=TOTAL_INTERVIEW_ROUNDS, full="\n\n".join(full_lines))
        final_summary = _gemini_text_json(prompt)
        status = "completed"
    else:
        # generate follow-up
        history_lines = []
        for qa in qas:
            ans = qa.get("answer") or {}
            history_lines.append(f"Q: {qa['question']}\nA: {ans.get('transcript', '(pending)')}")
        prompt = NEXT_QUESTION_PROMPT.format(
            history="\n\n".join(history_lines),
            last_answer=per_answer["transcript"] or "(silent/inaudible)",
        )
        next_q = _gemini_text_json(prompt).get("question", "").strip()
        if not next_q:
            next_q = "Can you tell me more about that?"
        next_question_text = next_q
        qas.append({"round": current_round + 1, "question": next_q, "answer": None})

    try:
        await db.interview_sessions.update_one(
            {"session_id": session_id},
            {"$set": {
                "questions_and_answers": qas,
                "status": status,
                "updated_at": _now_iso(),
                "final_summary": final_summary,
            }},
        )
    except Exception as exc:
        logger.exception("Failed to update interview session: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc

    return InterviewRespondResponse(
        session_id=session_id,
        round=current_round,
        total_rounds=TOTAL_INTERVIEW_ROUNDS,
        status=status,
        transcript=per_answer["transcript"],
        per_answer=per_answer,
        next_question=next_question_text,
        final_summary=final_summary,
    )


@api.get("/interview/sessions")
async def interview_sessions_list(limit: int = 100):
    try:
        docs = await db.interview_sessions.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    except Exception as exc:
        logger.exception("Failed to list interview sessions: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    # provide compact summaries
    out = []
    for d in docs:
        fs = d.get("final_summary") or {}
        out.append({
            "session_id": d["session_id"],
            "status": d.get("status", "in-progress"),
            "created_at": d.get("created_at"),
            "updated_at": d.get("updated_at"),
            "rounds": len(d.get("questions_and_answers", [])),
            "overall_score": fs.get("overall_score"),
        })
    return out


@api.get("/interview/session/{session_id}")
async def interview_session_detail(session_id: str):
    try:
        doc = await db.interview_sessions.find_one({"session_id": session_id}, {"_id": 0})
    except Exception as exc:
        logger.exception("Failed to read interview session detail: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    if not doc:
        raise HTTPException(status_code=404, detail="Interview session not found")
    return doc


@api.delete("/interview/session/{session_id}")
async def interview_session_delete(session_id: str):
    try:
        res = await db.interview_sessions.delete_one({"session_id": session_id})
    except Exception as exc:
        logger.exception("Failed to delete interview session: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Interview session not found")
    return {"deleted": True}


# =========================================================================
# Analytics & Insights
# =========================================================================

INSIGHTS_PROMPT = """You are a warm, specific communication coach.
Given this user's practice statistics, write encouraging coaching insights.

Stats:
{stats}

Return ONLY strict JSON:
{{
  "insights": ["<2-3 short, specific, encouraging sentences (each a full sentence)>"],
  "focus_recommendation": "<one clear sentence: what to practice next>"
}}"""


def _pct_change(curr: float, prev: float) -> Optional[float]:
    if prev == 0:
        return None
    return round(((curr - prev) / prev) * 100, 1)


def _avg(nums: List[float]) -> float:
    return round(sum(nums) / len(nums), 1) if nums else 0.0


@api.get("/analytics/insights")
async def analytics_insights():
    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)
    two_weeks_ago = now - timedelta(days=14)

    # Pull attempts + interview sessions
    try:
        attempts = await db.attempts.find({}, {"_id": 0}).to_list(1000)
        sessions = await db.interview_sessions.find({"status": "completed"}, {"_id": 0}).to_list(1000)
    except Exception as exc:
        logger.exception("Failed to read analytics data: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable") from exc

    # Flatten interview per-answer analyses into per-attempt-like objects
    interview_flat = []
    for s in sessions:
        for qa in s.get("questions_and_answers", []):
            ans = qa.get("answer") or {}
            if ans:
                interview_flat.append({
                    "created_at": s.get("updated_at") or s.get("created_at"),
                    "clarity": ans.get("clarity", 0),
                    "filler_words": ans.get("filler_words", 0),
                    "confidence": ans.get("confidence", 0),
                    "grammar": None,
                })

    # Standardise attempts
    attempt_flat = []
    for a in attempts:
        s = a.get("scores", {}) or {}
        attempt_flat.append({
            "id": a.get("id"),
            "created_at": a.get("created_at"),
            "clarity": s.get("clarity", 0),
            "filler_words": s.get("filler_words", 0),
            "confidence": s.get("confidence", 0),
            "grammar": s.get("grammar", 0),
            "overall": s.get("overall", 0),
        })

    total_events = len(attempt_flat) + len(interview_flat)
    if total_events < 2:
        return {
            "has_data": False,
            "message": "Keep practicing to unlock personalized insights. Record at least 2 sessions to see your trends.",
            "week_over_week": None,
            "best_attempt": None,
            "weakest_area": None,
            "insights": [],
            "focus_recommendation": None,
        }

    # --- Week-over-week
    def _in_window(item, start, end):
        try:
            dt = datetime.fromisoformat(item["created_at"])
        except Exception:
            return False
        return start <= dt < end

    combined = attempt_flat + interview_flat
    this_week = [c for c in combined if _in_window(c, week_ago, now)]
    last_week = [c for c in combined if _in_window(c, two_weeks_ago, week_ago)]

    def _bucket_avg(bucket, key):
        vals = [b[key] for b in bucket if b.get(key) is not None]
        return _avg(vals)

    wow = {
        "this_week": {
            "count": len(this_week),
            "filler_words": _bucket_avg(this_week, "filler_words"),
            "clarity": _bucket_avg(this_week, "clarity"),
            "confidence": _bucket_avg(this_week, "confidence"),
        },
        "last_week": {
            "count": len(last_week),
            "filler_words": _bucket_avg(last_week, "filler_words"),
            "clarity": _bucket_avg(last_week, "clarity"),
            "confidence": _bucket_avg(last_week, "confidence"),
        },
        "change_pct": {
            "filler_words": _pct_change(_bucket_avg(this_week, "filler_words"),
                                         _bucket_avg(last_week, "filler_words")),
            "clarity": _pct_change(_bucket_avg(this_week, "clarity"),
                                    _bucket_avg(last_week, "clarity")),
            "confidence": _pct_change(_bucket_avg(this_week, "confidence"),
                                       _bucket_avg(last_week, "confidence")),
        },
    }

    # --- Best attempt
    best_attempt = None
    if attempt_flat:
        best = max(attempt_flat, key=lambda a: a.get("overall", 0))
        best_attempt = {
            "id": best["id"],
            "created_at": best["created_at"],
            "overall": best["overall"],
            "clarity": best["clarity"],
        }

    # --- Weakest recurring area (normalise fillers to a "score" so lower fillers = better)
    all_clarity = [c["clarity"] for c in combined if c.get("clarity") is not None]
    all_fillers = [c["filler_words"] for c in combined if c.get("filler_words") is not None]
    all_conf = [c["confidence"] for c in combined if c.get("confidence") is not None]
    all_gram = [a["grammar"] for a in attempt_flat if a.get("grammar") is not None]

    # Convert filler count to a 0-100 score inversely (cap at 20 fillers = 0)
    filler_score_equiv = _avg([max(0, 100 - min(20, f) * 5) for f in all_fillers]) if all_fillers else 100

    metric_scores = {
        "clarity": _avg(all_clarity) or 100,
        "filler_words": filler_score_equiv,
        "confidence": _avg(all_conf) if all_conf else 100,
        "grammar": _avg(all_gram) if all_gram else 100,
    }
    weakest_key = min(metric_scores, key=lambda k: metric_scores[k])
    weakest_area = {
        "metric": weakest_key,
        "score": metric_scores[weakest_key],
        "all_scores": {k: round(v, 1) for k, v in metric_scores.items()},
    }

    # --- Gemini insights
    stats_blob = {
        "total_sessions": total_events,
        "attempts": len(attempt_flat),
        "interview_answers": len(interview_flat),
        "week_over_week": wow,
        "best_overall": best_attempt.get("overall") if best_attempt else None,
        "average_metric_scores": weakest_area["all_scores"],
        "weakest_area": weakest_key,
    }
    try:
        gres = _gemini_text_json(INSIGHTS_PROMPT.format(stats=json.dumps(stats_blob, indent=2)))
        insights = list(gres.get("insights", []))[:3]
        focus = str(gres.get("focus_recommendation", "")).strip()
    except HTTPException as e:
        logger.warning("Insights Gemini call failed: %s", e.detail)
        insights = [
            "You're building a real practice habit — each session sharpens delivery.",
            f"Your weakest area right now is {weakest_key.replace('_', ' ')} — small, targeted drills will move the needle fast.",
        ]
        focus = f"Focus your next 3 sessions on {weakest_key.replace('_', ' ')}."

    return {
        "has_data": True,
        "message": None,
        "week_over_week": wow,
        "best_attempt": best_attempt,
        "weakest_area": weakest_area,
        "insights": insights,
        "focus_recommendation": focus,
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
