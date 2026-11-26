import { Link } from "react-router-dom";
import { CandlestickChart, GraduationCap, Users } from "lucide-react";
import { useAuth } from "../../auth";
import { dateText } from "../../format";
import { Empty, Loading, PageHead, Panel, Stat, useApi } from "../../components/ui";

export default function TraderHome() {
  const { user } = useAuth();
  const { data, loading } = useApi("/classes");
  const list = data || [];
  const live = list.filter((c) => c.status === "LIVE");
  const students = list.reduce((a, c) => a + c.students, 0);
  return (
    <div className="page">
      <PageHead title={`Welcome, ${user.name.split(" ")[0]}`} subtitle="Teach on the live chart. Your students see your levels and ideas the moment you post them.">
        <Link className="button primary" to="/app/classes">
          <GraduationCap size={16} /> Manage classes
        </Link>
      </PageHead>
      {loading && !data ? (
        <Loading rows={4} />
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          <div className="grid three">
            <Stat label="Classes" value={list.length} sub={`${live.length} live now`} subTone={live.length ? "up" : ""} />
            <Stat label="Student seats" value={students} sub="Joins across all your classes" />
            <Stat label="Ended classes" value={list.filter((c) => c.status === "ENDED").length} sub="Students can replay these" />
          </div>
          {live.length > 0 && (
            <div className="notice accent row between">
              <span>
                <b>{live[0].title}</b> is live with {live[0].students} students.
              </span>
              <Link className="button primary" to={`/app/classes/${live[0].id}`}>
                Go to class
              </Link>
            </div>
          )}
          <div className="grid two">
            <Panel title="How to run a great class">
              <div className="steps">
                {[
                  ["Create and share", "Make a class with up to six stocks and share the six-letter code."],
                  ["Mark your levels", "Use \"Mark level for class\" on the chart. Every student sees the line."],
                  ["Explain each idea", "Post buy or sell ideas with the stop-loss. The live price is stamped on each post."],
                  ["Check understanding", "Ask a quick quiz, close it, and discuss the answer."],
                ].map(([t, d], i) => (
                  <div key={t}>
                    <span className="n">{i + 1}</span>
                    <div>
                      <h3>{t}</h3>
                      <p className="muted small">{d}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel title="Recent classes" actions={<Link to="/app/classes">All</Link>}>
              {list.length ? (
                <div className="stack tight">
                  {list.slice(0, 6).map((c) => (
                    <Link key={c.id} to={`/app/classes/${c.id}`} className="row between" style={{ color: "var(--text)", padding: "8px 0", borderBottom: "1px solid var(--line-soft)" }}>
                      <span>
                        <b>{c.title}</b>
                        <div className="muted small">{c.started_at ? dateText(c.started_at) : "Not started"}</div>
                      </span>
                      <span className="row small muted">
                        <Users size={14} /> {c.students}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <Empty title="No classes yet" text="Create your first class to get a join code." action={<Link className="button primary" to="/app/classes">Create a class</Link>} />
              )}
            </Panel>
          </div>
          <Panel>
            <div className="row top">
              <CandlestickChart size={20} color="var(--accent)" />
              <div>
                <h3>Prepare before class</h3>
                <p className="muted small" style={{ margin: "4px 0 10px" }}>
                  Study any stock with candles, indicators and drawing tools on the chart screen.
                </p>
                <Link className="button sm" to="/app/trade">
                  Open charts
                </Link>
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
