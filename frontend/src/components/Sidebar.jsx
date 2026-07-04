import React, { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import { Mic, LayoutDashboard, History, Menu, X, Waves, MessageCircle } from "lucide-react";

const links = [
  { to: "/record", label: "Record", icon: Mic, testid: "nav-record" },
  { to: "/interview", label: "Mock Interview", icon: MessageCircle, testid: "nav-interview" },
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, testid: "nav-dashboard" },
  { to: "/history", label: "History", icon: History, testid: "nav-history" },
];

const NavItems = ({ onClick }) => (
  <nav className="flex flex-col gap-1">
    {links.map(({ to, label, icon: Icon, testid }) => (
      <NavLink
        key={to}
        to={to}
        onClick={onClick}
        data-testid={testid}
        className={({ isActive }) =>
          `flex items-center gap-3 px-4 py-3 rounded-xl transition-colors text-[15px] ${
            isActive
              ? "bg-[#E0F7FA] text-[#009DAE] font-semibold"
              : "text-slate-600 hover:bg-slate-50 hover:text-[#0B2B36]"
          }`
        }
      >
        <Icon size={18} strokeWidth={2} />
        <span>{label}</span>
      </NavLink>
    ))}
  </nav>
);

export default function Sidebar() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 fixed h-screen border-r border-slate-200 bg-white flex-col justify-between py-8 px-6 z-30">
        <div>
          <Link to="/" className="flex items-center gap-2 mb-10" data-testid="logo-link">
            <div className="w-9 h-9 rounded-xl bg-[#0B2B36] flex items-center justify-center">
              <Waves size={18} className="text-[#009DAE]" />
            </div>
            <div>
              <p className="font-display font-semibold text-[#0B2B36] leading-none">Clario</p>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#009DAE] mt-1">Speech Coach</p>
            </div>
          </Link>
          <NavItems />
        </div>
        <div className="text-xs text-slate-400">
          <p>Powered by Gemini</p>
          <p className="mt-1">v1.0 · Emergent</p>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="md:hidden fixed top-0 inset-x-0 z-40 flex items-center justify-between p-4 border-b border-slate-200 bg-white">
        <Link to="/" className="flex items-center gap-2" data-testid="logo-link-mobile">
          <div className="w-8 h-8 rounded-lg bg-[#0B2B36] flex items-center justify-center">
            <Waves size={16} className="text-[#009DAE]" />
          </div>
          <span className="font-display font-semibold text-[#0B2B36]">Clario</span>
        </Link>
        <button
          onClick={() => setOpen((v) => !v)}
          className="p-2 rounded-lg hover:bg-slate-100"
          data-testid="mobile-nav-toggle"
          aria-label="Toggle navigation"
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      {open && (
        <div
          className="md:hidden fixed inset-0 top-[64px] bg-white z-30 p-6 fade-up"
          data-testid="mobile-nav-panel"
        >
          <NavItems onClick={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}
