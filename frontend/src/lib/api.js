import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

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
