// Small building blocks used on every page.

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api } from "../api";
import { percent, tone } from "../format";

export function Panel({ title, subtitle, actions, children, flush = false, className = "" }) {
  return (
    <section className={`panel ${flush ? "flush" : ""} ${className}`}>
      {(title || actions) && (
        <div className="panel-head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHead({ title, subtitle, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="row wrap">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, subTone }) {
  return (
    <div className="panel stat">
      <span className="label">{label}</span>
      <span className="value">{value}</span>
      {sub !== undefined && <span className={`sub ${subTone || ""}`}>{sub}</span>}
    </div>
  );
}

export function Change({ value, pill = false }) {
  if (value === undefined || value === null) return <span className="faint">–</span>;
  const t = tone(value);
  if (pill) return <span className={`pill ${t}`}>{percent(value)}</span>;
  return <span className={`num ${t}`}>{percent(value)}</span>;
}

export function Empty({ title, text, action }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Loading({ rows = 3 }) {
  return (
    <div className="stack">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton" style={{ height: 18, width: `${90 - i * 12}%` }} />
      ))}
    </div>
  );
}

export function Tabs({ value, onChange, options, small = false }) {
  return (
    <div className={`tabs ${small ? "small" : ""}`} role="tablist">
      {options.map(([key, label]) => (
        <button key={key} role="tab" aria-selected={value === key} className={value === key ? "on" : ""} onClick={() => onChange(key)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Drawer({ title, onClose, children, center = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className={`overlay ${center ? "center" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={center ? "modal" : "drawer"} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between" style={{ marginBottom: 16 }}>
          <h2>{title}</h2>
          <button className="ghost icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ErrorNote({ error }) {
  if (!error) return null;
  return <div className="notice error">{error}</div>;
}

// Load data from the API: const { data, error, loading, reload } = useApi("/portfolio")
export function useApi(path, deps = []) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!path) return;
    let active = true;
    setState((s) => ({ ...s, loading: true }));
    api(path)
      .then((data) => active && setState({ data, error: "", loading: false }))
      .catch((e) => active && setState((s) => ({ ...s, error: e.message, loading: false })));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, count, ...deps]);
  return { ...state, reload: () => setCount((n) => n + 1) };
}

export function Avatar({ name = "?" }) {
  const letters = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return <span className="avatar">{letters}</span>;
}

export function RoleBadge({ role }) {
  const cls = { ADMIN: "accent", TRADER: "info", STUDENT: "" }[role] || "";
  const text = { ADMIN: "Admin", TRADER: "Trader", STUDENT: "Student" }[role] || role;
  return <span className={`pill ${cls}`}>{text}</span>;
}
