// The trading terminal: watchlist, candlestick chart with analysis tools,
// order ticket, market depth, and your orders and position for the stock.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BellPlus, X } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useLive, useLiveEvents } from "../live";
import { dateTimeText, money, num, orderTypeText, percent, tone } from "../format";
import CandleChart from "../components/CandleChart";
import OrderPanel, { emptyTicket } from "../components/OrderPanel";
import { Depth, QuoteHeader, Watchlist } from "../components/MarketBits";
import { Empty, Panel, Tabs } from "../components/ui";
import { toDate } from "../format";

function AlertBox({ symbol }) {
  const { prices, notify } = useLive();
  const [alerts, setAlerts] = useState([]);
  const [price, setPrice] = useState("");
  const load = useCallback(() => api("/alerts").then(setAlerts).catch(() => {}), []);
  useEffect(() => {
    load();
  }, [load]);
  useLiveEvents((e) => e.type === "alert" && load());
  const live = prices[symbol]?.price || 0;

  async function add(e) {
    e.preventDefault();
    const target = Number(price);
    if (!target) return;
    await api("/alerts", { method: "POST", body: { symbol, direction: target >= live ? "ABOVE" : "BELOW", price: target } });
    notify(`Alert set: ${symbol} ${target >= live ? "above" : "below"} ${money(target)}`);
    setPrice("");
    load();
  }
  async function remove(id) {
    await api(`/alerts/${id}`, { method: "DELETE" });
    load();
  }
  const mine = alerts.filter((a) => a.symbol === symbol && !a.triggered);
  return (
    <Panel title="Price alert" subtitle="Get a pop-up when the price crosses a level">
      <form className="row" onSubmit={add}>
        <input type="number" step="0.05" placeholder={num(live)} value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Alert price" />
        <button className="sm" disabled={!price}>
          <BellPlus size={14} /> Set
        </button>
      </form>
      {mine.length > 0 && (
        <div className="stack tight" style={{ marginTop: 10 }}>
          {mine.map((a) => (
            <div key={a.id} className="row between small">
              <span>
                {a.direction === "ABOVE" ? "Above" : "Below"} <b className="num">{money(a.price)}</b>
              </span>
              <button className="ghost icon" onClick={() => remove(a.id)} aria-label="Delete alert">
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function SymbolOrders({ symbol, orders, portfolio, onChange }) {
  const [tab, setTab] = useState("open");
  const pending = orders.filter((o) => o.status === "PENDING" && o.symbol === symbol);
  const done = orders.filter((o) => o.status !== "PENDING" && o.symbol === symbol).slice(0, 12);
  const holding = portfolio?.holdings?.find((h) => h.symbol === symbol);
  async function cancel(id) {
    await api(`/orders/${id}`, { method: "DELETE" });
    onChange();
  }
  return (
    <Panel flush>
      <div style={{ padding: "12px 16px 0" }}>
        <Tabs small value={tab} onChange={setTab} options={[["open", `Open orders ${pending.length}`], ["position", "Position"], ["history", "History"]]} />
      </div>
      <div className="table-wrap" style={{ padding: "6px 4px 8px" }}>
        {tab === "open" &&
          (pending.length ? (
            <table>
              <thead>
                <tr>
                  <th>Side</th>
                  <th>Type</th>
                  <th className="right">Qty</th>
                  <th className="right">Price</th>
                  <th>Placed</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pending.map((o) => (
                  <tr key={o.id}>
                    <td className={o.side === "BUY" ? "up strong" : "down strong"}>{o.side}</td>
                    <td>
                      {orderTypeText[o.order_type]} {o.amo && <span className="pill">AMO</span>} {o.parent_id && <span className="pill info">Bracket</span>}
                    </td>
                    <td className="right">{o.quantity}</td>
                    <td className="right num">{o.limit_price ? money(o.limit_price) : "Market"}</td>
                    <td className="muted small">{dateTimeText(o.created_at)}</td>
                    <td className="right">
                      <button className="sm danger" onClick={() => cancel(o.id)}>
                        Cancel
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="No open orders" text={`Limit, stop-loss and bracket orders for ${symbol} wait here until the price is reached.`} />
          ))}
        {tab === "position" &&
          (holding ? (
            <table>
              <thead>
                <tr>
                  <th className="right">Qty</th>
                  <th className="right">Avg price</th>
                  <th className="right">Now</th>
                  <th className="right">Value</th>
                  <th className="right">P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="right">{holding.quantity}</td>
                  <td className="right num">{money(holding.avg_price)}</td>
                  <td className="right num">{money(holding.price)}</td>
                  <td className="right num">{money(holding.value)}</td>
                  <td className={`right num strong ${tone(holding.pnl)}`}>
                    {money(holding.pnl)} ({percent(holding.pnl_pct)})
                  </td>
                </tr>
              </tbody>
            </table>
          ) : (
            <Empty title={`You do not own ${symbol}`} text="Buy from the ticket on the right. Your average price and live profit will show here." />
          ))}
        {tab === "history" &&
          (done.length ? (
            <table>
              <thead>
                <tr>
                  <th>Side</th>
                  <th>Status</th>
                  <th className="right">Qty</th>
                  <th className="right">Price</th>
                  <th className="right">P&amp;L</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {done.map((o) => (
                  <tr key={o.id}>
                    <td className={o.side === "BUY" ? "up strong" : "down strong"}>{o.side}</td>
                    <td>
                      <span className={`pill ${o.status === "FILLED" ? "up" : o.status === "REJECTED" ? "down" : ""}`}>{o.status.toLowerCase()}</span>
                    </td>
                    <td className="right">{o.quantity}</td>
                    <td className="right num">{o.fill_price ? money(o.fill_price) : "–"}</td>
                    <td className={`right num ${tone(o.realized_pnl)}`}>{o.side === "SELL" && o.status === "FILLED" ? money(o.realized_pnl) : ""}</td>
                    <td className="muted small">{dateTimeText(o.filled_at || o.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="No trades yet" text={`Your filled and cancelled ${symbol} orders will be listed here.`} />
          ))}
      </div>
    </Panel>
  );
}

export default function Trade() {
  const { user } = useAuth();
  const { stocks } = useLive();
  const [params, setParams] = useSearchParams();
  const symbol = (params.get("symbol") || "RELIANCE").toUpperCase();
  const isStudent = user.role === "STUDENT";
  const [ticket, setTicket] = useState(emptyTicket);
  const [portfolio, setPortfolio] = useState(null);
  const [orders, setOrders] = useState([]);

  const refresh = useCallback(() => {
    if (!isStudent) return;
    api("/portfolio").then(setPortfolio).catch(() => {});
    api("/orders").then(setOrders).catch(() => {});
  }, [isStudent]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  useLiveEvents((e) => e.type === "order" && refresh());

  const pick = useCallback((s) => setParams({ symbol: s }), [setParams]);

  // keyboard: B buy, S sell, / search
  useEffect(() => {
    function onKey(e) {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "/") {
        e.preventDefault();
        document.getElementById("stock-search")?.focus();
      }
      if (!isStudent) return;
      if (e.key === "b" || e.key === "B") setTicket((t) => ({ ...t, side: "BUY" }));
      if (e.key === "s" || e.key === "S") setTicket((t) => ({ ...t, side: "SELL", bracket: false }));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isStudent]);

  // reset prices in the ticket when the stock changes
  useEffect(() => {
    setTicket((t) => ({ ...emptyTicket, side: t.side }));
  }, [symbol]);

  // the ticket's prices become lines on the chart, which can be dragged
  const orderLines = useMemo(() => {
    if (!isStudent) return [];
    const lines = [];
    if ((ticket.type === "LIMIT" || ticket.type === "STOP_LOSS") && ticket.limit)
      lines.push({ id: "limit", price: Number(ticket.limit), title: ticket.type === "LIMIT" ? "Limit" : "Stop trigger", color: "#5B8CFF", draggable: true });
    if (ticket.side === "BUY" && ticket.bracket) {
      if (ticket.target) lines.push({ id: "target", price: Number(ticket.target), title: "Target", color: "#22B58A", draggable: true });
      if (ticket.stop) lines.push({ id: "stop", price: Number(ticket.stop), title: "Stop-loss", color: "#EF5B5F", draggable: true });
    }
    for (const o of orders) {
      if (o.status === "PENDING" && o.symbol === symbol && o.limit_price)
        lines.push({ id: `order-${o.id}`, price: o.limit_price, title: `${o.side} ${o.quantity}`, color: o.side === "BUY" ? "#22B58A" : "#EF5B5F", draggable: false });
    }
    const holding = portfolio?.holdings?.find((h) => h.symbol === symbol);
    if (holding) lines.push({ id: "avg", price: holding.avg_price, title: `Avg ${holding.quantity}`, color: "#8A9BBC", draggable: false });
    return lines;
  }, [ticket, orders, portfolio, symbol, isStudent]);

  const onDrag = useCallback((id, price) => {
    const value = price.toFixed(2);
    if (id === "limit") setTicket((t) => ({ ...t, limit: value }));
    if (id === "target") setTicket((t) => ({ ...t, target: value }));
    if (id === "stop") setTicket((t) => ({ ...t, stop: value }));
  }, []);

  const markers = useMemo(
    () =>
      orders
        .filter((o) => o.status === "FILLED" && o.symbol === symbol && o.filled_at)
        .map((o) => ({ time: Math.floor(toDate(o.filled_at).getTime() / 1000), side: o.side, text: `${o.side === "BUY" ? "B" : "S"} ${o.quantity}` })),
    [orders, symbol]
  );

  const stock = stocks.find((s) => s.symbol === symbol);

  return (
    <div className="terminal">
      <Watchlist symbol={symbol} onPick={pick} canStar={isStudent} />
      <div className="center-col">
        <QuoteHeader symbol={symbol} stock={stock} />
        <div className="panel flush">
          <CandleChart symbol={symbol} orderLines={orderLines} onOrderLineDrag={onDrag} markers={markers} minHeight={460} />
        </div>
        {isStudent && <SymbolOrders symbol={symbol} orders={orders} portfolio={portfolio} onChange={refresh} />}
      </div>
      <div className="side-col">
        {isStudent ? (
          portfolio && portfolio.capital <= 0 && portfolio.cash <= 0 ? (
            <Panel title="Waiting for virtual money">
              <p className="muted">Your wallet is empty. The admin sends practice money to students; you can trade as soon as it arrives.</p>
            </Panel>
          ) : (
            <OrderPanel symbol={symbol} ticket={ticket} setTicket={setTicket} portfolio={portfolio} onPlaced={refresh} />
          )
        ) : (
          <Panel title="Chart tools">
            <p className="muted small">Students trade from this screen. As a {user.role.toLowerCase()} you can study any stock with the same candles, indicators and drawing tools.</p>
          </Panel>
        )}
        <Depth symbol={symbol} />
        {isStudent && <AlertBox symbol={symbol} />}
      </div>
    </div>
  );
}
