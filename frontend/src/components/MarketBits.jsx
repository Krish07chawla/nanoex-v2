// Watchlist, market depth and the quote header for the trading screen.

import { useEffect, useRef, useState } from "react";
import { Search, Star } from "lucide-react";
import { api } from "../api";
import { useLive } from "../live";
import { compactMoney, num, percent, tone } from "../format";
import { Panel, Tabs } from "./ui";

function changeOf(q) {
  return q?.prev_close ? ((q.price - q.prev_close) / q.prev_close) * 100 : 0;
}

function WatchRow({ stock, active, starred, onPick, onStar }) {
  const { prices } = useLive();
  const q = prices[stock.symbol] || {};
  const prev = useRef(q.price);
  const [flash, setFlash] = useState("");
  useEffect(() => {
    if (prev.current && q.price && q.price !== prev.current) {
      setFlash(q.price > prev.current ? "flash-up" : "flash-down");
      const t = setTimeout(() => setFlash(""), 800);
      prev.current = q.price;
      return () => clearTimeout(t);
    }
    prev.current = q.price;
  }, [q.price]);
  const change = changeOf(q);
  return (
    <div className={`watch-row ${active ? "on" : ""} ${flash}`} onClick={() => onPick(stock.symbol)} role="button" tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onPick(stock.symbol)}>
      <span className="row" style={{ gap: 6 }}>
        {onStar && (
          <button
            className="ghost icon"
            style={{ padding: 0 }}
            onClick={(e) => {
              e.stopPropagation();
              onStar(stock.symbol);
            }}
            aria-label={starred ? "Remove from watchlist" : "Add to watchlist"}
          >
            <Star size={13} fill={starred ? "var(--accent)" : "none"} color={starred ? "var(--accent)" : "var(--faint)"} />
          </button>
        )}
        <span className="s">{stock.symbol}</span>
      </span>
      <span className="p num">{q.price ? num(q.price) : "–"}</span>
      <span className="n">{stock.name}</span>
      <span className={`c num ${tone(change)}`}>{percent(change)}</span>
    </div>
  );
}

export function Watchlist({ symbol, onPick, canStar }) {
  const { stocks } = useLive();
  const [query, setQuery] = useState("");
  const [view, setView] = useState(canStar ? "watch" : "all");
  const [starred, setStarred] = useState([]);
  const [sector, setSector] = useState("");

  useEffect(() => {
    if (!canStar) return;
    api("/watchlist")
      .then((list) => {
        setStarred(list);
        if (!list.length) setView("all"); // nothing starred yet: show every stock
      })
      .catch(() => {});
  }, [canStar]);

  async function toggleStar(sym) {
    const on = starred.includes(sym);
    setStarred((list) => (on ? list.filter((s) => s !== sym) : [...list, sym]));
    try {
      if (on) await api(`/watchlist/${sym}`, { method: "DELETE" });
      else await api("/watchlist", { method: "POST", body: { symbol: sym } });
    } catch {
      /* keep the optimistic change; it is only a list */
    }
  }

  const sectors = [...new Set(stocks.map((s) => s.sector))].sort();
  let list = stocks;
  if (view === "watch") list = list.filter((s) => starred.includes(s.symbol));
  if (sector) list = list.filter((s) => s.sector === sector);
  if (query) {
    const q = query.toLowerCase();
    list = list.filter((s) => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q));
  }

  return (
    <div className="panel watch stack" style={{ padding: 12 }}>
      <div className="input-suffix">
        <input placeholder="Search stocks  ( / )" value={query} onChange={(e) => setQuery(e.target.value)} id="stock-search" aria-label="Search stocks" />
        <span>
          <Search size={14} />
        </span>
      </div>
      <div className="row between">
        {canStar ? (
          <Tabs small value={view} onChange={setView} options={[["watch", `Watchlist ${starred.length}`], ["all", "All"]]} />
        ) : (
          <span className="small strong">NIFTY stocks</span>
        )}
        <select value={sector} onChange={(e) => setSector(e.target.value)} style={{ width: "auto", padding: "4px 8px", fontSize: 12 }} aria-label="Sector">
          <option value="">All sectors</option>
          {sectors.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="watch-list">
        {list.map((s) => (
          <WatchRow key={s.symbol} stock={s} active={s.symbol === symbol} starred={starred.includes(s.symbol)} onPick={onPick} onStar={canStar ? toggleStar : null} />
        ))}
        {!list.length && (
          <div className="empty small" style={{ padding: 20 }}>
            {view === "watch" && !query ? (
              <>
                Star stocks to build your watchlist.{" "}
                <button className="sm" style={{ marginTop: 8 }} onClick={() => setView("all")}>
                  Show all stocks
                </button>
              </>
            ) : (
              "No stock matches your search."
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function Depth({ symbol }) {
  const [book, setBook] = useState(null);
  useEffect(() => {
    let active = true;
    const load = () => api(`/market/depth/${symbol}`).then((d) => active && setBook(d)).catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [symbol]);
  if (!book) return null;
  const max = Math.max(...book.bids.map((b) => b.quantity), ...book.asks.map((a) => a.quantity));
  const buyShare = (book.total_bid / (book.total_bid + book.total_ask)) * 100;
  return (
    <Panel title="Market depth" subtitle="Simulated top 5 levels for practice">
      <div className="depth">
        <div>
          <div className="row between small muted" style={{ padding: "0 6px 4px" }}>
            <span>Bid</span>
            <span>Qty</span>
          </div>
          {book.bids.map((b) => (
            <div key={b.price} className="depth-row bid">
              <i style={{ width: `${(b.quantity / max) * 100}%` }} />
              <span className="up">{num(b.price)}</span>
              <span>{b.quantity.toLocaleString("en-IN")}</span>
            </div>
          ))}
        </div>
        <div>
          <div className="row between small muted" style={{ padding: "0 6px 4px" }}>
            <span>Ask</span>
            <span>Qty</span>
          </div>
          {book.asks.map((a) => (
            <div key={a.price} className="depth-row ask">
              <i style={{ width: `${(a.quantity / max) * 100}%` }} />
              <span className="down">{num(a.price)}</span>
              <span>{a.quantity.toLocaleString("en-IN")}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="rr-bar" style={{ marginTop: 12 }}>
        <span className="reward" style={{ width: `${buyShare}%` }} />
        <span className="risk" style={{ flex: 1 }} />
      </div>
      <div className="row between small muted">
        <span>Buyers {buyShare.toFixed(0)}%</span>
        <span>Sellers {(100 - buyShare).toFixed(0)}%</span>
      </div>
    </Panel>
  );
}

export function QuoteHeader({ symbol, stock }) {
  const { prices } = useLive();
  const [stats, setStats] = useState(null);
  useEffect(() => {
    let active = true;
    setStats(null);
    const load = () => api(`/market/stats/${symbol}`).then((d) => active && setStats(d)).catch(() => {});
    load();
    const t = setInterval(load, 30000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [symbol]);
  const q = prices[symbol] || {};
  const change = q.prev_close ? q.price - q.prev_close : 0;
  const pct = q.prev_close ? (change / q.prev_close) * 100 : 0;
  const dayPos = q.high > q.low ? ((q.price - q.low) / (q.high - q.low)) * 100 : 50;
  const yearPos = stats && stats.year_high > stats.year_low ? ((q.price - stats.year_low) / (stats.year_high - stats.year_low)) * 100 : 50;
  const s = stats?.signals;
  const rsiText = s?.rsi == null ? "" : s.rsi > 70 ? `RSI ${s.rsi}: overbought` : s.rsi < 30 ? `RSI ${s.rsi}: oversold` : `RSI ${s.rsi}: neutral`;

  return (
    <div className="panel">
      <div className="quote-head">
        <div>
          <div className="row" style={{ gap: 8 }}>
            <h1 style={{ fontSize: 22 }}>{symbol}</h1>
            <span className="pill">{stock?.sector || stats?.sector}</span>
            <span className="pill">NSE</span>
          </div>
          <div className="muted small">{stock?.name}</div>
        </div>
        <div className="row" style={{ alignItems: "baseline", gap: 10 }}>
          <span className="big num">{q.price ? num(q.price) : "–"}</span>
          <span className={`num strong ${tone(change)}`}>
            {change >= 0 ? "+" : ""}
            {num(change)} ({percent(pct)})
          </span>
        </div>
        <div className="grow" />
        {s && (
          <div className="row wrap" style={{ gap: 6 }}>
            <span className={`pill ${s.trend === "UP" ? "up" : s.trend === "DOWN" ? "down" : ""}`}>
              Trend {s.trend === "UNKNOWN" ? "unclear" : s.trend.toLowerCase()}
            </span>
            {rsiText && <span className={`pill ${s.rsi > 70 ? "down" : s.rsi < 30 ? "up" : ""}`}>{rsiText}</span>}
          </div>
        )}
      </div>
      <div className="quote-stats">
        <div>
          <span>Open</span>
          <b>{num(q.open ?? stats?.open)}</b>
        </div>
        <div>
          <span>Prev close</span>
          <b>{num(q.prev_close)}</b>
        </div>
        <div>
          <span>Volume</span>
          <b>{q.volume ? q.volume.toLocaleString("en-IN") : "–"}</b>
        </div>
        <div>
          <span>Day range</span>
          <b>
            {num(q.low)} – {num(q.high)}
          </b>
          <div className="range-bar">
            <i style={{ left: `calc(${Math.min(100, Math.max(0, dayPos))}% - 1px)` }} />
          </div>
        </div>
        <div>
          <span>52-week range</span>
          <b>{stats ? `${num(stats.year_low, 0)} – ${num(stats.year_high, 0)}` : "–"}</b>
          <div className="range-bar">
            <i style={{ left: `calc(${Math.min(100, Math.max(0, yearPos))}% - 1px)` }} />
          </div>
        </div>
        <div>
          <span>Traded value</span>
          <b>{q.volume && q.price ? compactMoney(q.volume * q.price) : "–"}</b>
        </div>
      </div>
    </div>
  );
}
