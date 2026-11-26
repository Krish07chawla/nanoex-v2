import { dateTimeText, money, tone } from "../../format";
import { Empty, Loading, PageHead, Panel, Stat, useApi } from "../../components/ui";

const KIND = {
  ADMIN_CREDIT: ["Money received", "up"],
  ADMIN_DEBIT: ["Money taken back", "down"],
  TRADE_BUY: ["Bought shares", ""],
  TRADE_SELL: ["Sold shares", ""],
};

export default function Wallet() {
  const { data, loading } = useApi("/wallet");
  if (loading && !data) return <div className="page"><Loading rows={5} /></div>;
  if (!data) return null;
  return (
    <div className="page">
      <PageHead title="Wallet" subtitle="Every rupee in and out of your practice account." />
      <div className="grid two" style={{ marginBottom: 16 }}>
        <Stat label="Cash balance" value={money(data.balance)} sub="Includes cash held for open buy orders" />
        <Stat label="Capital received" value={money(data.capital)} sub="Money from the admin, used to measure your return" />
      </div>
      <Panel flush title="Ledger">
        {data.transactions.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>What</th>
                  <th>Note</th>
                  <th className="right">Amount</th>
                  <th className="right">Balance after</th>
                </tr>
              </thead>
              <tbody>
                {data.transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="muted small nowrap">{dateTimeText(t.created_at)}</td>
                    <td>
                      <span className={`pill ${KIND[t.kind]?.[1] || ""}`}>{KIND[t.kind]?.[0] || t.kind}</span>
                    </td>
                    <td className="muted">{t.note}</td>
                    <td className={`right num strong ${tone(t.amount)}`}>
                      {t.amount > 0 ? "+" : ""}
                      {money(t.amount)}
                    </td>
                    <td className="right num">{money(t.balance_after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Nothing yet" text="When the admin sends you practice money, it shows up here first." />
        )}
      </Panel>
    </div>
  );
}
