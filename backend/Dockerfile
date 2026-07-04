# Backend Dockerfile - FastAPI + Gemini
FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8001

# Runtime env is expected to be provided:
#   MONGO_URL, DB_NAME, GEMINI_API_KEY, CORS_ORIGINS
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8001"]
