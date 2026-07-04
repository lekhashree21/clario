import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mic, Square, Play, Pause, RotateCcw, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { analyzeAudio } from "../lib/api";

const MAX_SEC = 120;

function formatTime(s) {
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const sec = Math.floor(s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
}

export default function Record() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("idle"); // idle | recording | recorded | analyzing
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const mediaRecRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const audioRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);// eslint-disable-line react-hooks/exhaustive-deps

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const b = new Blob(chunksRef.current, { type: "audio/webm" });
        setBlob(b);
        setAudioUrl(URL.createObjectURL(b));
        setStatus("recorded");
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      mediaRecRef.current = rec;
      setSeconds(0);
      setStatus("recording");
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_SEC) { stopRecording(); return MAX_SEC; }
          return s + 1;
        });
      }, 1000);
    } catch (e) {
      console.error(e);
      toast.error("Microphone access denied. Please enable mic permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
      mediaRecRef.current.stop();
    }
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const resetAll = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setBlob(null);
    setAudioUrl(null);
    setSeconds(0);
    setStatus("idle");
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) audioRef.current.pause();
    else audioRef.current.play();
  };

  const handleAnalyze = async () => {
    if (!blob) return;
    setStatus("analyzing");
    try {
      const data = await analyzeAudio(blob, seconds);
      toast.success("Analysis complete");
      navigate(`/results/${data.id}`, { state: { attempt: data } });
    } catch (e) {
      console.error(e);
      const msg = e?.response?.data?.detail || "Analysis failed. Please try again.";
      toast.error(msg);
      setStatus("recorded");
    }
  };

  const isRecording = status === "recording";
  const isAnalyzing = status === "analyzing";

  return (
    <div className="max-w-3xl mx-auto pb-16 fade-up" data-testid="record-page">
      <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#009DAE]">Session</p>
      <h1 className="font-display text-3xl md:text-4xl font-semibold text-[#0B2B36] mt-2">Record your speech</h1>
      <p className="text-slate-600 mt-2 max-w-lg">
        Aim for 20–60 seconds. Speak naturally — describe your work, pitch an idea,
        or read a paragraph aloud.
      </p>

      <div className="mt-10 relative bg-white border border-slate-200 rounded-2xl p-8 md:p-14 flex flex-col items-center overflow-hidden">
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none"
          style={{ backgroundImage: 'url(https://images.unsplash.com/photo-1617994452722-4145e196248b?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2OTV8MHwxfHNlYXJjaHwxfHxhYnN0cmFjdCUyMHNvdW5kJTIwd2F2ZSUyMGRhdGElMjB2aXN1YWxpemF0aW9ufGVufDB8fHx8MTc4MzE1NzQ3Nnww&ixlib=rb-4.1.0&q=85)', backgroundSize: 'cover' }} />

        {/* Timer */}
        <div className="relative z-10 text-center">
          <p className="text-xs uppercase tracking-[0.28em] text-slate-400">
            {status === "idle" ? "Ready" : status === "recording" ? "Recording" : status === "recorded" ? "Ready to analyze" : "Analyzing"}
          </p>
          <p className="font-display text-6xl md:text-7xl font-semibold text-[#0B2B36] mt-2 tabular-nums" data-testid="record-timer">
            {formatTime(seconds)}
          </p>
          <p className="text-xs text-slate-400 mt-1">max {MAX_SEC / 60} min</p>
        </div>

        {/* Waveform indicator */}
        <div className="relative z-10 mt-8 h-14 flex items-end gap-1.5">
          {Array.from({ length: 22 }).map((_, i) => (
            <span
              key={i}
              className={`w-1.5 rounded-full ${isRecording ? "wave-bar bg-[#009DAE]" : "bg-slate-200"}`}
              style={{ height: isRecording ? `${20 + ((i * 7) % 40)}px` : "8px", animationDelay: `${i * 0.06}s` }}
            />
          ))}
        </div>

        {/* Controls */}
        <div className="relative z-10 mt-10 flex flex-col items-center gap-6">
          {status === "idle" && (
            <button
              onClick={startRecording}
              data-testid="record-button"
              className="w-24 h-24 rounded-full bg-[#EF4444] text-white flex items-center justify-center shadow-[0_12px_40px_rgba(239,68,68,0.35)] hover:bg-[#DC2626] hover:scale-105 active:scale-95 transition-transform"
              aria-label="Start recording"
            >
              <Mic size={32} strokeWidth={2} />
            </button>
          )}

          {isRecording && (
            <button
              onClick={stopRecording}
              data-testid="stop-button"
              className="record-pulse w-24 h-24 rounded-full bg-[#EF4444] text-white flex items-center justify-center hover:bg-[#DC2626] transition-colors"
              aria-label="Stop recording"
            >
              <Square size={28} strokeWidth={2} fill="currentColor" />
            </button>
          )}

          {status === "recorded" && audioUrl && (
            <div className="w-full max-w-md flex flex-col items-center gap-5">
              <div className="w-full flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-full px-4 py-2">
                <button
                  onClick={togglePlay}
                  data-testid="playback-toggle"
                  className="w-10 h-10 rounded-full bg-[#0B2B36] text-white flex items-center justify-center hover:bg-[#133D4D]"
                  aria-label="Play recording"
                >
                  {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
                </button>
                <audio
                  ref={audioRef}
                  src={audioUrl}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                  className="hidden"
                />
                <p className="text-sm text-slate-600 flex-1">Recording · {formatTime(seconds)}</p>
                <button
                  onClick={resetAll}
                  data-testid="reset-button"
                  className="w-9 h-9 rounded-full text-slate-500 hover:bg-slate-200 flex items-center justify-center"
                  aria-label="Discard recording"
                >
                  <RotateCcw size={16} />
                </button>
              </div>

              <button
                onClick={handleAnalyze}
                data-testid="analyze-button"
                className="inline-flex items-center gap-2 bg-[#0B2B36] text-white rounded-full px-8 py-3.5 font-medium hover:bg-[#133D4D] transition-colors"
              >
                <Sparkles size={18} /> Analyze with Gemini
              </button>
            </div>
          )}

          {isAnalyzing && (
            <div className="flex flex-col items-center gap-3 text-slate-600" data-testid="analyzing-state">
              <Loader2 size={28} className="animate-spin text-[#009DAE]" />
              <p>Transcribing and scoring your speech…</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
