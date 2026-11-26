// Trading journal: how well the student trades, not just how much they made.

import { Link } from "react-router-dom";
import { compactMoney, dateTimeText, money, percent, tone } from "../../format";
import EquityChart from "../../components/EquityChart";
import { Empty, Loading, PageHead, Panel, Stat, useApi } from "../../components/ui";

export default function Journal() {
  const { data, loading } = useApi("/journal");
  if (loading && !data) return <div className="page"><Loading rows={6} /></div>;
  if (!data) return null;
  const maxAbs = Math.max(1, ...data.by_symbol.map((r) => Math.abs(r.pnl)));
  const pf = data.profit_factor;

  return (
    <div className="page">
      <PageHead title="Journal" subtitle="Your habits in numbers. Good traders review every trade." />
      <div className="grid four" style={{ marginBottom: 16 }}>
        <Stat label="Return" value={percent(data.total_pnl_pct)} sub={`${money(data.total_pnl)} on ${compactMoney(data.capital)}`} subTone={tone(data.total_pnl)} />
        <Stat label="Win rate" value={`${data.win_rate}%`} sub={`${data.closed_trades} closed trades`} />
        <Stat
          label="Profit factor"
          value={pf === null ? "–" : pf >= 999 ? "No losses" : pf.toFixed(2)}
          sub={pf === null ? "Close a trade to see it" : pf >= 1 ? "Wins outweigh losses" : "Losses outweigh wins"}
          subTone={pf === null ? "" : pf >= 1 ? "up" : "down"}
        />
        <Stat label="Worst drop from a peak" value={`${data.max_drawdown_pct}%`} sub={money(-data.max_drawdown)} subTone={data.max_drawdown ? "down" : ""} />
      </div>

      <div className="grid main-side" style={{ marginBottom: 16 }}>
        <Panel title="Account value over time">
          <EquityChart points={data.equity_curve} baseline={data.capital} height={260} />
        </Panel>
        <Panel title="Trade quality">
          <div className="stack tight">
            {[
              ["Average win", money(data.average_win), "up"],
              ["Average loss", money(data.average_loss), "down"],
              ["Expectancy per trade", money(data.expectancy), tone(data.expectancy)],
              ["Best trade", money(data.best_trade), "up"],
              ["Worst trade", money(data.worst_trade), "down"],
              ["Longest winning streak", `${data.best_win_streak} trades`, ""],
              ["Brokerage paid", money(data.total_charges), ""],
            ].map(([k, v, t]) => (
              <div key={k} className="kv" style={{ padding: "6px 0", borderBottom: "1px solid var(--line-soft)" }}>
                <span>{k}</span>
                <b className={t}>{v}</b>
              </div>
            ))}
          </div>
          {data.closed_trades >= 3 && Math.abs(data.average_loss) > data.average_win && (
            <div className="notice accent small" style={{ marginTop: 12 }}>
              Your average loss is bigger than your average win. Tighter stop-losses or later profit-taking would fix the balance.
            </div>
          )}
        </Panel>
      </div>

      <div className="grid two">
        <Panel title="Profit by stock">
          {data.by_symbol.length ? (
            data.by_symbol.map((r) => (
              <div key={r.symbol} className="hbar">
                <span className="strong">{r.symbol}</span>
                <span className="track">
                  <span className="fill" style={{ width: `${(Math.abs(r.pnl) / maxAbs) * 100}%`, background: r.pnl >= 0 ? "var(--up)" : "var(--down)" }} />
                </span>
                <span className={`right num ${tone(r.pnl)}`}>{money(r.pnl, 0)}</span>
              </div>
            ))
          ) : (
            <p className="muted">Close a trade to see which stocks work for you.</p>
          )}
        </Panel>
        <Panel title="Coach notes" subtitle="Written automatically when a trade closes">
          {data.reviews.length ? (
            <div className="scroll-box">
              {data.reviews.map((r) => (
                <div key={r.order_id} className="feed-item NOTE">
                  <div className="row between small">
                    <b>{r.symbol}</b>
                    <span className={`num strong ${tone(r.pnl)}`}>{money(r.pnl)}</span>
                  </div>
                  <p className="small pre" style={{ marginTop: 4 }}>
                    {r.review}
                  </p>
                  <div className="faint small" style={{ marginTop: 4 }}>
                    {dateTimeText(r.time)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="No reviews yet" text="Sell a stock you hold and a short review of the trade appears here." action={<Link className="button" to="/app/trade">Go to trading</Link>} />
          )}
        </Panel>
      </div>
    </div>
  );
}
