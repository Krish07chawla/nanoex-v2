// The live class room. The trader teaches on the candlestick chart: marks
// levels, posts ideas and asks quizzes. Students follow, answer and ask.
// Everything arrives through a WebSocket, so nobody needs to refresh.

import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CircleStop, HelpCircle, PlayCircle, Radio, Trash2, Users } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { openSocket, useLive } from "../live";
import { money, percent, timeText, tone } from "../format";
import CandleChart from "../components/CandleChart";
import { Drawer, Empty, ErrorNote, Loading, Panel, Tabs } from "../components/ui";

const KIND = { NOTE: ["Note", ""], BUY_IDEA: ["Buy idea", "up"], SELL_IDEA: ["Sell idea", "down"] };
const LEVEL_COLORS = [["#F2A93B", "Level"], ["#22B58A", "Support"], ["#EF5B5F", "Resistance"], ["#5B8CFF", "Target"]];

function useClassSocket(id, onEvent) {
  useEffect(() => {
    let socket;
    let timer;
    let stopped = false;
    async function connect() {
      try {
        socket = await openSocket(`&class_id=${id}`);
      } catch {
        if (!stopped) timer = setTimeout(connect, 4000);
        return;
      }
      socket.onmessage = (event) => onEvent(JSON.parse(event.data));
      socket.onclose = () => {
        if (!stopped) timer = setTimeout(connect, 3000);
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      if (socket) socket.close();
    };
  }, [id, onEvent]);
}

function Composer({ data, symbol, onError }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState("NOTE");
  async function post(e) {
    e.preventDefault();
    try {
      await api(`/classes/${data.id}/notes`, { method: "POST", body: { text, kind, symbol } });
      setText("");
    } catch (err) {
      onError(err.message);
    }
  }
  return (
    <form className="stack tight" onSubmit={post}>
      <Tabs small value={kind} onChange={setKind} options={[["NOTE", "Note"], ["BUY_IDEA", "Buy idea"], ["SELL_IDEA", "Sell idea"]]} />
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={kind === "NOTE" ? `What are you seeing on ${symbol}?` : `Why ${kind === "BUY_IDEA" ? "buy" : "sell"} ${symbol} here? Where is the stop?`}
        maxLength={1000}
        required
      />
      <button className="primary" disabled={!text.trim()}>
        Post to class
      </button>
    </form>
  );
}

function QuizComposer({ data, onError, onClose }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [correct, setCorrect] = useState(0);
  async function ask(e) {
    e.preventDefault();
    try {
      await api(`/classes/${data.id}/quizzes`, { method: "POST", body: { question, options: options.map((o) => o.trim()).filter(Boolean), correct_index: correct } });
      onClose();
    } catch (err) {
      onError(err.message);
    }
  }
  return (
    <Drawer title="Ask a quick quiz" onClose={onClose} center>
      <form className="stack" onSubmit={ask}>
        <label className="field">
          Question
          <input value={question} onChange={(e) => setQuestion(e.target.value)} required minLength={3} placeholder="Where would you place the stop-loss?" />
        </label>
        {options.map((o, i) => (
          <div key={i} className="row">
            <input type="radio" name="correct" checked={correct === i} onChange={() => setCorrect(i)} aria-label={`Option ${i + 1} is correct`} />
            <input value={o} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Option ${i + 1}`} required />
          </div>
        ))}
        {options.length < 4 && (
          <button type="button" className="sm" onClick={() => setOptions([...options, ""])}>
            Add option
          </button>
        )}
        <p className="faint small">Pick the correct answer with the round button. Students see it after you close the quiz.</p>
        <button className="primary">Ask the class</button>
      </form>
    </Drawer>
  );
}

function QuizCard({ quiz, isStudent, isOwner, onChange }) {
  const [error, setError] = useState("");
  const closed = quiz.status === "CLOSED";
  const total = quiz.counts ? quiz.counts.reduce((a, b) => a + b, 0) : 0;
  async function answer(choice) {
    try {
      onChange(await api(`/quizzes/${quiz.id}/answer`, { method: "POST", body: { choice } }));
    } catch (err) {
      setError(err.message);
    }
  }
  async function close() {
    onChange(await api(`/quizzes/${quiz.id}/close`, { method: "POST" }));
  }
  return (
    <div className="panel" style={{ background: "var(--panel-2)" }}>
      <div className="row between">
        <span className={`pill ${closed ? "" : "accent"}`}>{closed ? "Closed" : `Open · ${quiz.answers} answered`}</span>
        {isOwner && !closed && (
          <button className="sm" onClick={close}>
            Close and show answer
          </button>
        )}
      </div>
      <h3 style={{ margin: "10px 0" }}>{quiz.question}</h3>
      <div className="stack tight">
        {quiz.options.map((o, i) => {
          const share = total ? (quiz.counts[i] / total) * 100 : 0;
          const cls = [quiz.correct_index === i ? "correct" : "", quiz.my_choice === i ? "picked" : ""].join(" ");
          return (
            <button key={i} className={`quiz-option ${cls}`} disabled={!isStudent || closed || quiz.my_choice !== null} onClick={() => answer(i)}>
              {quiz.counts && <i className="bar" style={{ width: `${share}%` }} />}
              <span>{o}</span>
              <span className="small muted">
                {quiz.correct_index === i ? "Correct " : ""}
                {quiz.counts ? `${quiz.counts[i]}` : quiz.my_choice === i ? "Your answer" : ""}
              </span>
            </button>
          );
        })}
      </div>
      <ErrorNote error={error} />
    </div>
  );
}

export default function ClassRoom() {
  const { id } = useParams();
  const { user } = useAuth();
  const { prices } = useLive();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [symbol, setSymbol] = useState(null);
  const [tab, setTab] = useState("feed");
  const [quizOpen, setQuizOpen] = useState(false);
  const [picked, setPicked] = useState(null);
  const [board, setBoard] = useState([]);
  const [question, setQuestion] = useState("");
  const [answers, setAnswers] = useState({});
  const [myNote, setMyNote] = useState("");

  const load = useCallback(
    () =>
      api(`/classes/${id}`)
        .then((d) => {
          setData(d);
          setSymbol((s) => s || d.symbols[0]);
        })
        .catch((err) => setError(err.message)),
    [id]
  );
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (tab === "board") api(`/classes/${id}/leaderboard`).then(setBoard).catch(() => {});
  }, [tab, id]);

  const onEvent = useCallback((m) => {
    setData((d) => {
      if (!d) return d;
      if (m.type === "note") return { ...d, notes: [...d.notes, m.note] };
      if (m.type === "question") return { ...d, questions: [...d.questions, m.question] };
      if (m.type === "answer") return { ...d, questions: d.questions.map((q) => (q.id === m.question.id ? m.question : q)) };
      if (m.type === "status") return { ...d, status: m.status };
      if (m.type === "drawing") return { ...d, drawings: [...d.drawings.filter((x) => x.id !== m.drawing.id), m.drawing] };
      if (m.type === "drawing_removed") return { ...d, drawings: d.drawings.filter((x) => x.id !== m.id) };
      if (m.type === "quiz") return { ...d, quizzes: [...d.quizzes, { ...m.quiz, my_choice: null }] };
      if (m.type === "quiz_answer") return { ...d, quizzes: d.quizzes.map((q) => (q.id === m.quiz_id ? { ...q, answers: m.answers } : q)) };
      if (m.type === "quiz_closed") return { ...d, quizzes: d.quizzes.map((q) => (q.id === m.quiz.id ? { ...m.quiz, my_choice: q.my_choice } : q)) };
      return d;
    });
    if (m.type === "quiz_answer" || m.type === "quiz") load();
  }, [load]);
  useClassSocket(id, onEvent);

  if (error && !data) return <div className="page"><div className="notice error">{error}</div></div>;
  if (!data) return <div className="page"><Loading rows={6} /></div>;

  const isOwner = user.id === data.trader_id;
  const isStudent = user.role === "STUDENT";
  const live = data.status === "LIVE";
  const levels = data.drawings.filter((d) => d.symbol === symbol);
  const openQuiz = [...data.quizzes].reverse().find((q) => q.status === "OPEN");

  async function status(action) {
    try {
      const d = await api(`/classes/${id}/${action}`, { method: "POST" });
      setData((old) => ({ ...old, status: d.status }));
    } catch (err) {
      setError(err.message);
    }
  }
  async function saveLevel(label, color) {
    try {
      await api(`/classes/${id}/drawings`, { method: "POST", body: { symbol, price: picked, label, color } });
      setPicked(null);
    } catch (err) {
      setError(err.message);
    }
  }
  async function removeLevel(levelId) {
    await api(`/classes/${id}/drawings/${levelId}`, { method: "DELETE" });
  }
  async function ask(e) {
    e.preventDefault();
    await api(`/classes/${id}/questions`, { method: "POST", body: { text: question } });
    setQuestion("");
  }
  async function reply(qid) {
    await api(`/questions/${qid}/answer`, { method: "POST", body: { text: answers[qid] } });
    setAnswers((a) => ({ ...a, [qid]: "" }));
  }
  async function saveMyNote(e) {
    e.preventDefault();
    await api(`/classes/${id}/my-notes`, { method: "POST", body: { text: myNote } });
    setMyNote("");
    load();
  }

  const tabs = [["feed", `Class feed ${data.notes.length}`], ["qa", `Questions ${data.questions.length}`], ["quiz", `Quizzes ${data.quizzes.length}`], ["board", "Leaderboard"]];
  if (isStudent) tabs.push(["mine", "My notes"]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="row wrap" style={{ gap: 8 }}>
            <h1>{data.title}</h1>
            <span className={`pill ${live ? "up" : data.status === "ENDED" ? "" : "accent"}`}>
              {live && <span className="dot live" />}
              {live ? "Live" : data.status === "ENDED" ? "Ended" : "Not started"}
            </span>
          </div>
          <p>
            {data.trader} teaching <Users size={13} style={{ verticalAlign: -2 }} /> {data.students} students
          </p>
        </div>
        <div className="row wrap">
          <span className="muted small">Join code</span>
          <span className="code-badge">{data.code}</span>
          {isOwner && data.status === "SCHEDULED" && (
            <button className="primary" onClick={() => status("start")}>
              <PlayCircle size={16} /> Start class
            </button>
          )}
          {isOwner && live && (
            <>
              <button onClick={() => setQuizOpen(true)}>
                <HelpCircle size={16} /> Quiz
              </button>
              <button className="danger" onClick={() => status("end")}>
                <CircleStop size={16} /> End class
              </button>
            </>
          )}
          {data.status === "ENDED" && (
            <Link className="button" to={`/app/classes/${id}/replay`}>
              Watch replay
            </Link>
          )}
        </div>
      </div>
      {error && <div className="notice error" style={{ marginBottom: 12 }}>{error}</div>}

      {openQuiz && isStudent && openQuiz.my_choice === null && (
        <div style={{ marginBottom: 16 }}>
          <QuizCard quiz={openQuiz} isStudent isOwner={false} onChange={(q) => setData((d) => ({ ...d, quizzes: d.quizzes.map((x) => (x.id === q.id ? q : x)) }))} />
        </div>
      )}

      <div className="grid main-side">
        <div className="stack">
          <div className="panel flush">
            <div className="row between wrap" style={{ padding: "12px 14px 0" }}>
              <Tabs small value={symbol} onChange={setSymbol} options={data.symbols.map((s) => [s, s])} />
              {prices[symbol] && (
                <span className="row">
                  <b className="num">{money(prices[symbol].price)}</b>
                  <span className={`num small ${tone(prices[symbol].price - prices[symbol].prev_close)}`}>
                    {percent(((prices[symbol].price - prices[symbol].prev_close) / prices[symbol].prev_close) * 100)}
                  </span>
                </span>
              )}
            </div>
            <CandleChart
              symbol={symbol}
              initialInterval="1m"
              levels={levels}
              onPickPrice={isOwner && live ? setPicked : undefined}
              pickLabel="Mark level for class"
              minHeight={440}
            />
          </div>
          {levels.length > 0 && (
            <Panel title="Levels on this chart" subtitle={isOwner ? "Every student sees these lines" : "Marked by your trader"}>
              <div className="row wrap">
                {levels.map((l) => (
                  <span key={l.id} className="pill" style={{ background: "var(--panel-2)" }}>
                    <span className="swatch" style={{ background: l.color }} />
                    {l.label || "Level"} <b className="num">{money(l.price)}</b>
                    {isOwner && (
                      <button className="ghost icon" style={{ padding: 0 }} onClick={() => removeLevel(l.id)} aria-label="Remove level">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </Panel>
          )}
          {isStudent && (
            <Link className="button" to={`/app/trade?symbol=${symbol}`}>
              Trade {symbol} on the full screen
            </Link>
          )}
        </div>

        <div className="stack">
          {isOwner && live && (
            <Panel title="Teach">
              <Composer data={data} symbol={symbol} onError={setError} />
            </Panel>
          )}
          {!live && data.status === "SCHEDULED" && (
            <div className="notice accent">
              <Radio size={14} style={{ verticalAlign: -2 }} /> {isOwner ? "Start the class when you are ready. Students with the code can already join." : "The class has not started yet. This page updates by itself."}
            </div>
          )}
          <Panel flush>
            <div style={{ padding: "12px 14px 0" }}>
              <Tabs small value={tab} onChange={setTab} options={tabs} />
            </div>
            <div style={{ padding: 14 }}>
              {tab === "feed" &&
                (data.notes.length ? (
                  <div className="scroll-box">
                    {[...data.notes].reverse().map((n) => (
                      <div key={n.id} className={`feed-item ${n.kind}`}>
                        <div className="row between small">
                          <span className={`strong ${KIND[n.kind][1]}`}>
                            {KIND[n.kind][0]} {n.symbol && <span className="muted">{n.symbol}</span>}
                          </span>
                          <span className="faint">
                            {n.price ? `at ${money(n.price)} · ` : ""}
                            {timeText(n.created_at)}
                          </span>
                        </div>
                        <p style={{ marginTop: 4 }}>{n.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty title="Quiet so far" text={isOwner ? "Post a note or an idea. It is stamped with the live price." : "Notes and ideas from the trader appear here instantly."} />
                ))}

              {tab === "qa" && (
                <div className="stack">
                  {isStudent && (
                    <form className="row" onSubmit={ask}>
                      <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask the trader a question" maxLength={1000} required />
                      <button className="primary">Ask</button>
                    </form>
                  )}
                  <div className="scroll-box">
                    {[...data.questions].reverse().map((q) => (
                      <div key={q.id} className="feed-item NOTE" style={{ borderLeftColor: q.answer ? "var(--up)" : "var(--line)" }}>
                        <div className="small muted">
                          {q.student} · {timeText(q.created_at)}
                        </div>
                        <p className="strong">{q.text}</p>
                        {q.answer ? (
                          <p style={{ marginTop: 6 }}>
                            <span className="up strong">Answer: </span>
                            {q.answer}
                          </p>
                        ) : isOwner ? (
                          <div className="row" style={{ marginTop: 6 }}>
                            <input value={answers[q.id] || ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} placeholder="Type your answer" />
                            <button className="sm primary" disabled={!answers[q.id]} onClick={() => reply(q.id)}>
                              Reply
                            </button>
                          </div>
                        ) : (
                          <p className="faint small">Waiting for an answer</p>
                        )}
                      </div>
                    ))}
                    {!data.questions.length && <p className="muted small">No questions yet.</p>}
                  </div>
                </div>
              )}

              {tab === "quiz" && (
                <div className="stack">
                  {isOwner && live && (
                    <button onClick={() => setQuizOpen(true)}>
                      <HelpCircle size={15} /> Ask a new quiz
                    </button>
                  )}
                  {[...data.quizzes].reverse().map((q) => (
                    <QuizCard key={q.id} quiz={q} isStudent={isStudent} isOwner={isOwner} onChange={(nq) => setData((d) => ({ ...d, quizzes: d.quizzes.map((x) => (x.id === nq.id ? { ...nq } : x)) }))} />
                  ))}
                  {!data.quizzes.length && <p className="muted small">No quizzes yet.</p>}
                </div>
              )}

              {tab === "board" &&
                (board.length ? (
                  <table>
                    <tbody>
                      {board.map((r) => (
                        <tr key={r.user_id}>
                          <td className="strong" style={{ width: 30 }}>
                            {r.rank}
                          </td>
                          <td>{r.name}</td>
                          <td className={`right num strong ${tone(r.return_pct)}`}>{percent(r.return_pct)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="muted small">Students appear here once they have virtual money.</p>
                ))}

              {tab === "mine" && (
                <div className="stack">
                  <form className="stack tight" onSubmit={saveMyNote}>
                    <textarea value={myNote} onChange={(e) => setMyNote(e.target.value)} placeholder="Only you can see these notes" maxLength={1000} required />
                    <button className="sm">Save note</button>
                  </form>
                  {[...data.my_notes].reverse().map((n) => (
                    <div key={n.id} className="feed-item NOTE">
                      <p>{n.text}</p>
                      <div className="faint small">{timeText(n.created_at)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Panel>
        </div>
      </div>

      {quizOpen && <QuizComposer data={data} onError={setError} onClose={() => setQuizOpen(false)} />}
      {picked !== null && (
        <Drawer title={`Mark ${money(picked)} on ${symbol}`} onClose={() => setPicked(null)} center>
          <p className="muted" style={{ marginBottom: 12 }}>Every student in the class sees this line on their chart.</p>
          <div className="grid two">
            {LEVEL_COLORS.map(([color, label]) => (
              <button key={label} onClick={() => saveLevel(label, color)}>
                <span className="swatch" style={{ background: color, width: 18 }} /> {label}
              </button>
            ))}
          </div>
        </Drawer>
      )}
    </div>
  );
}
