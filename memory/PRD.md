# Clario — Communication Assessment Agent (PRD)

## Original problem statement
Full-stack Communication Assessment Agent. Users record voice → backend transcribes + scores with Gemini → results, history, dashboard. Additive features requested: Mock Interview Mode (multi-round adaptive Gemini interviewer) and a Real-Time Analytics Dashboard with personalized coaching insights.

## Architecture
- **Backend**: FastAPI + `google-genai` (`gemini-2.5-flash`) + Motor(Mongo).
- **Frontend**: React 19 + Tailwind + Recharts + shadcn/ui + lucide-react.
- **DB Collections**: `attempts` (single-question), `interview_sessions` (mock interview).
- **Deployment**: Separate `backend/Dockerfile` and `frontend/Dockerfile` (+ nginx).

## Implemented — session-by-session

### v1 (Feb 2026)
- Single-question flow: Landing → Record (MediaRecorder) → `/api/analyze` (Gemini audio) → Results (circular gauge + stat cards + feedback + transcript).
- History/Dashboard with recharts LineChart + table.
- `/api/analyze` `/api/history` `/api/attempts/{id}` GET/DELETE `/api/stats`.
- Testing agent PASSED 7/7 backend flows.

### v2 (Feb 2026) — Mock Interview Mode
- Backend: `/api/interview/start`, `/api/interview/respond` (audio + session_id), `/api/interview/session/{id}`, `/api/interview/sessions`, `/api/interview/session/{id}` DELETE.
- 4-round adaptive flow: Gemini generates a follow-up question after each answer based on the full conversation history.
- On the 4th answer, generates a final_summary (overall_score, clarity_trend, confidence_trend, strengths, weaknesses, final_verdict).
- Frontend: `/interview` (start + record + follow-up chain + speech synthesis for read-aloud), `/interview/session/:id` (summary with recharts trend + expandable Q&A), `/interview/history` (list of past sessions).
- Sidebar link added.

### v3 (Feb 2026) — Real-Time Analytics Insights
- Backend: `GET /api/analytics/insights` returns week-over-week (filler_words / clarity / confidence with % change), best_attempt, weakest_area (with per-metric averages), Gemini-generated insight bullets + focus_recommendation. Gracefully returns `has_data:false` when < 2 sessions.
- Frontend: `InsightsPanel` at the top of Dashboard/History — 4 cards (WoW, Best attempt with deep-link, Focus area, Coaching insights with dark accent card).
- Existing table + trend chart preserved unchanged.
- 429 handling: Gemini quota errors surface as HTTP 429 (fast-fail) instead of tripping the 30s ingress 502.
- Testing agent: 16/16 planned checks PASSED (rounds 3-4 blocked by external Gemini free-tier daily quota, not a code issue).

## Backlog
- **P1**: Streaming (SSE) partial transcripts while Gemini processes.
- **P1**: Shareable public link per result.
- **P1**: STAR-method scoring (Situation/Task/Action/Result) as a distinct rubric — *never implemented yet*.
- **P2**: Multi-language / language auto-detect.
- **P2**: Attempt tags + comparison view.
- **P2**: Weekly email digest (Resend).
