import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mic, Square, Loader2, Sparkles, MessageCircle, ArrowRight, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { interviewStart, interviewRespond } from "../lib/api";

function formatTime(s) {
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const sec = Math.floor(s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
}

export default function Interview() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState("intro"); // intro | question | recording | analyzing | done
  const [session, setSession] = useState(null); // {session_id, question, round, total_rounds}
  const [seconds, setSeconds] = useState(0);
  const [transcripts, setTranscripts] = useState([]); // {round, question, transcript, per_answer}
  const mediaRecRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
  }, []);

  const speak = (text) => {
    try {
      if (!window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.98;
      window.speechSynthesis.speak(u);
    } catch {}
  };

  const beginSession = async () => {
    try {
      setPhase("analyzing");
      const s = await interviewStart();
      setSession(s);
      setPhase("question");
      speak(s.question);
    } catch (e) {
      toast.error("Could not start interview");
      setPhase("intro");
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        await submitAnswer(blob);
      };
      rec.start();
      mediaRecRef.current = rec;
      setSeconds(0);
      setPhase("recording");
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= 90) { stopRecording(); return 90; }
          return s + 1;
        });
      }, 1000);
    } catch (e) {
      toast.error("Microphone access denied");
    }
  };

  const stopRecording = () => {
    if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") mediaRecRef.current.stop();
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const submitAnswer = async (blob) => {
    setPhase("analyzing");
    try {
      const res = await interviewRespond(session.session_id, blob);
      setTranscripts((t) => [...t, {
        round: res.round,
        question: session.question,
        transcript: res.transcript,
        per_answer: res.per_answer,
      }]);
      if (res.status === "completed") {
        toast.success("Interview complete!");
        navigate(`/interview/session/${session.session_id}`);
        return;
      }
      setSession((s) => ({ ...s, question: res.next_question, round: res.round + 1 }));
      setPhase("question");
      speak(res.next_question);
    } catch (e) {
      const msg = e?.response?.data?.detail || "Failed to analyze answer";
      toast.error(msg);
      setPhase("question");
    }
  };

  return (
    <div className="max-w-3xl mx-auto pb-16 fade-up" data-testid="interview-page">
      <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#009DAE]">Mock Interview Mode</p>
      <h1 className="font-display text-3xl md:text-4xl font-semibold text-[#0B2B36] mt-2">
        4-round AI interview
      </h1>
      <p className="text-slate-600 mt-2 max-w-lg">
        The AI asks a question, listens to your answer, then follows up like a real interviewer.
      </p>

      {phase === "intro" && (
        <div className="mt-10 bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E0F7FA] flex items-center justify-center">
            <MessageCircle size={22} className="text-[#009DAE]" />
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#0B2B36] mt-5">Ready to interview?</h2>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
            You'll answer 4 questions out loud. Aim for 30–60 seconds per answer.
          </p>
          <button
            onClick={beginSession}
            data-testid="interview-start"
            className="mt-6 inline-flex items-center gap-2 bg-[#0B2B36] text-white rounded-full px-7 py-3 font-medium hover:bg-[#133D4D]"
          >
            <Sparkles size={16} /> Start interview <ArrowRight size={16} />
          </button>
        </div>
      )}

      {phase !== "intro" && session && (
        <div className="mt-10">
          {/* Progress */}
          <div className="flex items-center gap-2" data-testid="interview-progress">
            {Array.from({ length: session.total_rounds }).map((_, i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded-full ${
                  i + 1 < session.round ? "bg-[#009DAE]" : i + 1 === session.round ? "bg-[#0B2B36]" : "bg-slate-200"
                }`}
              />
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500 uppercase tracking-widest">
            Question {session.round} of {session.total_rounds}
          </p>

          {/* Question card */}
          <div className="mt-4 bg-white rounded-2xl border border-slate-200 p-8">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] flex items-center justify-center shrink-0">
                <MessageCircle size={18} className="text-[#009DAE]" />
              </div>
              <div className="flex-1">
                <p className="text-xs font-bold uppercase tracking-widest text-[#009DAE]">Interviewer</p>
                <p className="font-display text-xl md:text-2xl text-[#0B2B36] mt-2 leading-snug" data-testid="interview-question">
                  {session.question}
                </p>
                <button
                  onClick={() => speak(session.question)}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#009DAE]"
                  data-testid="interview-speak"
                >
                  <Volume2 size={13} /> Read aloud
                </button>
              </div>
            </div>
          </div>

          {/* Recorder */}
          <div className="mt-8 flex flex-col items-center">
            {phase === "question" && (
              <button
                onClick={startRecording}
                data-testid="interview-record"
                className="w-24 h-24 rounded-full bg-[#EF4444] text-white flex items-center justify-center shadow-[0_12px_40px_rgba(239,68,68,0.35)] hover:bg-[#DC2626] hover:scale-105 active:scale-95 transition-transform"
                aria-label="Start answering"
              >
                <Mic size={30} />
              </button>
            )}
            {phase === "recording" && (
              <>
                <button
                  onClick={stopRecording}
                  data-testid="interview-stop"
                  className="record-pulse w-24 h-24 rounded-full bg-[#EF4444] text-white flex items-center justify-center hover:bg-[#DC2626]"
                >
                  <Square size={26} fill="currentColor" />
                </button>
                <p className="mt-4 font-display text-3xl text-[#0B2B36] tabular-nums" data-testid="interview-timer">
                  {formatTime(seconds)}
                </p>
              </>
            )}
            {phase === "analyzing" && (
              <div className="flex flex-col items-center gap-3 text-slate-600" data-testid="interview-analyzing">
                <Loader2 size={28} className="animate-spin text-[#009DAE]" />
                <p>Listening, transcribing, and preparing the next question…</p>
              </div>
            )}
          </div>

          {/* Prior answers preview */}
          {transcripts.length > 0 && (
            <div className="mt-10 bg-slate-50 border border-slate-200 rounded-2xl p-5" data-testid="interview-history-inline">
              <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Answered so far</p>
              <ul className="mt-3 space-y-3">
                {transcripts.map((t) => (
                  <li key={t.round} className="text-sm">
                    <p className="text-slate-500"><span className="font-semibold text-[#0B2B36]">Q{t.round}:</span> {t.question}</p>
                    <p className="text-slate-700 mt-1 line-clamp-2">{t.transcript || "(silent)"}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
