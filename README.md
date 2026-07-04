# Communication Assessment Agent

A full-stack app that analyzes voice recordings and returns clarity, filler-word count, pace (WPM), grammar score, and AI coaching feedback — powered by **Google Gemini** multimodal audio analysis.

## Stack
- **Backend**: FastAPI (`/app/backend/server.py`) + `google-genai` SDK
- **Frontend**: React + Tailwind + Recharts + shadcn/ui
- **Database**: MongoDB (Motor async)

## Environment Variables

`backend/.env`
```
MONGO_URL=mongodb://localhost:27017
DB_NAME=test_database
GEMINI_API_KEY=<your Gemini API key>
CORS_ORIGINS=*
```

`frontend/.env`
```
REACT_APP_BACKEND_URL=<your backend URL>
```

## API Endpoints
- `POST /api/analyze` – multipart audio upload → returns `Attempt`
- `GET  /api/history` – list of attempts (newest first)
- `GET  /api/attempts/{id}` – single attempt
- `DELETE /api/attempts/{id}`
- `GET  /api/stats` – aggregate stats

## Docker
Separate Dockerfiles are provided.

```
# Backend
docker build -t clario-backend ./backend
docker run -p 8001:8001 --env-file ./backend/.env clario-backend

# Frontend
docker build -t clario-frontend \
  --build-arg REACT_APP_BACKEND_URL=http://localhost:8001 ./frontend
docker run -p 3000:80 clario-frontend
```

## Local (Supervisor is already used in dev)
Hot-reload is on. Restart if `.env` changes:
`sudo supervisorctl restart backend`
