// The frame around every signed-in page: sidebar, live ticker tape, toasts.

import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpenCheck,
  Bot,
  CandlestickChart,
  GraduationCap,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Moon,
  NotebookPen,
  ScrollText,
  Settings,
  Sun,
  Trophy,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../auth";
import { useLive } from "../live";
import { useTheme } from "../theme";
import { num, percent, tone } from "../format";
import { Avatar, RoleBadge } from "./ui";

const NAV = {
  STUDENT: [
    ["Learn and trade", [
      ["/app", "Overview", LayoutDashboard, true],
      ["/app/trade", "Trade", CandlestickChart],
      ["/app/portfolio", "Portfolio", BarChart3],
      ["/app/orders", "Orders", ListOrdered],
      ["/app/journal", "Journal", NotebookPen],
      ["/app/wallet", "Wallet", Wallet],
    ]],
    ["Classroom", [
      ["/app/classes", "Classes", GraduationCap],
      ["/app/coach", "AI coach", Bot],
      ["/app/leaderboard", "Leaderboard", Trophy],
    ]],
  ],
  TRADER: [
    ["Teach", [
      ["/app/teach", "Overview", LayoutDashboard, true],
      ["/app/classes", "My classes", GraduationCap],
      ["/app/trade", "Charts", CandlestickChart],
      ["/app/leaderboard", "Leaderboard", Trophy],
    ]],
  ],
  ADMIN: [
    ["Manage", [
      ["/app/admin", "Overview", LayoutDashboard, true],
      ["/app/admin/users", "Users", Users],
      ["/app/admin/audit", "Audit log", ScrollText],
    ]],
    ["Platform", [
      ["/app/trade", "Charts", CandlestickChart],
      ["/app/classes", "Classes", BookOpenCheck],
      ["/app/leaderboard", "Leaderboard", Trophy],
    ]],
  ],
};

function MarketPill() {
  const { info, connected } = useLive();
  if (info.source === undefined) return <span className="pill">Connecting…</span>;
  const label = info.market_open ? "NSE open" : info.market_reason || "NSE closed";
  return (
    <div className="row" style={{ gap: 6 }}>
      <span className={`pill ${info.market_open ? "up" : ""}`} title={info.next_open ? `Next session ${info.next_open}` : ""}>
        <span className={`dot ${info.market_open ? "live" : ""}`} />
        {label}
      </span>
      <span
        className={`pill ${info.source === "demo" ? "accent" : "info"}`}
        title={info.source === "demo" ? "Simulated prices. The real feed was not reachable." : "Yahoo Finance, about 15 minutes delayed"}
      >
        {info.source === "demo" ? "Simulated feed" : "NSE · 15 min delay"}
      </span>
      {!connected && <span className="pill down">Reconnecting</span>}
    </div>
  );
}

function TickerTape() {
  const { prices, stocks } = useLive();
  const navigate = useNavigate();
  if (!stocks.length) return <div className="ticker" />;
  const items = stocks.map((s) => {
    const q = prices[s.symbol] || {};
    const change = q.prev_close ? ((q.price - q.prev_close) / q.prev_close) * 100 : 0;
    return (
      <button
        key={s.symbol}
        className="ticker-item ghost"
        style={{ padding: 0, border: 0, background: "none" }}
        onClick={() => navigate(`/app/trade?symbol=${s.symbol}`)}
      >
        <b>{s.symbol}</b>
        <span className="num">{q.price ? num(q.price) : "–"}</span>
        <span className={`num ${tone(change)}`}>{percent(change)}</span>
      </button>
    );
  });
  return (
    <div className="ticker" aria-label="Live prices">
      <div className="ticker-track">
        {items}
        {items}
      </div>
    </div>
  );
}

function Toasts() {
  const { toasts, dismiss } = useLive();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          <span className="grow">{t.text}</span>
          <button className="ghost icon" style={{ padding: 2 }} onClick={() => dismiss(t.id)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  function signOut() {
    logout();
    navigate("/login");
  }

  return (
    <div className="shell">
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? "open" : ""}`} onClick={(e) => e.target.closest("a") && setOpen(false)}>
        <NavLink to="/" className="brand">
          <span className="brand-mark">
            <CandlestickChart size={16} strokeWidth={2.5} />
          </span>
          NanoEX
        </NavLink>
        {NAV[user.role].map(([group, links]) => (
          <div key={group}>
            <div className="nav-group">{group}</div>
            {links.map(([to, label, Icon, end]) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
                <Icon size={17} />
                {label}
              </NavLink>
            ))}
          </div>
        ))}
        <div className="sidebar-foot">
          <div className="me">
            <Avatar name={user.name} />
            <div className="grow">
              <div className="strong small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user.name}
              </div>
              <RoleBadge role={user.role} />
            </div>
          </div>
          <div className="row">
            <NavLink to="/app/settings" className={({ isActive }) => `nav-link grow ${isActive ? "active" : ""}`}>
              <Settings size={16} />
              Settings
            </NavLink>
            <button className="ghost icon" onClick={toggle} aria-label="Switch light or dark" title="Switch light or dark">
              {theme === "night" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button className="ghost icon" onClick={signOut} aria-label="Log out" title="Log out">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="ghost icon mobile-only" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <TickerTape />
          <MarketPill />
        </header>
        <div key={location.pathname} style={{ display: "contents" }}>
          <Outlet />
        </div>
        <div className="footer">Virtual money only. Nothing here is a real order or financial advice.</div>
      </div>
      <Toasts />
    </div>
  );
}
