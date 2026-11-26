// Student home: account value, today's move, holdings, open orders and classes.

import { Link } from "react-router-dom";
import { ArrowUpRight, Bot, GraduationCap } from "lucide-react";
import { useAuth } from "../../auth";
import { useLive, useLiveEvents } from "../../live";
import { compactMoney, money, percent, tone } from "../../format";
import EquityChart from "../../components/EquityChart";
import { Change, Empty, Loading, PageHead, Panel, Stat, useApi } from "../../components/ui";

export default function Overview() {
  const { user } = useAuth();
  const { prices } = useLive();
  const portfolio = useApi("/portfolio");
  const journal = useApi("/journal");
  const orders = useApi("/orders?status=PENDING");
  const classes = useApi("/classes");
  useLiveEvents(() => {
    portfolio.reload();
    orders.reload();
  });

  const p = portfolio.data;
  // recompute values with the live prices so the page moves without reloading
  const holdings = (p?.holdings || []).map((h) => {
    const price = prices[h.symbol]?.price || h.price;
    const value = price * h.quantity;
    const cost = h.avg_price * h.quantity;
    return { ...h, price, value, pnl: value - cost, pnl_pct: cost ? ((value - cost) / cost) * 100 : 0 };
  });
  const holdingsValue = holdings.reduce((a, h) => a + h.value, 0);
  const total = p ? p.cash + holdingsValue : 0;
  const pnl = p ? total - p.capital : 0;
  const pnlPct = p?.capital ? (pnl / p.capital) * 100 : 0;
  const first = user.name.split(" ")[0];
  const live = (classes.data || []).filter((c) => c.status === "LIVE");

  return (
    <div className="page">
      <PageHead title={`Hello, ${first}`} subtitle="Here is how your practice account is doing.">
        <Link className="button primary" to="/app/trade">
          Open trading screen
        </Link>
      </PageHead>

      {live.length > 0 && (
        <div className="notice accent row between" style={{ marginBottom: 16 }}>
          <span>
            <span className="dot live" style={{ color: "var(--up)", marginRight: 8 }} />
            <b>{live[0].title}</b> with {live[0].trader} is live now.
          </span>
          <Link className="button primary" to={`/app/classes/${live[0].id}`}>
            Join class
          </Link>
        </div>
      )}

      {portfolio.loading && !p ? (
        <Loading rows={4} />
      ) : p && p.capital <= 0 ? (
        <Panel>
          <Empty
            title="Your wallet is empty for now"
            text="The admin sends practice money to students. As soon as it arrives you can start trading. Meanwhile, explore the charts or join a class."
            action={
              <Link className="button" to="/app/trade">
                Explore charts
              </Link>
            }
          />
        </Panel>
      ) : (
        p && (
          <div className="stack" style={{ gap: 16 }}>
            <div className="grid four">
              <Stat label="Account value" value={compactMoney(total)} sub={`${money(pnl)} (${percent(pnlPct)}) overall`} subTone={tone(pnl)} />
              <Stat label="Today" value={money(p.day_pnl)} sub="Change in your holdings today" subTone={tone(p.day_pnl)} />
              <Stat label="Cash to trade" value={compactMoney(p.available_cash)} sub={p.reserved_cash ? `${money(p.reserved_cash)} held for open orders` : "Nothing held for orders"} />
              <Stat
                label="Win rate"
                value={journal.data ? `${journal.data.win_rate}%` : "–"}
                sub={journal.data ? `${journal.data.closed_trades} closed trades` : ""}
              />
            </div>

            <div className="grid main-side">
              <Panel title="Account value" subtitle="Saved every 15 minutes while you hold positions" actions={<Link to="/app/journal">Open journal</Link>}>
                {journal.data ? <EquityChart points={journal.data.equity_curve} baseline={p.capital} /> : <Loading />}
              </Panel>
              <div className="stack">
                <Panel title="Open orders" actions={<Link to="/app/orders">All orders</Link>}>
                  {(orders.data || []).length ? (
                    <div className="stack tight">
                      {orders.data.slice(0, 5).map((o) => (
                        <div key={o.id} className="row between small">
                          <span>
                            <b className={o.side === "BUY" ? "up" : "down"}>{o.side}</b> {o.quantity} {o.symbol}
                          </span>
                          <span className="num muted">{o.limit_price ? money(o.limit_price) : "Market"}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="muted small">No waiting orders. Limit and stop orders show up here.</p>
                  )}
                </Panel>
                <Panel>
                  <div className="row top">
                    <Bot size={20} color="var(--accent)" />
                    <div className="grow">
                      <h3>Ask the coach</h3>
                      <p className="muted small" style={{ margin: "4px 0 10px" }}>
                        Ask about any stock or your own trades. Answers use your real portfolio.
                      </p>
                      <Link className="button sm" to="/app/coach">
                        Open AI coach
                      </Link>
                    </div>
                  </div>
                </Panel>
              </div>
            </div>

            <Panel title="Holdings" subtitle={`${holdings.length} stocks, live values`} actions={<Link to="/app/portfolio">Details</Link>} flush>
              {holdings.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Stock</th>
                        <th className="right">Qty</th>
                        <th className="right">Avg</th>
                        <th className="right">Price</th>
                        <th className="right">Today</th>
                        <th className="right">P&amp;L</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {holdings.map((h) => (
                        <tr key={h.symbol}>
                          <td>
                            <div className="sym">{h.symbol}</div>
                            <div className="sym-sub">{h.name}</div>
                          </td>
                          <td className="right">{h.quantity}</td>
                          <td className="right num">{money(h.avg_price)}</td>
                          <td className="right num">{money(h.price)}</td>
                          <td className="right">
                            <Change value={h.day_change_pct} />
                          </td>
                          <td className={`right num strong ${tone(h.pnl)}`}>
                            {money(h.pnl)} <span className="small">({percent(h.pnl_pct)})</span>
                          </td>
                          <td className="right">
                            <Link to={`/app/trade?symbol=${h.symbol}`} aria-label={`Trade ${h.symbol}`}>
                              <ArrowUpRight size={16} />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty title="No holdings yet" text="Pick a stock, study its chart and place your first trade." action={<Link className="button" to="/app/trade">Find a stock</Link>} />
              )}
            </Panel>

            {(classes.data || []).length === 0 && (
              <Panel>
                <div className="row top">
                  <GraduationCap size={20} color="var(--accent)" />
                  <div>
                    <h3>Join your first class</h3>
                    <p className="muted small" style={{ margin: "4px 0 10px" }}>
                      Ask your trader for the six-letter class code.
                    </p>
                    <Link className="button sm" to="/app/classes">
                      Enter a code
                    </Link>
                  </div>
                </div>
              </Panel>
            )}
          </div>
        )
      )}
    </div>
  );
}
