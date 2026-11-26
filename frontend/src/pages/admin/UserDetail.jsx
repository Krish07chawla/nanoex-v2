import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api";
import { useLive } from "../../live";
import { compactMoney, dateTimeText, money, orderTypeText, percent, tone } from "../../format";
import { Drawer, ErrorNote, Loading, PageHead, Panel, RoleBadge, Stat, Tabs, useApi } from "../../components/ui";

export default function UserDetail() {
  const { id } = useParams();
  const { notify } = useLive();
  const { data, loading, error } = useApi(`/admin/users/${id}`);
  const [tab, setTab] = useState("holdings");
  const [reset, setReset] = useState(false);
  const [password, setPassword] = useState("");
  const [resetError, setResetError] = useState("");

  if (loading && !data) return <div className="page"><Loading rows={5} /></div>;
  if (error) return <div className="page"><div className="notice error">{error}</div></div>;
  if (!data) return null;
  const u = data.user;
  const p = data.portfolio;

  async function doReset(e) {
    e.preventDefault();
    try {
      await api(`/admin/users/${id}/password`, { method: "POST", body: { new_password: password } });
      notify(`Password reset for ${u.name}`);
      setReset(false);
      setPassword("");
    } catch (err) {
      setResetError(err.message);
    }
  }

  return (
    <div className="page">
      <PageHead title={u.name} subtitle={u.email}>
        <RoleBadge role={u.role} />
        <button onClick={() => setReset(true)}>Reset password</button>
        <Link className="button" to="/app/admin/users">
          Back to users
        </Link>
      </PageHead>
      {p ? (
        <div className="stack" style={{ gap: 16 }}>
          <div className="grid four">
            <Stat label="Account value" value={compactMoney(p.total_value)} sub={`${percent(p.total_pnl_pct)} return`} subTone={tone(p.total_pnl)} />
            <Stat label="Cash" value={money(p.cash)} sub={`${money(p.reserved_cash)} held for orders`} />
            <Stat label="Capital given" value={money(p.capital)} />
            <Stat label="Realised P&L" value={money(p.realized_pnl)} subTone={tone(p.realized_pnl)} sub="From closed trades" />
          </div>
          <Panel flush>
            <div style={{ padding: "14px 16px 4px" }}>
              <Tabs small value={tab} onChange={setTab} options={[["holdings", "Holdings"], ["orders", "Orders"], ["ledger", "Wallet ledger"]]} />
            </div>
            <div className="table-wrap">
              {tab === "holdings" && (
                <table>
                  <thead>
                    <tr>
                      <th>Stock</th>
                      <th className="right">Qty</th>
                      <th className="right">Avg</th>
                      <th className="right">Price</th>
                      <th className="right">P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.holdings.map((h) => (
                      <tr key={h.symbol}>
                        <td className="sym">{h.symbol}</td>
                        <td className="right">{h.quantity}</td>
                        <td className="right num">{money(h.avg_price)}</td>
                        <td className="right num">{money(h.price)}</td>
                        <td className={`right num ${tone(h.pnl)}`}>{money(h.pnl)}</td>
                      </tr>
                    ))}
                    {!p.holdings.length && (
                      <tr>
                        <td colSpan={5} className="muted center">No holdings</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
              {tab === "orders" && (
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Stock</th>
                      <th>Side</th>
                      <th>Type</th>
                      <th className="right">Qty</th>
                      <th className="right">Price</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.orders.map((o) => (
                      <tr key={o.id}>
                        <td className="muted small">{dateTimeText(o.filled_at || o.created_at)}</td>
                        <td className="sym">{o.symbol}</td>
                        <td className={o.side === "BUY" ? "up" : "down"}>{o.side}</td>
                        <td>{orderTypeText[o.order_type]}</td>
                        <td className="right">{o.quantity}</td>
                        <td className="right num">{o.fill_price ? money(o.fill_price) : o.limit_price ? money(o.limit_price) : "–"}</td>
                        <td>{o.status.toLowerCase()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {tab === "ledger" && (
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Kind</th>
                      <th>Note</th>
                      <th className="right">Amount</th>
                      <th className="right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="muted small">{dateTimeText(t.created_at)}</td>
                        <td>{t.kind.replace("_", " ").toLowerCase()}</td>
                        <td className="muted">{t.note}</td>
                        <td className={`right num ${tone(t.amount)}`}>{money(t.amount)}</td>
                        <td className="right num">{money(t.balance_after)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Panel>
        </div>
      ) : (
        <Panel>
          <p className="muted">{u.role === "TRADER" ? "Traders do not hold a portfolio. Their classes are listed on the classes page." : "Admin account."}</p>
        </Panel>
      )}
      {reset && (
        <Drawer title={`Reset password for ${u.name}`} onClose={() => setReset(false)} center>
          <form className="stack" onSubmit={doReset}>
            <label className="field">
              New password
              <input value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
            </label>
            <ErrorNote error={resetError} />
            <button className="primary">Set new password</button>
          </form>
        </Drawer>
      )}
    </div>
  );
}
