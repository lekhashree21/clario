import React, { useEffect, useState } from "react";
import { useLocation, useParams, Link } from "react-router-dom";
import { fetchAttempt } from "../lib/api";
import { CheckCircle2, CircleOff, ArrowUpRight, MessageSquareQuote, Gauge, Timer, SpellCheck, Feather, Loader2, Sparkles } from "lucide-react";

function Ring({ value = 0, size = 220, stroke = 14, label = "Overall" }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const dash = (pct / 100) * c;
  return (
    <div className="relative" style={{ width: size, height: size }} data-testid="score-ring">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#E2E8F0" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={r}
          stroke="#009DAE" strokeWidth={stroke} fill="none"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c - dash}`}
          style={{ transition: "stroke-dasharray 1s ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="font-display text-6xl font-semibold text-[#0B2B36] tabular-nums">{Math.round(pct)}</p>
        <p className="text-xs uppercase tracking-[0.28em] text-slate-400 mt-1">{label}</p>
      </div>
    </div>
  );
}

const scoreColor = (v) => (v >= 80 ? "text-emerald-600" : v >= 60 ? "text-amber-600" : "text-red-500");

function StatCard({ icon: Icon, label, value, suffix = "", testId, help }) {
  const numeric = typeof value === "number" ? value : 0;
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 transition-all hover:shadow-md hover:-translate-y-1" data-testid={testId}>
      <div className="flex items-center justify-between">
        <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] flex items-center justify-center">
          <Icon size={18} className="text-[#009DAE]" />
        </div>
        <span className={`text-xs font-bold uppercase tracking-widest ${scoreColor(numeric)}`}>
          {numeric >= 80 ? "Great" : numeric >= 60 ? "Okay" : "Focus"}
        </span>
      </div>
      <p className="text-sm text-slate-500 mt-4">{label}</p>
      <p className="font-display text-4xl font-semibold text-[#0B2B36] mt-1 tabular-nums">
        {value}<span className="text-lg text-slate-400 ml-1">{suffix}</span>
      </p>
      {help && <p className="text-xs text-slate-400 mt-1">{help}</p>}
    </div>
  );
}

export default function Results() {
  const { id } = useParams();
  const location = useLocation();
  const [attempt, setAttempt] = useState(location.state?.attempt || null);
  const [loading, setLoading] = useState(!attempt);

  useEffect(() => {
    if (attempt || !id) return;
    setLoading(true);
    fetchAttempt(id).then((d) => setAttempt(d)).finally(() => setLoading(false));
  }, [id, attempt]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]" data-testid="results-loading">
        <Loader2 className="animate-spin text-[#009DAE]" size={28} />
      </div>
    );
  }
  if (!attempt) return <p className="text-slate-500">Not found.</p>;

  const s = attempt.scores || {};
  const fillerEntries = Object.entries(attempt.filler_breakdown || {}).filter(([, v]) => v > 0);
  const starBreakdown = attempt.star_breakdown || {};
  const confidenceValue = s.confidence ?? attempt.confidence ?? 0;
  const starItems = [
    { key: "situation", label: "Situation" },
    { key: "task", label: "Task" },
    { key: "action", label: "Action" },
    { key: "result", label: "Result" },
  ];

  return (
    <div className="max-w-6xl mx-auto pb-20 fade-up" data-testid="results-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#009DAE]">Assessment</p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold text-[#0B2B36] mt-2">Your results</h1>
          <p className="text-slate-500 text-sm mt-1">{new Date(attempt.created_at).toLocaleString()}</p>
        </div>
        <Link to="/record" className="inline-flex items-center gap-2 bg-[#E0F7FA] text-[#009DAE] rounded-full px-5 py-2.5 font-medium hover:bg-[#B2EBF2]" data-testid="record-again">
          Record again <ArrowUpRight size={16} />
        </Link>
      </div>

      <div className="mt-10 grid lg:grid-cols-3 gap-6">
        {/* Ring + summary */}
        <div className="bg-white rounded-2xl border border-slate-200 p-8 flex flex-col items-center text-center">
          <Ring value={s.overall || 0} label="Overall" />
          <p className="text-sm text-slate-600 mt-6 leading-relaxed" data-testid="results-summary">{attempt.summary || "No summary."}</p>
        </div>

        {/* Stat grid */}
        <div className="lg:col-span-2 grid sm:grid-cols-2 gap-6">
          <StatCard testId="stat-clarity" icon={Gauge} label="Clarity" value={s.clarity ?? 0} suffix="/100" />
          <StatCard testId="stat-fillers" icon={Feather} label="Filler words" value={s.filler_words ?? 0} help="Fewer is better" />
          <StatCard testId="stat-pace" icon={Timer} label="Pace" value={s.pace_wpm ?? 0} suffix="wpm" help="Ideal ~130–160 wpm" />
          <StatCard testId="stat-grammar" icon={SpellCheck} label="Grammar" value={s.grammar ?? 0} suffix="/100" />
          <StatCard testId="stat-confidence" icon={Sparkles} label="Confidence" value={confidenceValue} suffix="/10" help="Assertive vs hesitant delivery" />
        </div>
      </div>

      {/* Feedback + strengths */}
      <div className="mt-6 grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8" data-testid="feedback-card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] flex items-center justify-center">
              <MessageSquareQuote size={18} className="text-[#009DAE]" />
            </div>
            <h2 className="font-display text-xl font-semibold text-[#0B2B36]">AI Coaching</h2>
          </div>
          <ul className="mt-5 space-y-3">
            {(attempt.feedback || []).map((f, i) => (
              <li key={i} className="flex gap-3 text-sm text-slate-700" data-testid={`feedback-item-${i}`}>
                <span className="mt-1 w-1.5 h-1.5 rounded-full bg-[#009DAE] shrink-0" />
                <span>{f}</span>
              </li>
            ))}
            {(!attempt.feedback || attempt.feedback.length === 0) && (
              <li className="text-sm text-slate-400">No coaching notes.</li>
            )}
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8" data-testid="strengths-card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center">
              <CheckCircle2 size={18} className="text-emerald-600" />
            </div>
            <h2 className="font-display text-xl font-semibold text-[#0B2B36]">Strengths</h2>
          </div>
          <ul className="mt-5 space-y-3">
            {(attempt.strengths || []).map((f, i) => (
              <li key={i} className="flex gap-3 text-sm text-slate-700">
                <span className="mt-1 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>{f}</span>
              </li>
            ))}
            {(!attempt.strengths || attempt.strengths.length === 0) && (
              <li className="text-sm text-slate-400">No strengths detected yet — try again with a longer recording.</li>
            )}
          </ul>
          {fillerEntries.length > 0 && (
            <>
              <p className="mt-6 text-xs font-bold uppercase tracking-widest text-slate-400">Filler breakdown</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {fillerEntries.map(([k, v]) => (
                  <span key={k} className="text-xs bg-slate-100 text-slate-700 rounded-full px-3 py-1">
                    {k} · <span className="font-semibold">{v}</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mt-6 grid lg:grid-cols-[1.1fr_0.9fr] gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8" data-testid="star-card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] flex items-center justify-center">
              <CheckCircle2 size={18} className="text-[#009DAE]" />
            </div>
            <h2 className="font-display text-xl font-semibold text-[#0B2B36]">STAR checklist</h2>
          </div>
          <div className="mt-5 space-y-3">
            {starItems.map(({ key, label }) => {
              const present = Boolean(starBreakdown[key]);
              return (
                <div key={key} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  {present ? <CheckCircle2 size={16} className="text-emerald-600" /> : <CircleOff size={16} className="text-slate-400" />}
                  <span className="text-sm text-slate-700">{label}</span>
                </div>
              );
            })}
            {starBreakdown.missing_note && (
              <p className="text-sm text-slate-600 border-l-2 border-[#009DAE] pl-3">{starBreakdown.missing_note}</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8" data-testid="transcript-card">
          <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#009DAE]">Transcript</p>
          <p className="mt-4 text-slate-700 leading-relaxed whitespace-pre-wrap" data-testid="transcript-text">
            {attempt.transcript || "—"}
          </p>
        </div>
      </div>
    </div>
  );
}
