import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { fetchHistory, fetchStats, deleteAttempt } from "../lib/api";
import { Trash2, ArrowUpRight, TrendingUp, Award, Sparkles, ListChecks } from "lucide-react";
import { toast } from "sonner";
import InsightsPanel from "../components/InsightsPanel";

function StatMini({ icon: Icon, label, value, testid }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6" data-testid={testid}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-[#E0F7FA] flex items-center justify-center">
          <Icon size={16} className="text-[#009DAE]" />
        </div>
        <p className="text-sm text-slate-500">{label}</p>
      </div>
      <p className="font-display text-3xl font-semibold text-[#0B2B36] mt-3 tabular-nums">{value}</p>
    </div>
  );
}

export default function Dashboard({ withTable = false }) {
  const [history, setHistory] = useState([]);
  const [stats, setStats] = useState({ total: 0, avg_overall: 0, best_overall: 0, avg_filler: 0 });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [h, s] = await Promise.all([fetchHistory(), fetchStats()]);
      setHistory(h);
      setStats(s);
    } catch {
      toast.error("Failed to load history");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (id) => {
    try {
      await deleteAttempt(id);
      toast.success("Deleted");
      load();
    } catch {
      toast.error("Delete failed");
    }
  };

  const chartData = [...history]
    .slice(0, 20)
    .reverse()
    .map((a, i) => ({
      idx: i + 1,
      date: new Date(a.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      overall: a.scores?.overall ?? 0,
      clarity: a.scores?.clarity ?? 0,
    }));

  return (
    <div className="max-w-6xl mx-auto pb-16 fade-up" data-testid="dashboard-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#009DAE]">
            {withTable ? "History" : "Dashboard"}
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold text-[#0B2B36] mt-2">
            {withTable ? "All attempts" : "Your progress"}
          </h1>
        </div>
        <Link to="/record" className="inline-flex items-center gap-2 bg-[#0B2B36] text-white rounded-full px-5 py-2.5 font-medium hover:bg-[#133D4D]" data-testid="new-recording-btn">
          <Sparkles size={16} /> New recording
        </Link>
      </div>

      {/* Insights panel (new) */}
      <div className="mt-8">
        <InsightsPanel />
      </div>

      {/* Stat mini cards */}
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatMini testid="stat-total" icon={ListChecks} label="Attempts" value={stats.total} />
        <StatMini testid="stat-avg-overall" icon={TrendingUp} label="Avg overall" value={stats.avg_overall} />
        <StatMini testid="stat-best" icon={Award} label="Best score" value={stats.best_overall} />
        <StatMini testid="stat-avg-fillers" icon={Sparkles} label="Avg fillers" value={stats.avg_filler} />
      </div>

      {/* Chart */}
      <div className="mt-6 bg-white rounded-2xl border border-slate-200 p-6 md:p-8" data-testid="score-chart">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#0B2B36]">Score trend</h2>
            <p className="text-sm text-slate-500">Overall + clarity across sessions</p>
          </div>
        </div>
        <div className="mt-6 h-64 md:h-80">
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-400 text-sm">
              No sessions yet — record your first speech to see progress.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="#E2E8F0" strokeDasharray="4 4" vertical={false} />
                <XAxis dataKey="date" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", boxShadow: "0 4px 20px rgba(0,0,0,0.06)" }}
                  labelStyle={{ color: "#0B2B36", fontWeight: 600 }}
                />
                <Line type="monotone" dataKey="overall" stroke="#009DAE" strokeWidth={3} dot={{ r: 4, fill: "#009DAE" }} activeDot={{ r: 6 }} />
                <Line type="monotone" dataKey="clarity" stroke="#0B2B36" strokeWidth={2} strokeDasharray="6 4" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="mt-6 bg-white rounded-2xl border border-slate-200 overflow-hidden" data-testid="history-table">
        <div className="p-6 md:p-8 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-[#0B2B36]">Recent attempts</h2>
          {!withTable && history.length > 5 && (
            <Link to="/history" className="text-sm text-[#009DAE] font-medium">View all</Link>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
              <tr>
                <th className="text-left p-4 font-medium">Date</th>
                <th className="text-left p-4 font-medium">Overall</th>
                <th className="text-left p-4 font-medium hidden sm:table-cell">Clarity</th>
                <th className="text-left p-4 font-medium hidden md:table-cell">Fillers</th>
                <th className="text-left p-4 font-medium hidden md:table-cell">Pace</th>
                <th className="text-left p-4 font-medium hidden lg:table-cell">Grammar</th>
                <th className="text-right p-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={7} className="p-8 text-center text-slate-400">Loading…</td></tr>
              )}
              {!loading && history.length === 0 && (
                <tr><td colSpan={7} className="p-10 text-center text-slate-400">No attempts yet.</td></tr>
              )}
              {(withTable ? history : history.slice(0, 5)).map((a) => (
                <tr key={a.id} className="border-t border-slate-100 hover:bg-slate-50" data-testid={`history-row-${a.id}`}>
                  <td className="p-4 text-slate-600">{new Date(a.created_at).toLocaleString()}</td>
                  <td className="p-4">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#009DAE]" />
                      <span className="font-semibold text-[#0B2B36]">{a.scores?.overall ?? 0}</span>
                    </span>
                  </td>
                  <td className="p-4 text-slate-600 hidden sm:table-cell">{a.scores?.clarity ?? 0}</td>
                  <td className="p-4 text-slate-600 hidden md:table-cell">{a.scores?.filler_words ?? 0}</td>
                  <td className="p-4 text-slate-600 hidden md:table-cell">{a.scores?.pace_wpm ?? 0} wpm</td>
                  <td className="p-4 text-slate-600 hidden lg:table-cell">{a.scores?.grammar ?? 0}</td>
                  <td className="p-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Link
                        to={`/results/${a.id}`}
                        className="inline-flex items-center gap-1 text-[#009DAE] hover:underline"
                        data-testid={`view-${a.id}`}
                      >
                        View <ArrowUpRight size={14} />
                      </Link>
                      <button
                        onClick={() => handleDelete(a.id)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500"
                        data-testid={`delete-${a.id}`}
                        aria-label="Delete attempt"
                      >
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
    </div>
  );
}
