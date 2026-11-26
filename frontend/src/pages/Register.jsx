import { useEffect, useState } from "react";
import { api } from "../api";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { HOME, useAuth } from "../auth";
import { AuthSide } from "./Login";

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: params.get("role") === "TRADER" ? "TRADER" : "STUDENT" });
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // is public sign-up switched on?
  useEffect(() => {
    api("/auth/options").then((o) => setOpen(o.self_register)).catch(() => setOpen(false));
  }, []);

  if (user) return <Navigate to={HOME[user.role]} replace />;
  if (open === false)
    return (
      <div className="auth-page">
        <AuthSide />
        <div className="auth-form">
          <div className="stack" style={{ width: "min(380px, 100%)" }}>
            <h1>Accounts come from your admin</h1>
            <p className="muted">
              NanoEX accounts for students and traders are created by your institute's admin. Ask them for your email and temporary
              password, then log in and change the password in Settings.
            </p>
            <Link className="button primary" to="/login">
              Go to log in
            </Link>
          </div>
        </div>
      </div>
    );

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await register(form);
      if (result.pending) setPending(result.message);
      else navigate(HOME[result.user.role]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (pending)
    return (
      <div className="auth-page">
        <AuthSide />
        <div className="auth-form">
          <div className="stack" style={{ width: "min(380px, 100%)" }}>
            <h1>Thanks, {form.name.split(" ")[0]}</h1>
            <div className="notice accent">{pending}</div>
            <p className="muted">Once the admin approves you, log in with the email and password you just chose.</p>
            <Link className="button primary" to="/login">
              Go to log in
            </Link>
          </div>
        </div>
      </div>
    );

  const set = (patch) => setForm({ ...form, ...patch });
  return (
    <div className="auth-page">
      <AuthSide />
      <div className="auth-form">
        <form className="stack" onSubmit={submit}>
          <div>
            <h1>Create your account</h1>
            <p className="muted">Pick how you will use NanoEX.</p>
          </div>
          <div className="role-pick" role="radiogroup" aria-label="Account type">
            <button type="button" role="radio" aria-checked={form.role === "STUDENT"} className={form.role === "STUDENT" ? "on" : ""} onClick={() => set({ role: "STUDENT" })}>
              <b>Student</b>
              <span className="muted small">Learn and trade with virtual money</span>
            </button>
            <button type="button" role="radio" aria-checked={form.role === "TRADER"} className={form.role === "TRADER" ? "on" : ""} onClick={() => set({ role: "TRADER" })}>
              <b>Trader</b>
              <span className="muted small">Teach live classes. Needs admin approval</span>
            </button>
          </div>
          <label className="field">
            Full name
            <input required minLength={2} autoComplete="name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="field">
            Email
            <input type="email" required autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
          </label>
          <label className="field">
            Password <span className="hint">At least 6 characters</span>
            <input type="password" required minLength={6} autoComplete="new-password" value={form.password} onChange={(e) => set({ password: e.target.value })} />
          </label>
          {error && <div className="notice error">{error}</div>}
          <button className="primary block" disabled={busy}>
            {busy ? "Creating account…" : "Create account"}
          </button>
          <p className="muted small center">
            Already registered? <Link to="/login">Log in</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
