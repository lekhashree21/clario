import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { TrendingUp, TrendingDown, Minus, Award, Target, Sparkles, Lightbulb } from "lucide-react";
import { fetchInsights } from "../lib/api";

const METRIC_LABEL = {
  clarity: "Clarity",
  filler_words: "Filler words",
  confidence: "Confidence",
  grammar: "Grammar",
};

function ChangePill({ label, change, inverseGood = false }) {
  // inverseGood: for filler_words, lower is better -> negative change is good
  if (change === null || change === undefined) {
    return (
      <div className="flex items-center justify-between py-2" data-testid={`wow-${label.toLowerCase().replace(/\s+/g, "-")}`}>
        <span className="text-sm text-slate-600">{label}</span>
        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
          <Minus size={12} /> insufficient data
        </span>
      </div>
    );
  }
  const isPositive = change > 0;
  const isNeutral = change === 0;
  const good = inverseGood ? !isPositive && !isNeutral : isPositive;
  const color = isNeutral
    ? "text-slate-500 bg-slate-100"
    : good
    ? "text-emerald-700 bg-emerald-50"
    : "text-red-600 bg-red-50";
  const Icon = isNeutral ? Minus : isPositive ? TrendingUp : TrendingDown;
  return (
    <div className="flex items-center justify-between py-2" data-testid={`wow-${label.toLowerCase().replace(/\s+/g, "-")}`}>
      <span className="text-sm text-slate-600">{label}</span>
      <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${color}`}>
        <Icon size={12} /> {isPositive && !isNeutral ? "+" : ""}{change}%
      </span>
    </div>
  );
}

export default function InsightsPanel() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchInsights()
      .then(setData)
      .catch(() => setData({ has_data: false, message: "Keep practicing to unlock personalized insights." }))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 animate-pulse" data-testid="insights-loading">
        <div className="h-4 w-40 bg-slate-100 rounded mb-4" />
        <div className="h-24 bg-slate-100 rounded" />
      </div>
    );
  }

  if (!data?.has_data) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center" data-testid="insights-empty">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[#E0F7FA] flex items-center justify-center mb-4">
          <Sparkles size={20} className="text-[#009DAE]" />
        </div>
        <h3 className="font-display text-xl font-semibold text-[#0B2B36]">Personalized insights are on the way</h3>
        <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
          {data?.message || "Keep practicing to unlock personalized insights."}
        </p>
      </div>
    );
  }

  const wow = data.week_over_week;
  const best = data.best_attempt;
  const weak = data.weakest_area;

  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4" data-testid="insights-panel">
      {/* Week over week */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 lg:col-span-1" data-testid="insight-wow">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#E0F7FA] flex items-center justify-center">
            <TrendingUp size={14} className="text-[#009DAE]" />
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500">This week vs last week</p>
        </div>
        <div className="mt-3 divide-y divide-slate-100">
          <ChangePill label="Filler words" change={wow?.change_pct?.filler_words} inverseGood />
          <ChangePill label="Clarity" change={wow?.change_pct?.clarity} />
          <ChangePill label="Confidence" change={wow?.change_pct?.confidence} />
        </div>
        <p className="mt-3 text-[11px] text-slate-400">
          {wow?.this_week?.count || 0} sessions this week · {wow?.last_week?.count || 0} last
        </p>
      </div>

      {/* Best attempt */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6" data-testid="insight-best">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
            <Award size={14} className="text-amber-600" />
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Your best attempt</p>
        </div>
        {best ? (
          <>
            <p className="font-display text-5xl font-semibold text-[#0B2B36] mt-4 tabular-nums">
              {best.overall}<span className="text-lg text-slate-400">/100</span>
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {new Date(best.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
            </p>
            <Link
              to={`/results/${best.id}`}
              className="mt-4 inline-flex text-sm text-[#009DAE] font-medium hover:underline"
              data-testid="insight-best-link"
            >
              View that attempt →
            </Link>
          </>
        ) : (
          <p className="text-sm text-slate-400 mt-4">Record a single-question analysis to set your benchmark.</p>
        )}
      </div>

      {/* Focus area */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6" data-testid="insight-focus">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center">
            <Target size={14} className="text-red-500" />
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Focus area</p>
        </div>
        <p className="font-display text-2xl font-semibold text-[#0B2B36] mt-4">
          {METRIC_LABEL[weak?.metric] || weak?.metric || "—"}
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Avg score {Math.round(weak?.score || 0)}/100 across sessions
        </p>
        {data.focus_recommendation && (
          <p className="mt-3 text-sm text-slate-600 leading-relaxed">
            {data.focus_recommendation}
          </p>
        )}
      </div>

      {/* Coaching insights */}
      <div className="bg-gradient-to-br from-[#0B2B36] to-[#133D4D] text-white rounded-2xl p-6 lg:col-span-1" data-testid="insight-coaching">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
            <Lightbulb size={14} className="text-[#7ee7f0]" />
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#7ee7f0]">Coaching insights</p>
        </div>
        <ul className="mt-4 space-y-3">
          {(data.insights || []).map((t, i) => (
            <li key={i} className="text-sm text-white/90 leading-relaxed flex gap-2" data-testid={`insight-item-${i}`}>
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#7ee7f0] shrink-0" />
              <span>{t}</span>
            </li>
          ))}
          {(!data.insights || data.insights.length === 0) && (
            <li className="text-sm text-white/60">Practice a bit more to unlock coaching notes.</li>
          )}
        </ul>
      </div>
    </div>
  );
}
