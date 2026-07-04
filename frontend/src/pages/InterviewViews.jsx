import React, { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { interviewSession, interviewSessions, interviewDelete } from "../lib/api";
import { ChevronDown, ChevronUp, Loader2, ArrowUpRight, Trash2, Sparkles, MessageCircle, CheckCircle2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

function QAItem({ qa }) {
  const [open, setOpen] = useState(false);
  const ans = qa.answer || {};
  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden" data-testid={`qa-${qa.round}`}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 text-left"
      >
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-[#009DAE] uppercase tracking-widest">Q{qa.round}</p>
          <p className="text-sm font-medium text-[#0B2B36] mt-1 truncate">{qa.question}</p>
        </div>
        {open ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
      </button>
      {open && (
        <div className="p-5 border-t border-slate-100 bg-slate-50 space-y-3">
          <p className="text-xs uppercase tracking-widest text-slate-400">Your answer</p>
          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
            {ans.transcript || "(no transcript)"}
          </p>
          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="bg-white rounded-lg p-3 border border-slate-200">
              <p className="text-[10px] uppercase tracking-widest text-slate-400">Clarity</p>
              <p className="font-display text-xl font-semibold text-[#0B2B36]">{ans.clarity ?? 0}</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-slate-200">
              <p className="text-[10px] uppercase tracking-widest text-slate-400">Fillers</p>
              <p className="font-display text-xl font-semibold text-[#0B2B36]">{ans.filler_words ?? 0}</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-slate-200">
              <p className="text-[10px] uppercase tracking-widest text-slate-400">Confidence</p>
              <p className="font-display text-xl font-semibold text-[#0B2B36]">{ans.confidence ?? 0}</p>
            </div>
          </div>
          {ans.feedback && (
            <p className="text-sm text-slate-600 italic border-l-2 border-[#009DAE] pl-3 mt-2">{ans.feedback}</p>
          )}
        </div>
      )}
    </div>
  );
}

export function InterviewSummary() {
  const { sessionId } = useParams();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    interviewSession(sessionId).then(setSession).finally(() => setLoading(false));
  }, [sessionId]);

  if (loading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-[#009DAE]" /></div>;
  if (!session) return <p className="text-slate-500">Not found.</p>;

  const fs = session.final_summary || {};
  const qas = session.questions_and_answers || [];
  const chartData = qas
    .filter((qa) => qa.answer)
    .map((qa) => ({
      round: `Q${qa.round}`,
      clarity: qa.answer.clarity || 0,
      confidence: qa.answer.confidence || 0,
    }));

  return (
    <div className="max-w-5xl mx-auto pb-16 fade-up" data-testid="interview-summary">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#009DAE]">Interview report</p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold text-[#0B2B36] mt-2">
            {session.status === "completed" ? "Interview complete" : "In progress"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {new Date(session.created_at).toLocaleString()}
          </p>
        </div>
        <Link to="/interview" className="inline-flex items-center gap-2 bg-[#0B2B36] text-white rounded-full px-5 py-2.5 font-medium hover:bg-[#133D4D]" data-testid="start-new-interview">
          <Sparkles size={16} /> New interview
        </Link>
      </div>

      {/* Overall + verdict */}
      {session.status === "completed" && (
        <div className="mt-8 grid lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center" data-testid="interview-overall">
            <p className="text-xs uppercase tracking-widest text-slate-400">Overall</p>
            <p className="font-display text-6xl font-semibold text-[#0B2B36] mt-3 tabular-nums">
              {fs.overall_score ?? 0}<span className="text-lg text-slate-400">/100</span>
            </p>
            <p className="text-sm text-slate-600 mt-4 leading-relaxed">{fs.final_verdict || ""}</p>
          </div>

          {/* Trend chart */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6" data-testid="interview-trend">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Performance across rounds</p>
            <div className="mt-3 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke="#E2E8F0" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="round" stroke="#94A3B8" fontSize={12} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={12} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0" }} />
                  <Legend />
                  <Line type="monotone" dataKey="clarity" stroke="#009DAE" strokeWidth={3} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="confidence" stroke="#0B2B36" strokeWidth={2} strokeDasharray="6 4" dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Strengths / weaknesses */}
      {session.status === "completed" && (
        <div className="mt-6 grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6" data-testid="strengths-list">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600" />
              <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Strengths</p>
            </div>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {(fs.strengths || []).map((s, i) => (
                <li key={i} className="flex gap-2"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" /><span>{s}</span></li>
              ))}
              {(!fs.strengths || fs.strengths.length === 0) && <li className="text-slate-400">—</li>}
            </ul>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-6" data-testid="weaknesses-list">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-amber-500" />
              <p className="text-xs font-bold uppercase tracking-widest text-slate-500">To work on</p>
            </div>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {(fs.weaknesses || []).map((s, i) => (
                <li key={i} className="flex gap-2"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" /><span>{s}</span></li>
              ))}
              {(!fs.weaknesses || fs.weaknesses.length === 0) && <li className="text-slate-400">—</li>}
            </ul>
          </div>
        </div>
      )}

      {/* Q&A */}
      <div className="mt-8">
        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Full conversation</p>
        <div className="mt-3 space-y-3">
          {qas.map((qa) => <QAItem key={qa.round} qa={qa} />)}
        </div>
      </div>
    </div>
  );
}

export function InterviewHistory() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const load = () => {
    setLoading(true);
    interviewSessions().then(setRows).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const handleDelete = async (id) => {
    try {
      await interviewDelete(id);
      toast.success("Deleted");
      load();
    } catch { toast.error("Delete failed"); }
  };

  return (
    <div className="max-w-6xl mx-auto pb-16 fade-up" data-testid="interview-history">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#009DAE]">Mock interviews</p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold text-[#0B2B36] mt-2">Interview history</h1>
        </div>
        <button
          onClick={() => navigate("/interview")}
          className="inline-flex items-center gap-2 bg-[#0B2B36] text-white rounded-full px-5 py-2.5 font-medium hover:bg-[#133D4D]"
          data-testid="new-interview-btn"
        >
          <MessageCircle size={16} /> New interview
        </button>
      </div>

      <div className="mt-8 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
            <tr>
              <th className="text-left p-4 font-medium">Date</th>
              <th className="text-left p-4 font-medium">Rounds</th>
              <th className="text-left p-4 font-medium">Status</th>
              <th className="text-left p-4 font-medium">Score</th>
              <th className="text-right p-4 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={5} className="p-8 text-center text-slate-400">Loading…</td></tr>}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={5} className="p-10 text-center text-slate-400">
                No interviews yet. <Link to="/interview" className="text-[#009DAE] font-medium hover:underline">Start one →</Link>
              </td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.session_id} className="border-t border-slate-100 hover:bg-slate-50" data-testid={`interview-row-${r.session_id}`}>
                <td className="p-4 text-slate-600">{new Date(r.created_at).toLocaleString()}</td>
                <td className="p-4 text-slate-600">{r.rounds}</td>
                <td className="p-4">
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full ${r.status === "completed" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    {r.status}
                  </span>
                </td>
                <td className="p-4 font-semibold text-[#0B2B36]">{r.overall_score ?? "—"}</td>
                <td className="p-4 text-right">
                  <div className="inline-flex items-center gap-2">
                    <Link to={`/interview/session/${r.session_id}`} className="inline-flex items-center gap-1 text-[#009DAE] hover:underline" data-testid={`view-interview-${r.session_id}`}>
                      View <ArrowUpRight size={14} />
                    </Link>
                    <button onClick={() => handleDelete(r.session_id)} className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500" data-testid={`delete-interview-${r.session_id}`}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
