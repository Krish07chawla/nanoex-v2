import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useTheme } from "../theme";
import { dateText } from "../format";
import { ErrorNote, PageHead, Panel, RoleBadge, Tabs } from "../components/ui";

export default function Settings() {
  const { user, setUser } = useAuth();
  const { theme, toggle } = useTheme();
  const [name, setName] = useState(user.name);
  const [pw, setPw] = useState({ old_password: "", new_password: "", repeat: "" });
  const [msg, setMsg] = useState({});

  async function saveName(e) {
    e.preventDefault();
    try {
      setUser(await api("/auth/me", { method: "PATCH", body: { name } }));
      setMsg({ name: "Name saved." });
    } catch (err) {
      setMsg({ nameError: err.message });
    }
  }
  async function savePassword(e) {
    e.preventDefault();
    if (pw.new_password !== pw.repeat) return setMsg({ pwError: "The two new passwords are different." });
    try {
      await api("/auth/password", { method: "POST", body: { old_password: pw.old_password, new_password: pw.new_password } });
      setPw({ old_password: "", new_password: "", repeat: "" });
      setMsg({ pw: "Password changed." });
    } catch (err) {
      setMsg({ pwError: err.message });
    }
  }

  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <PageHead title="Settings" />
      <div className="stack" style={{ gap: 16 }}>
        <Panel title="Profile">
          <div className="row wrap" style={{ marginBottom: 14 }}>
            <span className="muted">{user.email}</span>
            <RoleBadge role={user.role} />
            <span className="faint small">Member since {dateText(user.created_at)}</span>
          </div>
          <form className="row" onSubmit={saveName}>
            <input value={name} onChange={(e) => setName(e.target.value)} minLength={2} required aria-label="Your name" />
            <button>Save name</button>
          </form>
          {msg.name && <div className="notice ok" style={{ marginTop: 10 }}>{msg.name}</div>}
          <ErrorNote error={msg.nameError} />
        </Panel>
        <Panel title="Appearance">
          <Tabs value={theme} onChange={(t) => t !== theme && toggle()} options={[["night", "Night"], ["day", "Day"]]} />
        </Panel>
        <Panel title="Change password">
          <form className="stack" onSubmit={savePassword}>
            <label className="field">
              Current password
              <input type="password" autoComplete="current-password" value={pw.old_password} onChange={(e) => setPw({ ...pw, old_password: e.target.value })} required />
            </label>
            <div className="grid two">
              <label className="field">
                New password
                <input type="password" autoComplete="new-password" minLength={6} value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} required />
              </label>
              <label className="field">
                Repeat new password
                <input type="password" autoComplete="new-password" minLength={6} value={pw.repeat} onChange={(e) => setPw({ ...pw, repeat: e.target.value })} required />
              </label>
            </div>
            {msg.pw && <div className="notice ok">{msg.pw}</div>}
            <ErrorNote error={msg.pwError} />
            <button className="primary" style={{ width: "fit-content" }}>
              Change password
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
