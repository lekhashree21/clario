# Clario — Communication Assessment Agent (PRD)

## Original problem statement
Build a full-stack Communication Assessment Agent web application:
- Backend accepts audio upload, transcribes via Gemini (chosen over Whisper), analyzes for clarity, filler words, pace (WPM), grammar, and generates coaching feedback. Persists attempts in MongoDB. Exposes history endpoint.
- Frontend (React + Tailwind) with landing, record (MediaRecorder + timer + playback), results (circular gauge + stat cards + feedback + transcript), history/dashboard (table + recharts line chart), sidebar navigation.
- Modern blue/teal UI, rounded cards, mobile responsive.
- Environment vars for GEMINI_API_KEY and MONGODB_URI.
- Include a Dockerfile.

## Architecture
- **Backend**: FastAPI (`/app/backend/server.py`) + `google-genai` SDK, gemini-2.5-flash multimodal audio → single-call JSON scoring.
- **Frontend**: React 19 + Tailwind + shadcn/ui + Recharts + lucide-react.
- **DB**: MongoDB via Motor (async), collection `attempts`.
- **Deployment**: Two separate Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile` + `nginx.conf`).

## User personas
- Interviewees / candidates preparing for a verbal round.
- Founders/PMs practising pitches.
- Non-native English speakers wanting delivery feedback.

## Core requirements (static)
- Single-user, no-auth.
- Blue/teal palette (`#0B2B36` primary, `#009DAE` accent).
- All interactive elements have `data-testid`.
- All /api routes prefixed with `/api`.

## Implemented (Feb 2026)
- **Backend endpoints** (all under `/api`): `GET /`, `POST /analyze` (multipart audio + duration), `GET /history`, `GET /attempts/{id}`, `DELETE /attempts/{id}`, `GET /stats`.
- **Gemini integration**: `google.genai.Client` with `gemini-2.5-flash`, `response_mime_type=application/json`, robust JSON extraction.
- **Frontend pages**: `/` Landing, `/record` (MediaRecorder), `/results/:id`, `/dashboard`, `/history`.
- **UI**: Fixed sidebar (mobile hamburger), circular SVG score ring, stat cards, recharts LineChart trend (overall + clarity), history table with view + delete.
- **Docker**: separate Dockerfiles + nginx config for frontend static build.
- Verified end-to-end by testing agent (7/7 backend flows PASS, live Gemini call succeeded).

## Backlog
- **P1**: streaming analysis (SSE) so users see partial transcript while Gemini generates.
- **P1**: shareable public link for a result (viral loop for practising groups).
- **P2**: multi-language support / language auto-detect.
- **P2**: prompt-driven "topics to practise" (e.g., interview cards).
- **P2**: per-attempt tags + filters in history.
- **P2**: comparison view (diff two attempts side-by-side).
- **P2**: Weekly progress email digest (Resend).
