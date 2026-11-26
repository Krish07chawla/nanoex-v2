import { Trophy } from "lucide-react";
import { useAuth } from "../auth";
import { compactMoney, percent, tone } from "../format";
import { Avatar, Empty, Loading, PageHead, Panel, useApi } from "../components/ui";

const MEDAL = ["#F2A93B", "#B8C2D6", "#C98A5B"];

export default function Leaderboard() {
  const { user } = useAuth();
  const { data, loading } = useApi("/leaderboard");
  const rows = data || [];
  const top = rows.slice(0, 3);
  return (
    <div className="page">
      <PageHead title="Leaderboard" subtitle="Students ranked by return on the virtual money they were given." />
      {loading && !data ? (
        <Loading />
      ) : rows.length ? (
        <div className="stack" style={{ gap: 16 }}>
          <div className="grid three">
            {top.map((r, i) => (
              <div key={r.user_id} className="panel row" style={{ borderColor: i === 0 ? "var(--accent)" : undefined }}>
                <Trophy size={22} color={MEDAL[i]} />
                <div className="grow">
                  <div className="strong">{r.name}</div>
                  <div className="muted small">
                    {r.trades} trades, {r.win_rate}% wins
                  </div>
                </div>
                <div className={`strong num ${tone(r.return_pct)}`} style={{ fontSize: 20 }}>
                  {percent(r.return_pct)}
                </div>
              </div>
            ))}
          </div>
          <Panel flush>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Student</th>
                    <th className="right">Account value</th>
                    <th className="right">Trades</th>
                    <th className="right">Win rate</th>
                    <th className="right">Return</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.user_id} style={r.user_id === user.id ? { background: "var(--accent-soft)" } : undefined}>
                      <td className="strong">{r.rank}</td>
                      <td>
                        <span className="row">
                          <Avatar name={r.name} /> {r.name} {r.user_id === user.id && <span className="pill accent">You</span>}
                        </span>
                      </td>
                      <td className="right num">{compactMoney(r.total_value)}</td>
                      <td className="right">{r.trades}</td>
                      <td className="right">{r.win_rate}%</td>
                      <td className={`right num strong ${tone(r.return_pct)}`}>{percent(r.return_pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      ) : (
        <Panel>
          <Empty title="No rankings yet" text="Students appear here once the admin has sent them virtual money." />
        </Panel>
      )}
    </div>
  );
}
