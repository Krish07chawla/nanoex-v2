import { useEffect, useState } from "react";
import { api } from "../api";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { CandlestickChart } from "lucide-react";
import { HOME, useAuth } from "../auth";

export function AuthSide() {
  return (
    <div className="auth-side">
      <Link to="/" className="brand" style={{ padding: 0 }}>
        <span className="brand-mark">
          <CandlestickChart size={16} strokeWidth={2.5} />
        </span>
        NanoEX
      </Link>
      <blockquote>Plan the trade, trade the plan, then read what the market taught you.</blockquote>
      <p className="faint small">Virtual money only. Prices are delayed and for learning.</p>
    </div>
  );
}

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selfRegister, setSelfRegister] = useState(false);
  useEffect(() => {
    api("/auth/options").then((o) => setSelfRegister(o.self_register)).catch(() => {});
  }, []);

  if (user) return <Navigate to={HOME[user.role]} replace />;

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const me = await login(form.email, form.password);
      navigate(HOME[me.role]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <AuthSide />
      <div className="auth-form">
        <form className="stack" onSubmit={submit}>
          <div>
            <h1>Log in</h1>
            <p className="muted">Welcome back. Your positions kept moving while you were away.</p>
          </div>
          <label className="field">
            Email
            <input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label className="field">
            Password
            <input type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </label>
          {error && <div className="notice error">{error}</div>}
          <button className="primary block" disabled={busy}>
            {busy ? "Logging in…" : "Log in"}
          </button>
          <p className="muted small center">
            {selfRegister ? (
              <>
                New here? <Link to="/register">Create an account</Link>
              </>
            ) : (
              "No account yet? Your admin creates student and trader accounts. Ask them for your login."
            )}
          </p>
        </form>
      </div>
    </div>
  );
}
