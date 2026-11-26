// The order ticket on the trading screen, with risk tools.
// The ticket state lives in the Trade page so its prices can be drawn (and
// dragged) on the chart.

import { useMemo, useState } from "react";
import { ShieldCheck, Target } from "lucide-react";
import { api } from "../api";
import { useLive } from "../live";
import { money, num } from "../format";
import { Tabs } from "./ui";

const BROKERAGE = (value) => Math.min(value * 0.0003, 20);

export const emptyTicket = {
  side: "BUY",
  type: "MARKET",
  qty: 1,
  limit: "",
  bracket: false,
  target: "",
  stop: "",
  trail: 2,
  amo: false,
  riskPct: 1,
};

export default function OrderPanel({ symbol, ticket, setTicket, portfolio, onPlaced }) {
  const { prices, info, notify } = useLive();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = prices[symbol]?.price || 0;
  const set = (patch) => setTicket((t) => ({ ...t, ...patch }));
  const isBuy = ticket.side === "BUY";

  const holding = portfolio?.holdings?.find((h) => h.symbol === symbol);
  const cash = portfolio?.available_cash ?? 0;
  const capital = portfolio?.capital || portfolio?.total_value || 0;
  const entry = ticket.type === "LIMIT" && ticket.limit ? Number(ticket.limit) : live;
  const qty = Math.max(0, Math.floor(Number(ticket.qty) || 0));
  const value = qty * entry;
  const charges = BROKERAGE(value);
  const maxBuy = entry ? Math.floor(cash / (entry * 1.0003)) : 0;
  const maxSell = holding?.available ?? 0;

  // the stop used for risk maths: bracket stop for buys, trigger for stop-loss sells
  const stop = isBuy && ticket.bracket && ticket.stop ? Number(ticket.stop) : null;
  const target = isBuy && ticket.bracket && ticket.target ? Number(ticket.target) : null;
  const risk = stop && entry > stop ? (entry - stop) * qty : null;
  const reward = target && target > entry ? (target - entry) * qty : null;
  const ratio = risk && reward ? reward / risk : null;
  const riskQty = useMemo(() => {
    if (!stop || entry <= stop || !capital) return null;
    return Math.max(1, Math.floor((capital * (Number(ticket.riskPct) || 0)) / 100 / (entry - stop)));
  }, [stop, entry, capital, ticket.riskPct]);

  const types = isBuy
    ? [["MARKET", "Market"], ["LIMIT", "Limit"]]
    : [["MARKET", "Market"], ["LIMIT", "Limit"], ["STOP_LOSS", "Stop-loss"], ["TRAILING_STOP", "Trailing"]];

  function chooseSide(side) {
    set({ side, type: side === "BUY" && ticket.type !== "LIMIT" ? "MARKET" : ticket.type === "LIMIT" ? "LIMIT" : "MARKET", bracket: false });
    setError("");
  }

  function prefillBracket(on) {
    if (on && live) {
      set({ bracket: true, stop: ticket.stop || (entry * 0.98).toFixed(2), target: ticket.target || (entry * 1.04).toFixed(2) });
    } else set({ bracket: on });
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    const body = { symbol, side: ticket.side, order_type: ticket.type, quantity: qty, amo: ticket.amo };
    if (ticket.type === "LIMIT" || ticket.type === "STOP_LOSS") body.limit_price = Number(ticket.limit);
    if (ticket.type === "TRAILING_STOP") body.trail_pct = Number(ticket.trail);
    if (isBuy && ticket.bracket) {
      if (ticket.target) body.target_price = Number(ticket.target);
      if (ticket.stop) body.stop_price = Number(ticket.stop);
    }
    setBusy(true);
    try {
      const order = await api("/orders", { method: "POST", body });
      const verb = order.side === "BUY" ? "Bought" : "Sold";
      if (order.status === "FILLED") notify(`${verb} ${order.quantity} ${order.symbol} at ${money(order.fill_price)}`, "order");
      else notify(`${order.amo ? "After-market order" : "Order"} placed: ${order.side} ${order.quantity} ${order.symbol}. It will fill when the price is reached.`, "info");
      onPlaced?.(order);
      set({ limit: "", bracket: false, target: "", stop: "" });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel stack" onSubmit={submit} aria-label="Order ticket">
      <div className="ticket-sides">
        <button type="button" className={isBuy ? "on buy-on" : ""} onClick={() => chooseSide("BUY")}>
          Buy
        </button>
        <button type="button" className={!isBuy ? "on sell-on" : ""} onClick={() => chooseSide("SELL")}>
          Sell
        </button>
      </div>

      <Tabs small value={ticket.type} onChange={(type) => set({ type })} options={types} />

      <div className="grid two" style={{ gap: 10 }}>
        <label className="field">
          Quantity
          <input type="number" min="1" step="1" value={ticket.qty} onChange={(e) => set({ qty: e.target.value })} />
        </label>
        {(ticket.type === "LIMIT" || ticket.type === "STOP_LOSS") && (
          <label className="field">
            {ticket.type === "LIMIT" ? "Limit price" : "Trigger price"}
            <input type="number" min="0" step="0.05" value={ticket.limit} placeholder={num(live)} onChange={(e) => set({ limit: e.target.value })} />
          </label>
        )}
        {ticket.type === "TRAILING_STOP" && (
          <label className="field">
            Trail by
            <div className="input-suffix">
              <input type="number" min="0.1" max="20" step="0.1" value={ticket.trail} onChange={(e) => set({ trail: e.target.value })} />
              <span>%</span>
            </div>
          </label>
        )}
        {ticket.type === "MARKET" && (
          <label className="field">
            Price
            <input value={live ? `≈ ${num(live)}` : "–"} disabled />
          </label>
        )}
      </div>

      <div className="row wrap" style={{ gap: 6 }}>
        {(isBuy ? [0.25, 0.5, 1] : [0.5, 1]).map((part) => {
          const n = Math.floor((isBuy ? maxBuy : maxSell) * part);
          return (
            <button key={part} type="button" className="sm" disabled={!n} onClick={() => set({ qty: n })}>
              {part === 1 ? "Max" : `${part * 100}%`} {n ? `(${n})` : ""}
            </button>
          );
        })}
        <span className="faint small">
          {isBuy ? `Can buy up to ${maxBuy}` : `You can sell ${maxSell}`}
        </span>
      </div>

      {ticket.type === "STOP_LOSS" && <p className="small muted">Sells if the price falls to the trigger. Drag the dashed line on the chart to adjust it.</p>}
      {ticket.type === "TRAILING_STOP" && live > 0 && (
        <p className="small muted">
          Starts at {money(live * (1 - ticket.trail / 100))} and moves up with every new high. Sells when the price drops {ticket.trail}% from its best.
        </p>
      )}

      {isBuy && (
        <label className="check">
          <input type="checkbox" checked={ticket.bracket} onChange={(e) => prefillBracket(e.target.checked)} />
          <ShieldCheck size={15} /> Add target and stop-loss (bracket order)
        </label>
      )}
      {isBuy && ticket.bracket && (
        <div className="stack tight" style={{ background: "var(--panel-2)", padding: 12, borderRadius: 10 }}>
          <div className="grid two" style={{ gap: 10 }}>
            <label className="field">
              <span className="row" style={{ gap: 4 }}>
                <Target size={13} /> Target
              </span>
              <input type="number" step="0.05" value={ticket.target} onChange={(e) => set({ target: e.target.value })} />
            </label>
            <label className="field">
              Stop-loss
              <input type="number" step="0.05" value={ticket.stop} onChange={(e) => set({ stop: e.target.value })} />
            </label>
          </div>
          {risk !== null && (
            <>
              <div className="kv">
                <span>You risk</span>
                <b className="down">{money(risk)} {capital ? `(${((risk / capital) * 100).toFixed(2)}% of capital)` : ""}</b>
              </div>
              {reward !== null && (
                <div className="kv">
                  <span>You could make</span>
                  <b className="up">{money(reward)}</b>
                </div>
              )}
              {ratio !== null && (
                <>
                  <div className="rr-bar" aria-hidden>
                    <span className="risk" style={{ flex: 1 }} />
                    <span className="reward" style={{ flex: Math.min(ratio, 6) }} />
                  </div>
                  <div className="kv">
                    <span>Risk : reward</span>
                    <b className={ratio >= 2 ? "up" : ratio < 1 ? "down" : ""}>1 : {ratio.toFixed(2)}</b>
                  </div>
                  <p className="small faint">{ratio >= 2 ? "Healthy: the possible gain is at least twice the risk." : "Many traders look for at least 1 : 2 before entering."}</p>
                </>
              )}
            </>
          )}
          <div className="row" style={{ gap: 8, marginTop: 4 }}>
            <span className="small muted">Size by risk</span>
            <div className="input-suffix" style={{ width: 80 }}>
              <input type="number" min="0.1" max="10" step="0.1" value={ticket.riskPct} onChange={(e) => set({ riskPct: e.target.value })} />
              <span>%</span>
            </div>
            <button type="button" className="sm" disabled={!riskQty} onClick={() => set({ qty: riskQty })}>
              Use {riskQty || "–"} shares
            </button>
          </div>
        </div>
      )}

      <div>
        <div className="kv">
          <span>Order value</span>
          <b>{money(value)}</b>
        </div>
        <div className="kv">
          <span>Brokerage (0.03%, max ₹20)</span>
          <b>{money(charges)}</b>
        </div>
        <div className="kv">
          <span>{isBuy ? "Cash available" : "Shares available"}</span>
          <b>{isBuy ? money(cash) : maxSell}</b>
        </div>
      </div>

      {!info.market_open && (
        <label className="check">
          <input type="checkbox" checked={ticket.amo} onChange={(e) => set({ amo: e.target.checked })} />
          After-market order (fills when NSE opens)
        </label>
      )}

      {error && <div className="notice error">{error}</div>}
      <button className={isBuy ? "buy block" : "sell block"} disabled={busy || !qty || !live}>
        {busy ? "Placing…" : `${isBuy ? "Buy" : "Sell"} ${qty || ""} ${symbol}`}
      </button>
      <p className="faint small center">Shortcuts: B buy, S sell. Virtual money only.</p>
    </form>
  );
}
