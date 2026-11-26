import { useState } from "react";
import { Download, Pencil } from "lucide-react";
import { api } from "../../api";
import { useLiveEvents } from "../../live";
import { dateTimeText, money, orderTypeText, tone } from "../../format";
import { Drawer, Empty, ErrorNote, Loading, PageHead, Panel, Tabs, useApi } from "../../components/ui";

const FILTERS = [
  ["", "All"],
  ["PENDING", "Open"],
  ["FILLED", "Filled"],
  ["CANCELLED", "Cancelled"],
  ["REJECTED", "Rejected"],
];

function EditOrder({ order, onClose, onSaved }) {
  const [qty, setQty] = useState(order.quantity);
  const [price, setPrice] = useState(order.limit_price || "");
  const [error, setError] = useState("");
  async function save(e) {
    e.preventDefault();
    try {
      const body = { quantity: Number(qty) };
      if (order.order_type !== "MARKET" && order.order_type !== "TRAILING_STOP") body.limit_price = Number(price);
      await api(`/orders/${order.id}`, { method: "PATCH", body });
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <Drawer title={`Change ${order.side.toLowerCase()} ${order.symbol}`} onClose={onClose} center>
      <form className="stack" onSubmit={save}>
        <label className="field">
          Quantity
          <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        {order.order_type !== "MARKET" && order.order_type !== "TRAILING_STOP" && (
          <label className="field">
            {order.order_type === "LIMIT" ? "Limit price" : "Trigger price"}
            <input type="number" step="0.05" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
        )}
        <ErrorNote error={error} />
        <button className="primary">Save changes</button>
      </form>
    </Drawer>
  );
}

export default function Orders() {
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(null);
  const { data, loading, reload } = useApi(`/orders${status ? `?status=${status}` : ""}`);
  useLiveEvents(reload);

  async function cancel(id) {
    await api(`/orders/${id}`, { method: "DELETE" });
    reload();
  }
  async function download() {
    const response = await api("/trades/export", { raw: true });
    const blob = await response.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "nanoex-trades.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <div className="page">
      <PageHead title="Orders" subtitle="Everything you placed, newest first.">
        <button onClick={download}>
          <Download size={15} /> Download trades (CSV)
        </button>
      </PageHead>
      <Panel flush>
        <div style={{ padding: "14px 16px 4px" }}>
          <Tabs small value={status} onChange={setStatus} options={FILTERS} />
        </div>
        {loading && !data ? (
          <div style={{ padding: 16 }}>
            <Loading />
          </div>
        ) : data && data.length ? (
          <div className="table-wrap">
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
                  <th className="right">P&amp;L</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.map((o) => (
                  <tr key={o.id} onClick={() => o.review && setOpen(o)} style={{ cursor: o.review ? "pointer" : "default" }}>
                    <td className="muted small nowrap">{dateTimeText(o.filled_at || o.created_at)}</td>
                    <td className="sym">{o.symbol}</td>
                    <td className={o.side === "BUY" ? "up strong" : "down strong"}>{o.side}</td>
                    <td className="nowrap">
                      {orderTypeText[o.order_type]} {o.amo && <span className="pill">AMO</span>} {o.source === "BRACKET" && <span className="pill info">Bracket</span>}{" "}
                      {o.source === "AI" && <span className="pill accent">AI idea</span>}
                    </td>
                    <td className="right">{o.quantity}</td>
                    <td className="right num">{o.fill_price ? money(o.fill_price) : o.limit_price ? money(o.limit_price) : "Market"}</td>
                    <td>
                      <span className={`pill ${o.status === "FILLED" ? "up" : o.status === "REJECTED" ? "down" : o.status === "PENDING" ? "accent" : ""}`} title={o.reject_reason || ""}>
                        {o.status === "PENDING" ? "Open" : o.status.charAt(0) + o.status.slice(1).toLowerCase()}
                      </span>
                    </td>
                    <td className={`right num ${tone(o.realized_pnl)}`}>{o.side === "SELL" && o.status === "FILLED" ? money(o.realized_pnl) : ""}</td>
                    <td className="right nowrap">
                      {o.status === "PENDING" && (
                        <>
                          <button className="ghost icon" onClick={(e) => { e.stopPropagation(); setEditing(o); }} aria-label="Change order">
                            <Pencil size={14} />
                          </button>
                          <button className="sm danger" onClick={(e) => { e.stopPropagation(); cancel(o.id); }}>
                            Cancel
                          </button>
                        </>
                      )}
                      {o.review && <span className="pill info">Review</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No orders here" text="Orders you place on the trading screen will be listed here." />
        )}
      </Panel>
      {editing && <EditOrder order={editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {open && (
        <Drawer title={`Trade review: ${open.symbol}`} onClose={() => setOpen(null)}>
          <div className="stack">
            <div className={`stat`}>
              <span className="label">Result after brokerage</span>
              <span className={`value ${tone(open.realized_pnl)}`}>{money(open.realized_pnl)}</span>
            </div>
            <p className="pre">{open.review}</p>
          </div>
        </Drawer>
      )}
    </div>
  );
}
