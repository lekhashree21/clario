import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
export const API = BACKEND_URL ? `${BACKEND_URL}/api` : "/api";

export const api = axios.create({ baseURL: API });

export const analyzeAudio = async (blob, durationSec) => {
  const form = new FormData();
  const ext = blob.type.includes("webm") ? "webm" : "wav";
  form.append("audio", blob, `recording.${ext}`);
  form.append("duration_sec", String(durationSec));
  const { data } = await api.post("/analyze", form, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 120000,
  });
  return data;
};

export const fetchHistory = async () => (await api.get("/history")).data;
export const fetchAttempt = async (id) => (await api.get(`/attempts/${id}`)).data;
export const deleteAttempt = async (id) => (await api.delete(`/attempts/${id}`)).data;
export const fetchStats = async () => (await api.get("/stats")).data;
export const fetchInsights = async () => (await api.get("/analytics/insights")).data;

// Mock Interview
export const interviewStart = async () => (await api.post("/interview/start")).data;
export const interviewRespond = async (sessionId, blob) => {
  const form = new FormData();
  form.append("session_id", sessionId);
  const ext = blob.type.includes("webm") ? "webm" : "wav";
  form.append("audio", blob, `answer.${ext}`);
  const { data } = await api.post("/interview/respond", form, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 180000,
  });
  return data;
};
export const interviewSessions = async () => (await api.get("/interview/sessions")).data;
export const interviewSession = async (id) => (await api.get(`/interview/session/${id}`)).data;
export const interviewDelete = async (id) => (await api.delete(`/interview/session/${id}`)).data;
