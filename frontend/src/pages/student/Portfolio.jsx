import { Link } from "react-router-dom";
import { useLive, useLiveEvents } from "../../live";
import { compactMoney, money, percent, tone } from "../../format";
import { Change, Empty, Loading, PageHead, Panel, Stat, useApi } from "../../components/ui";

const SECTOR_COLORS = ["#F2A93B", "#5B8CFF", "#22B58A", "#B07CFF", "#2EC5CE", "#EF5B5F", "#8A9BBC", "#E5C07B"];

export default function Portfolio() {
  const { prices } = useLive();
  const { data, loading, reload } = useApi("/portfolio");
  useLiveEvents(reload);
  if (loading && !data) return <div className="page"><Loading rows={5} /></div>;
  if (!data) return null;

  const holdings = data.holdings.map((h) => {
    const price = prices[h.symbol]?.price || h.price;
    const value = price * h.quantity;
    const cost = h.avg_price * h.quantity;
    return { ...h, price, value, cost, pnl: value - cost, pnl_pct: cost ? ((value - cost) / cost) * 100 : 0 };
  });
  const invested = holdings.reduce((a, h) => a + h.cost, 0);
  const current = holdings.reduce((a, h) => a + h.value, 0);
  const total = data.cash + current;
  const sectors = {};
  holdings.forEach((h) => (sectors[h.sector] = (sectors[h.sector] || 0) + h.value));
  const sectorList = Object.entries(sectors).sort((a, b) => b[1] - a[1]);

  return (
    <div className="page">
      <PageHead title="Portfolio" subtitle="Your holdings at live prices." />
      <div className="grid four" style={{ marginBottom: 16 }}>
        <Stat label="Account value" value={compactMoney(total)} sub={`${percent(data.capital ? ((total - data.capital) / data.capital) * 100 : 0)} on ${compactMoney(data.capital)} capital`} subTone={tone(total - data.capital)} />
        <Stat label="Invested" value={compactMoney(invested)} sub={`${holdings.length} stocks`} />
        <Stat label="Unrealised P&L" value={money(current - invested)} sub="If you sold everything now" subTone={tone(current - invested)} />
        <Stat label="Realised P&L" value={money(data.realized_pnl)} sub="From closed trades, after brokerage" subTone={tone(data.realized_pnl)} />
      </div>
      <div className="grid main-side">
        <Panel flush title="Holdings">
          {holdings.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th className="right">Qty</th>
                    <th className="right">Free</th>
                    <th className="right">Avg</th>
                    <th className="right">Price</th>
                    <th className="right">Value</th>
                    <th className="right">Today</th>
                    <th className="right">P&amp;L</th>
                  </tr>
                </thead>
                <tbody>
                  {holdings.map((h) => (
                    <tr key={h.symbol}>
                      <td>
                        <Link to={`/app/trade?symbol=${h.symbol}`} className="sym" style={{ color: "var(--text)" }}>
                          {h.symbol}
                        </Link>
                        <div className="sym-sub">{h.sector}</div>
                      </td>
                      <td className="right">{h.quantity}</td>
                      <td className="right" title="Shares not set aside for open sell orders">
                        {h.available}
                      </td>
                      <td className="right num">{money(h.avg_price)}</td>
                      <td className="right num">{money(h.price)}</td>
                      <td className="right num">{money(h.value)}</td>
                      <td className="right">
                        <Change value={h.day_change_pct} />
                      </td>
                      <td className={`right num strong ${tone(h.pnl)}`}>
                        {money(h.pnl)}
                        <div className="small">{percent(h.pnl_pct)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No holdings" text="When you buy a stock it appears here with its live profit or loss." action={<Link className="button" to="/app/trade">Start trading</Link>} />
          )}
        </Panel>
        <Panel title="Where your money is" subtitle="Cash and sectors">
          <div className="stack tight">
            {[["Cash", data.cash], ...sectorList].map(([name, value], i) => (
              <div key={name} className="hbar" style={{ gridTemplateColumns: "100px minmax(0,1fr) 54px" }}>
                <span>{name}</span>
                <span className="track">
                  <span className="fill" style={{ width: `${(value / total) * 100}%`, background: i === 0 ? "var(--faint)" : SECTOR_COLORS[(i - 1) % SECTOR_COLORS.length] }} />
                </span>
                <span className="right num muted">{((value / total) * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
          {sectorList.length > 0 && sectorList[0][1] / total > 0.5 && (
            <div className="notice accent small" style={{ marginTop: 14 }}>
              More than half of your account is in {sectorList[0][0]}. Spreading across sectors lowers the damage from one bad day.
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
