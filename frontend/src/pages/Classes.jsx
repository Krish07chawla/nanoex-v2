import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useLive } from "../live";
import { dateText } from "../format";
import { Drawer, Empty, ErrorNote, Loading, PageHead, Panel, useApi } from "../components/ui";

const STATUS = { LIVE: ["Live", "up"], SCHEDULED: ["Not started", "accent"], ENDED: ["Ended", ""] };

function NewClass({ onClose }) {
  const { stocks } = useLive();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [symbols, setSymbols] = useState(["RELIANCE", "TCS"]);
  const [error, setError] = useState("");
  const toggle = (s) => setSymbols((list) => (list.includes(s) ? list.filter((x) => x !== s) : list.length < 6 ? [...list, s] : list));
  async function create(e) {
    e.preventDefault();
    try {
      const made = await api("/classes", { method: "POST", body: { title, symbols } });
      navigate(`/app/classes/${made.id}`);
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <Drawer title="New class" onClose={onClose}>
      <form className="stack" onSubmit={create}>
        <label className="field">
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Opening range breakouts on banks" required minLength={3} />
        </label>
        <div className="field">
          Stocks to teach <span className="hint">Up to 6. Picked: {symbols.length}</span>
          <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
            {stocks.map((s) => (
              <button type="button" key={s.symbol} className={`sm ${symbols.includes(s.symbol) ? "primary" : ""}`} onClick={() => toggle(s.symbol)}>
                {s.symbol}
              </button>
            ))}
          </div>
        </div>
        <ErrorNote error={error} />
        <button className="primary" disabled={!symbols.length}>
          Create class
        </button>
        <p className="faint small">You get a six-letter code to share. Start the class when you are ready.</p>
      </form>
    </Drawer>
  );
}

export default function Classes() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, loading, reload } = useApi("/classes");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const isTrader = user.role === "TRADER";
  const isStudent = user.role === "STUDENT";

  async function join(e) {
    e.preventDefault();
    setError("");
    try {
      const joined = await api("/classes/join", { method: "POST", body: { code: code.trim().toUpperCase() } });
      navigate(`/app/classes/${joined.id}`);
    } catch (err) {
      setError(err.message);
      reload();
    }
  }

  const list = data || [];
  return (
    <div className="page">
      <PageHead
        title={isTrader ? "My classes" : isStudent ? "Classes" : "All classes"}
        subtitle={isTrader ? "Create a class, share its code, and teach on the live chart." : isStudent ? "Join with the code your trader gives you." : "Every class on the platform."}
      >
        {isTrader && (
          <button className="primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> New class
          </button>
        )}
      </PageHead>

      {isStudent && (
        <Panel title="Join a class" className="" >
          <form className="row" onSubmit={join} style={{ maxWidth: 420 }}>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCDEF" maxLength={6} minLength={6} required aria-label="Class code" style={{ letterSpacing: "0.2em", fontWeight: 800 }} />
            <button className="primary">Join</button>
          </form>
          <ErrorNote error={error} />
        </Panel>
      )}

      <div style={{ marginTop: 16 }}>
        {loading && !data ? (
          <Loading />
        ) : list.length ? (
          <div className="grid three">
            {list.map((c) => (
              <Link key={c.id} to={`/app/classes/${c.id}`} className="panel stack tight" style={{ color: "var(--text)", textDecoration: "none" }}>
                <div className="row between">
                  <span className={`pill ${STATUS[c.status][1]}`}>
                    {c.status === "LIVE" && <span className="dot live" />}
                    {STATUS[c.status][0]}
                  </span>
                  <span className="code-badge" style={{ fontSize: 12 }}>{c.code}</span>
                </div>
                <h3 style={{ marginTop: 6 }}>{c.title}</h3>
                <p className="muted small">
                  {c.trader}, {c.students} students
                </p>
                <div className="row wrap" style={{ gap: 4 }}>
                  {c.symbols.map((s) => (
                    <span key={s} className="pill">{s}</span>
                  ))}
                </div>
                <p className="faint small">{c.started_at ? `Started ${dateText(c.started_at)}` : "Not started yet"}</p>
              </Link>
            ))}
          </div>
        ) : (
          <Panel>
            <Empty
              title={isTrader ? "No classes yet" : "You have not joined a class"}
              text={isTrader ? "Create your first class and share its code with your students." : "Ask your trader for the six-letter code and enter it above."}
              action={isTrader && <button className="primary" onClick={() => setCreating(true)}>Create a class</button>}
            />
          </Panel>
        )}
      </div>
      {creating && <NewClass onClose={() => setCreating(false)} />}
    </div>
  );
}
