// AI coach: chat about stocks and your own trades, plus checked trade ideas.

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Send, Sparkles } from "lucide-react";
import { api } from "../../api";
import { dateTimeText, money } from "../../format";
import { ErrorNote, PageHead, Panel, Tabs, useApi } from "../../components/ui";

const STARTERS = ["How is my portfolio doing?", "How is TCS looking right now?", "Where should I put a stop-loss?", "What does RSI tell me?"];

function Chat() {
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Hi! I'm your NanoEX coach. Ask me about any stock in the app, your own trades, or an idea like stop-loss or RSI." },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [meta, setMeta] = useState(null);
  const end = useRef(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  async function send(message) {
    if (!message.trim() || busy) return;
    const history = messages.slice(1);
    setMessages((m) => [...m, { role: "user", content: message }]);
    setText("");
    setBusy(true);
    try {
      const reply = await api("/advisor/chat", { method: "POST", body: { message, history } });
      setMessages((m) => [...m, { role: "assistant", content: reply.answer }]);
      setMeta(reply);
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", content: err.message }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Chat with the coach"
      subtitle={meta ? (meta.source === "grok" ? "Answered by Grok using your data" : "Answered by the built-in tutor") : "Uses your real portfolio and the live chart data"}
    >
      <div className="chat" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role === "user" ? "me" : "bot"}`}>
            {m.content}
          </div>
        ))}
        {busy && (
          <div className="bubble bot">
            <span className="spinner" style={{ width: 14, height: 14, display: "inline-block" }} />
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="row wrap" style={{ gap: 6, margin: "12px 0" }}>
        {STARTERS.map((s) => (
          <button key={s} className="sm" onClick={() => send(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask anything about trading…" aria-label="Message" maxLength={1000} />
        <button className="primary" disabled={busy || !text.trim()} aria-label="Send">
          <Send size={16} />
        </button>
      </form>
      {meta?.note && <p className="faint small" style={{ marginTop: 8 }}>{meta.note}</p>}
      <p className="faint small" style={{ marginTop: 6 }}>For learning only. This is not financial advice.</p>
    </Panel>
  );
}

function Ideas() {
  const navigate = useNavigate();
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const history = useApi("/advisor/suggestions");
  const score = useApi("/advisor/scorecard");

  async function ask() {
    setBusy(true);
    setError("");
    try {
      setResult(await api("/advisor/suggestions", { method: "POST" }));
      history.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid main-side">
      <Panel
        title="Trade ideas"
        subtitle="Every idea is checked: known stock, and a quantity you can afford or own"
        actions={
          <button className="primary" onClick={ask} disabled={busy}>
            <Sparkles size={15} /> {busy ? "Thinking…" : "Get ideas"}
          </button>
        }
      >
        <ErrorNote error={error} />
        {result ? (
          <div className="stack">
            <div className="notice accent">{result.insight}</div>
            {result.note && <p className="faint small">{result.note}</p>}
            {result.suggestions.map((s) => (
              <div key={s.id} className="panel" style={{ background: "var(--panel-2)" }}>
                <div className="row between">
                  <div className="row">
                    <b className={s.side === "BUY" ? "up" : "down"}>{s.side}</b>
                    <b>
                      {s.quantity} {s.symbol}
                    </b>
                    <span className="pill">{s.confidence.toLowerCase()} confidence</span>
                  </div>
                  <button className="sm" onClick={() => navigate(`/app/trade?symbol=${s.symbol}`)}>
                    Open chart
                  </button>
                </div>
                <p style={{ marginTop: 8 }}>{s.reason}</p>
                <p className="muted small" style={{ marginTop: 4 }}>
                  {s.outlook}
                  {s.stop_loss ? ` Suggested stop-loss ${money(s.stop_loss)}.` : ""}
                </p>
              </div>
            ))}
            {!result.suggestions.length && <p className="muted">No clear ideas right now. Sitting out is a valid choice.</p>}
            <p className="faint small">
              {result.source === "grok" ? "From Grok." : "From the rule-based advisor."} {result.disclaimer} You always place the order yourself.
            </p>
          </div>
        ) : (
          <p className="muted">Ask for ideas and the coach looks at your history, your holdings and each stock's trend and RSI.</p>
        )}
      </Panel>
      <div className="stack">
        <Panel title="How good were past ideas?" subtitle="Compared with today's price">
          {score.data?.groups?.length ? (
            score.data.groups.map((g) => (
              <div key={g.source} className="kv">
                <span>{g.source === "grok" ? "Grok" : "Rule-based"} ({g.ideas} ideas)</span>
                <b className={g.hit_rate >= 50 ? "up" : "down"}>{g.hit_rate}% went the right way</b>
              </div>
            ))
          ) : (
            <p className="muted small">No ideas to score yet.</p>
          )}
        </Panel>
        <Panel title="Earlier ideas">
          <div className="scroll-box" style={{ maxHeight: 300 }}>
            {(history.data || []).map((s) => (
              <div key={s.id} className="row between small">
                <span>
                  <b className={s.side === "BUY" ? "up" : "down"}>{s.side}</b> {s.quantity} {s.symbol}
                </span>
                <span className="faint">{dateTimeText(s.created_at)}</span>
              </div>
            ))}
            {!(history.data || []).length && <p className="muted small">None yet.</p>}
          </div>
        </Panel>
      </div>
    </div>
  );
}

export default function Coach() {
  const [tab, setTab] = useState("chat");
  return (
    <div className="page">
      <PageHead title="AI coach" subtitle="A patient tutor that knows your account. It explains; you decide.">
        <Tabs value={tab} onChange={setTab} options={[["chat", "Chat"], ["ideas", "Trade ideas"]]} />
      </PageHead>
      {tab === "chat" ? <Chat /> : <Ideas />}
    </div>
  );
}
