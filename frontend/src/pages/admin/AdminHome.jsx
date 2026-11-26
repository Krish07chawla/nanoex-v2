import { Link } from "react-router-dom";
import { compactMoney } from "../../format";
import { Loading, PageHead, Panel, Stat, useApi } from "../../components/ui";

export default function AdminHome() {
  const { data, loading } = useApi("/admin/stats");
  const pending = useApi("/admin/users?role=TRADER");
  if (loading && !data) return <div className="page"><Loading rows={5} /></div>;
  if (!data) return null;
  const waiting = (pending.data || []).filter((u) => !u.is_approved);
  const max = Math.max(1, ...data.daily_trades.map((d) => d.trades));
  return (
    <div className="page">
      <PageHead title="Platform overview" subtitle="Everything happening on NanoEX right now.">
        <Link className="button primary" to="/app/admin/users">
          Manage users
        </Link>
      </PageHead>
      {waiting.length > 0 && (
        <div className="notice accent row between" style={{ marginBottom: 16 }}>
          <span>
            {waiting.length} trader{waiting.length > 1 ? "s are" : " is"} waiting for approval: {waiting.map((u) => u.name).join(", ")}.
          </span>
          <Link className="button primary" to="/app/admin/users?filter=pending">
            Review
          </Link>
        </div>
      )}
      <div className="grid four" style={{ marginBottom: 16 }}>
        <Stat label="Students" value={data.students} sub={`${data.traders} traders, ${data.disabled} disabled accounts`} />
        <Stat label="Virtual money issued" value={compactMoney(data.money_issued)} sub="Net of money taken back" />
        <Stat label="Trades today" value={data.trades_today} sub={`${compactMoney(data.volume_today)} traded`} />
        <Stat label="Classes" value={data.classes} sub={`${data.live_classes} live now`} subTone={data.live_classes ? "up" : ""} />
      </div>
      <div className="grid main-side">
        <Panel title="Trades per day" subtitle="Last 14 days">
          <div className="columns">
            {data.daily_trades.map((d) => (
              <div key={d.day} className="col" title={`${d.day}: ${d.trades} trades`}>
                <span className="muted">{d.trades || ""}</span>
                <i style={{ height: `${(d.trades / max) * 100}%` }} />
                <span>{d.day.slice(8)}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Quick actions">
          <div className="stack tight">
            <Link className="button" to="/app/admin/users?action=fund">
              Send virtual money
            </Link>
            <Link className="button" to="/app/admin/users?action=create">
              Create accounts
            </Link>
            <Link className="button" to="/app/admin/audit">
              Read the audit log
            </Link>
            <Link className="button" to="/app/leaderboard">
              See the leaderboard
            </Link>
          </div>
          <p className="faint small" style={{ marginTop: 12 }}>
            Total trades ever: {data.total_trades}. Users: {data.users}.
          </p>
        </Panel>
      </div>
    </div>
  );
}
