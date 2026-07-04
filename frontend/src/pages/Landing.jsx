import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Mic, BarChart3, Sparkles, Zap, ShieldCheck } from "lucide-react";

const heroImg =
  "https://images.unsplash.com/photo-1544531586-fde5298cdd40?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NzV8MHwxfHNlYXJjaHwxfHxwcm9mZXNzaW9uYWwlMjBwdWJsaWMlMjBzcGVha2luZyUyMHNwZWFrZXJ8ZW58MHx8fHwxNzgzMTU3NDc2fDA&ixlib=rb-4.1.0&q=85";

const features = [
  { icon: Mic, title: "One-tap recording", body: "Browser-native microphone. No setup, no downloads." },
  { icon: Sparkles, title: "Gemini analysis", body: "Multimodal audio understanding scores your delivery in seconds." },
  { icon: BarChart3, title: "Progress over time", body: "Track clarity, pace and fillers on a beautiful trend chart." },
  { icon: Zap, title: "Actionable feedback", body: "Coaching bullets you can practise immediately." },
];

export default function Landing() {
  return (
    <div className="max-w-6xl mx-auto pb-24 fade-up" data-testid="landing-page">
      {/* Overline */}
      <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#009DAE]" data-testid="landing-overline">
        Communication assessment agent
      </p>

      {/* Hero */}
      <div className="mt-4 grid lg:grid-cols-5 gap-10 items-center">
        <div className="lg:col-span-3">
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#0B2B36] leading-[1.05] tracking-tight">
            Speak with the <span className="text-[#009DAE]">clarity</span> of a keynote —
            without hiring a coach.
          </h1>
          <p className="mt-6 text-base md:text-lg text-slate-600 leading-relaxed max-w-xl">
            Clario listens to a 30-second sample of your speech, then returns a
            forensic breakdown: clarity, filler words, pace, grammar, and
            precise things to fix next.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4">
            <Link
              to="/record"
              data-testid="landing-cta-record"
              className="inline-flex items-center justify-center gap-2 bg-[#0B2B36] text-white rounded-full px-7 py-3.5 font-medium hover:bg-[#133D4D] transition-colors"
            >
              Start recording <ArrowRight size={18} />
            </Link>
            <Link
              to="/dashboard"
              data-testid="landing-cta-dashboard"
              className="inline-flex items-center justify-center gap-2 bg-[#E0F7FA] text-[#009DAE] rounded-full px-7 py-3.5 font-medium hover:bg-[#B2EBF2] transition-colors"
            >
              View dashboard
            </Link>
          </div>
          <div className="mt-10 flex items-center gap-6 text-sm text-slate-500">
            <div className="flex items-center gap-2"><ShieldCheck size={16} className="text-[#009DAE]" /> Audio never leaves your session</div>
            <div className="hidden sm:flex items-center gap-2"><Zap size={16} className="text-[#009DAE]" /> Analysis in ~5s</div>
          </div>
        </div>
        <div className="lg:col-span-2">
          <div className="relative rounded-2xl overflow-hidden shadow-xl border border-slate-200">
            <img src={heroImg} alt="speaker" className="w-full h-[420px] object-cover" />
            <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur rounded-xl p-4 border border-slate-100">
              <p className="text-xs uppercase tracking-widest text-[#009DAE] font-bold">Live score</p>
              <div className="mt-2 flex items-end justify-between">
                <p className="font-display text-4xl font-semibold text-[#0B2B36]">87<span className="text-lg text-slate-400">/100</span></p>
                <div className="flex items-end gap-1 h-10">
                  {[6, 10, 5, 12, 8, 14, 9, 11, 7, 13].map((h, i) => (
                    <span key={i} className="wave-bar w-1.5 rounded-full bg-[#009DAE]" style={{ height: `${h * 3}px`, animationDelay: `${i * 0.08}s` }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Features */}
      <div className="mt-24 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {features.map(({ icon: Icon, title, body }) => (
          <div
            key={title}
            className="bg-white rounded-2xl border border-slate-200 p-6 transition-all hover:shadow-md hover:-translate-y-1"
            data-testid={`feature-${title.toLowerCase().replace(/\s+/g, "-")}`}
          >
            <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] flex items-center justify-center mb-4">
              <Icon size={18} className="text-[#009DAE]" />
            </div>
            <h3 className="font-display text-lg font-semibold text-[#0B2B36]">{title}</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">{body}</p>
          </div>
        ))}
      </div>

      {/* How it works */}
      <div className="mt-24">
        <h2 className="font-display text-3xl md:text-4xl font-medium text-[#0B2B36] tracking-tight">How it works</h2>
        <div className="mt-8 grid md:grid-cols-3 gap-6">
          {[
            { n: "01", t: "Record 15–60s of speech", d: "Tell us about a project, or read any paragraph." },
            { n: "02", t: "Gemini analyses your voice", d: "Transcript, clarity, pace, fillers, grammar." },
            { n: "03", t: "Practice, retry, improve", d: "See a trend line as your scores climb." },
          ].map((s) => (
            <div key={s.n} className="rounded-2xl border border-slate-200 bg-white p-6">
              <p className="font-display text-5xl text-[#E0F7FA] font-semibold">{s.n}</p>
              <p className="font-display text-lg font-semibold text-[#0B2B36] mt-2">{s.t}</p>
              <p className="text-sm text-slate-600 mt-1">{s.d}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
