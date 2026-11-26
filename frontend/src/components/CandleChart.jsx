// The candlestick chart used everywhere (trading screen, classroom, replay).
//
// Features: timeframes, live candle updates, volume, indicators (SMA, EMA,
// Bollinger, VWAP, RSI, MACD), drawing tools (horizontal line, trend line,
// measure), order lines that can be dragged, class levels and trade markers.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
} from "lightweight-charts";
import { Activity, Eraser, Minus, MousePointer2, Ruler, Spline, TrendingUp } from "lucide-react";
import { api, storage } from "../api";
import { useLive } from "../live";
import { themeColors, useTheme } from "../theme";
import { num, percent, tone } from "../format";
import * as ind from "../lib/indicators";

const IST = 19800; // the chart shows Indian time: we shift UTC times by +5:30
const SIZE = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "1d": 86400 };
export const INTERVALS = [
  ["1m", "1m"],
  ["5m", "5m"],
  ["15m", "15m"],
  ["1h", "1H"],
  ["1d", "1D"],
];

const toChartTime = (t) => t + IST;
const bucket = (seconds, interval) => Math.floor(seconds / SIZE[interval]) * SIZE[interval];

function loadDrawings(symbol) {
  try {
    return JSON.parse(storage.get(`drawings:${symbol}`)) || { hlines: [], trends: [] };
  } catch {
    return { hlines: [], trends: [] };
  }
}

export default function CandleChart({
  symbol,
  initialInterval = "5m",
  data = null, // give candles directly (class replay) instead of loading them
  live = true,
  orderLines = [], // [{id, price, title, color, draggable}]
  onOrderLineDrag, // (id, newPrice) => void
  levels = [], // class levels [{id, price, label, color}]
  markers = [], // [{time (unix s), side, price, text}]
  onPickPrice, // when given, a "pick price" click mode is offered (trader levels)
  pickLabel = "Mark a level",
  showTools = true,
  minHeight = 420,
}) {
  const box = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef({});
  const priceLinesRef = useRef({});
  const candlesRef = useRef([]);
  const { prices, info } = useLive();
  const { theme } = useTheme();

  const [interval, setInterval_] = useState(initialInterval);
  const [candles, setCandles] = useState([]);
  const [source, setSource] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [overlays, setOverlays] = useState(() => {
    try {
      return JSON.parse(storage.get("chart:overlays")) || ["sma20", "vwap"];
    } catch {
      return ["sma20", "vwap"];
    }
  });
  const [oscillators, setOscillators] = useState(() => {
    try {
      return JSON.parse(storage.get("chart:osc")) || ["rsi"];
    } catch {
      return ["rsi"];
    }
  });
  const [menu, setMenu] = useState(false);
  const [tool, setTool] = useState("cursor"); // cursor, hline, trend, measure, pick
  const [drawings, setDrawings] = useState(() => loadDrawings(symbol));
  const [pending, setPending] = useState(null); // first click of a trend line / measure
  const [measure, setMeasure] = useState(null);
  const [legend, setLegend] = useState(null);

  useEffect(() => {
    storage.set("chart:overlays", JSON.stringify(overlays));
  }, [overlays]);
  useEffect(() => {
    storage.set("chart:osc", JSON.stringify(oscillators));
  }, [oscillators]);
  useEffect(() => {
    setDrawings(loadDrawings(symbol));
    setPending(null);
    setMeasure(null);
  }, [symbol]);
  useEffect(() => {
    storage.set(`drawings:${symbol}`, JSON.stringify(drawings));
  }, [drawings, symbol]);

  // ---------- load candles ----------
  useEffect(() => {
    if (data) {
      setCandles(data.map((c) => ({ ...c, time: toChartTime(c.time) })));
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    api(`/market/candles/${symbol}?interval=${interval}`)
      .then((res) => {
        if (!active) return;
        setCandles(res.candles.map((c) => ({ ...c, time: toChartTime(c.time) })));
        setSource(res.source);
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [symbol, interval, data]);

  // ---------- build the chart ----------
  useEffect(() => {
    if (!box.current || !candles.length) return;
    const colors = themeColors();
    const chart = createChart(box.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: colors.bg },
        textColor: colors.text,
        fontFamily: "Manrope Variable, Manrope, system-ui, sans-serif",
        fontSize: 11,
        panes: { separatorColor: colors.line, separatorHoverColor: colors.accent },
      },
      grid: { vertLines: { color: colors.grid }, horzLines: { color: colors.grid } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: colors.line },
      timeScale: { borderColor: colors.line, timeVisible: interval !== "1d", secondsVisible: false, rightOffset: 6 },
      localization: { priceFormatter: (p) => num(p) },
    });
    chartRef.current = chart;
    const s = {};

    s.candle = chart.addSeries(CandlestickSeries, {
      upColor: colors.up,
      downColor: colors.down,
      borderUpColor: colors.up,
      borderDownColor: colors.down,
      wickUpColor: colors.up,
      wickDownColor: colors.down,
      priceLineColor: colors.accent,
    });
    s.volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "vol",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

    const line = (color, extra = {}, pane = 0) =>
      chart.addSeries(LineSeries, { color, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...extra }, pane);
    for (const o of ind.OVERLAYS) {
      if (!overlays.includes(o.id)) continue;
      if (o.id === "bb") {
        s.bbU = line(o.color, { lineStyle: LineStyle.Dotted });
        s.bbM = line(o.color, { lineWidth: 1 });
        s.bbL = line(o.color, { lineStyle: LineStyle.Dotted });
      } else s[o.id] = line(o.color);
    }
    let pane = 1;
    if (oscillators.includes("rsi")) {
      s.rsi = line(colors.accent, { lastValueVisible: true, priceFormat: { type: "price", precision: 1, minMove: 0.1 } }, pane);
      s.rsi.createPriceLine({ price: 70, color: colors.down, lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false });
      s.rsi.createPriceLine({ price: 30, color: colors.up, lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false });
      pane++;
    }
    if (oscillators.includes("macd")) {
      s.macdH = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane);
      s.macdL = line(colors.info, {}, pane);
      s.macdS = line(colors.accent, {}, pane);
      pane++;
    }
    const panes = chart.panes();
    panes.forEach((p, i) => i > 0 && p.setHeight(96));

    s.markers = createSeriesMarkers(s.candle, []);
    seriesRef.current = s;
    priceLinesRef.current = {};
    setAll(candles);
    chart.timeScale().scrollToRealTime();

    // legend: OHLC of the candle under the mouse (or the newest one)
    chart.subscribeCrosshairMove((param) => {
      const bar = param.time ? param.seriesData.get(s.candle) : null;
      setLegend(bar ? { ...bar } : null);
    });

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles.length === 0, symbol, interval, theme, overlays.join(), oscillators.join(), data]);

  // put all data into the series
  const setAll = useCallback((list) => {
    const s = seriesRef.current;
    if (!s.candle || !list.length) return;
    const colors = themeColors();
    s.candle.setData(list.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
    s.volume.setData(
      list.map((c) => ({ time: c.time, value: c.volume || 0, color: c.close >= c.open ? colors.up + "55" : colors.down + "55" }))
    );
    if (s.sma20) s.sma20.setData(ind.sma(list, 20));
    if (s.sma50) s.sma50.setData(ind.sma(list, 50));
    if (s.ema9) s.ema9.setData(ind.ema(list, 9));
    if (s.vwap) s.vwap.setData(ind.vwap(list));
    if (s.bbU) {
      const bb = ind.bollinger(list);
      s.bbU.setData(bb.upper);
      s.bbM.setData(bb.middle);
      s.bbL.setData(bb.lower);
    }
    if (s.rsi) s.rsi.setData(ind.rsi(list));
    if (s.macdH) {
      const m = ind.macd(list);
      s.macdH.setData(m.histogram.map((p) => ({ ...p, color: p.value >= 0 ? colors.up + "aa" : colors.down + "aa" })));
      s.macdL.setData(m.line);
      s.macdS.setData(m.signal);
    }
  }, []);

  // new candles loaded (other stock or timeframe): draw them
  useEffect(() => {
    if (!candles.length) return;
    candlesRef.current = candles;
    setAll(candles);
    chartRef.current?.timeScale().scrollToRealTime();
  }, [candles, setAll]);

  // ---------- live price updates the newest candle ----------
  const livePrice = prices[symbol]?.price;
  useEffect(() => {
    if (!live || data || !livePrice || !candlesRef.current.length) return;
    const list = candlesRef.current;
    const last = list[list.length - 1];
    const nowBucket = bucket(Math.floor(Date.now() / 1000) + IST, interval);
    let next;
    if (info.source === "demo" && nowBucket > last.time) {
      next = [...list, { time: nowBucket, open: last.close, high: Math.max(last.close, livePrice), low: Math.min(last.close, livePrice), close: livePrice, volume: 0 }];
    } else {
      const updated = { ...last, close: livePrice, high: Math.max(last.high, livePrice), low: Math.min(last.low, livePrice) };
      next = [...list.slice(0, -1), updated];
    }
    candlesRef.current = next;
    const s = seriesRef.current;
    if (!s.candle) return;
    const c = next[next.length - 1];
    s.candle.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close });
    setAll(next);
  }, [livePrice, live, data, interval, info.source, setAll]);

  // ---------- price lines: drawings, orders, class levels ----------
  useEffect(() => {
    const s = seriesRef.current;
    const chart = chartRef.current;
    if (!s.candle || !chart) return;
    const colors = themeColors();
    const made = [];
    const lines = {};

    for (const h of drawings.hlines) {
      made.push(s.candle.createPriceLine({ price: h.price, color: colors.accent, lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: "" }));
    }
    for (const l of levels) {
      made.push(s.candle.createPriceLine({ price: l.price, color: l.color || colors.accent, lineWidth: 2, lineStyle: LineStyle.LargeDashed, axisLabelVisible: true, title: l.label || "Level" }));
    }
    for (const o of orderLines) {
      if (!o.price) continue;
      const pl = s.candle.createPriceLine({ price: o.price, color: o.color || colors.info, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: o.title });
      made.push(pl);
      lines[o.id] = { line: pl, ...o };
    }
    priceLinesRef.current = lines;

    const trendSeries = [];
    for (const t of drawings.trends) {
      if (t.a.time === t.b.time) continue;
      const pts = [t.a, t.b].sort((x, y) => x.time - y.time).map((p) => ({ time: p.time, value: p.price }));
      const ts = chart.addSeries(LineSeries, { color: colors.accent, lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      ts.setData(pts);
      trendSeries.push(ts);
    }
    return () => {
      made.forEach((pl) => {
        try {
          s.candle.removePriceLine(pl);
        } catch {
          /* chart already gone */
        }
      });
      trendSeries.forEach((ts) => {
        try {
          chart.removeSeries(ts);
        } catch {
          /* chart already gone */
        }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawings, levels, JSON.stringify(orderLines), candles.length === 0, symbol, interval, theme, overlays.join(), oscillators.join()]);

  // ---------- trade markers ----------
  useEffect(() => {
    const s = seriesRef.current;
    if (!s.markers) return;
    const colors = themeColors();
    const list = candlesRef.current;
    if (!list.length) return;
    const first = list[0].time;
    const items = markers
      .map((m) => ({ ...m, t: bucket(m.time + IST, interval) }))
      .filter((m) => m.t >= first)
      .sort((a, b) => a.t - b.t)
      .map((m) => ({
        time: m.t,
        position: m.side === "BUY" ? "belowBar" : "aboveBar",
        color: m.side === "BUY" ? colors.up : colors.down,
        shape: m.side === "BUY" ? "arrowUp" : "arrowDown",
        text: m.text || (m.side === "BUY" ? "B" : "S"),
      }));
    s.markers.setMarkers(items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(markers), candles.length === 0, symbol, interval, theme, overlays.join(), oscillators.join()]);

  // ---------- clicks for the drawing tools ----------
  useEffect(() => {
    const chart = chartRef.current;
    const s = seriesRef.current;
    if (!chart || !s.candle) return;
    function onClick(param) {
      if (!param.point || tool === "cursor") return;
      const price = s.candle.coordinateToPrice(param.point.y);
      if (price === null) return;
      const rounded = Math.round(price * 20) / 20;
      const time = param.time ?? candlesRef.current[candlesRef.current.length - 1]?.time;
      if (tool === "pick" && onPickPrice) {
        onPickPrice(rounded);
        setTool("cursor");
      } else if (tool === "hline") {
        setDrawings((d) => ({ ...d, hlines: [...d.hlines, { id: Date.now(), price: rounded }] }));
        setTool("cursor");
      } else if (tool === "trend") {
        if (!pending) setPending({ time, price: rounded });
        else {
          setDrawings((d) => ({ ...d, trends: [...d.trends, { id: Date.now(), a: pending, b: { time, price: rounded } }] }));
          setPending(null);
          setTool("cursor");
        }
      } else if (tool === "measure") {
        if (!pending || measure) {
          setPending({ time, price: rounded, x: param.point.x, y: param.point.y });
          setMeasure(null);
        } else {
          const bars = Math.round(Math.abs(time - pending.time) / SIZE[interval]);
          setMeasure({ from: pending, to: { time, price: rounded }, x: param.point.x, y: param.point.y, bars });
          setPending(null);
        }
      }
    }
    chart.subscribeClick(onClick);
    return () => chart.unsubscribeClick(onClick);
  }, [tool, pending, measure, interval, onPickPrice, candles.length, theme, overlays, oscillators, symbol]);

  // ---------- drag order lines to change the price ----------
  useEffect(() => {
    const el = box.current;
    const chart = chartRef.current;
    const s = seriesRef.current;
    if (!el || !chart || !s.candle || !onOrderLineDrag) return;
    let dragging = null;
    const near = (y) => {
      for (const [id, info] of Object.entries(priceLinesRef.current)) {
        if (!info.draggable) continue;
        const ly = s.candle.priceToCoordinate(info.line.options().price);
        if (ly !== null && Math.abs(ly - y) < 6) return id;
      }
      return null;
    };
    const localY = (e) => e.clientY - el.getBoundingClientRect().top;
    const down = (e) => {
      const id = near(localY(e));
      if (!id) return;
      dragging = id;
      chart.applyOptions({ handleScroll: false, handleScale: false });
      e.preventDefault();
    };
    const move = (e) => {
      const y = localY(e);
      if (!dragging) {
        el.style.cursor = near(y) ? "ns-resize" : "";
        return;
      }
      const price = s.candle.coordinateToPrice(y);
      if (price !== null) priceLinesRef.current[dragging].line.applyOptions({ price: Math.round(price * 20) / 20 });
    };
    const up = () => {
      if (!dragging) return;
      const price = priceLinesRef.current[dragging].line.options().price;
      onOrderLineDrag(dragging, price);
      dragging = null;
      chart.applyOptions({ handleScroll: true, handleScale: true });
    };
    el.addEventListener("mousedown", down, true);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => {
      el.removeEventListener("mousedown", down, true);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, [onOrderLineDrag, JSON.stringify(orderLines), candles.length, theme, overlays, oscillators, symbol, interval]);

  // Esc leaves a drawing tool
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        setTool("cursor");
        setPending(null);
        setMeasure(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const last = candles[candles.length - 1];
  const shown = legend || last;
  const prevClose = useMemo(() => {
    if (!shown) return null;
    const i = candles.findIndex((c) => c.time === shown.time);
    return i > 0 ? candles[i - 1].close : shown.open;
  }, [shown, candles]);
  const drawCount = drawings.hlines.length + drawings.trends.length;

  const hint = {
    hline: "Click the chart to place a horizontal line",
    trend: pending ? "Click the second point" : "Click the first point of the trend line",
    measure: pending ? "Click the end point" : "Click the start point to measure",
    pick: pickLabel,
  }[tool];

  return (
    <div className="chart-panel">
      {showTools && (
        <div className="chart-toolbar">
          {!data && (
            <div className="tabs small">
              {INTERVALS.map(([key, label]) => (
                <button key={key} className={interval === key ? "on" : ""} onClick={() => setInterval_(key)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <span className="sep" />
          <div style={{ position: "relative" }}>
            <button className={`tool ${menu ? "on" : ""}`} onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
              <Activity size={15} /> <span className="lbl">Indicators</span>
              {overlays.length + oscillators.length > 0 && <span className="pill accent" style={{ padding: "0 6px" }}>{overlays.length + oscillators.length}</span>}
            </button>
            {menu && (
              <div className="menu" style={{ top: 34, left: 0 }} onMouseLeave={() => setMenu(false)}>
                {ind.OVERLAYS.map((o) => (
                  <label key={o.id}>
                    <input
                      type="checkbox"
                      checked={overlays.includes(o.id)}
                      onChange={() => setOverlays((list) => (list.includes(o.id) ? list.filter((x) => x !== o.id) : [...list, o.id]))}
                    />
                    <span className="swatch" style={{ background: o.color }} />
                    {o.label}
                  </label>
                ))}
                <div style={{ borderTop: "1px solid var(--line)", margin: "4px 0" }} />
                {ind.OSCILLATORS.map((o) => (
                  <label key={o.id}>
                    <input
                      type="checkbox"
                      checked={oscillators.includes(o.id)}
                      onChange={() => setOscillators((list) => (list.includes(o.id) ? list.filter((x) => x !== o.id) : [...list, o.id]))}
                    />
                    {o.label} <span className="faint small">(own panel)</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <span className="sep" />
          <button className={`tool ${tool === "cursor" ? "on" : ""}`} onClick={() => { setTool("cursor"); setPending(null); }} title="Move and zoom (Esc)">
            <MousePointer2 size={15} />
          </button>
          <button className={`tool ${tool === "hline" ? "on" : ""}`} onClick={() => setTool("hline")} title="Horizontal line (support or resistance)">
            <Minus size={15} /> <span className="lbl">Line</span>
          </button>
          <button className={`tool ${tool === "trend" ? "on" : ""}`} onClick={() => { setTool("trend"); setPending(null); }} title="Trend line">
            <TrendingUp size={15} /> <span className="lbl">Trend</span>
          </button>
          <button className={`tool ${tool === "measure" ? "on" : ""}`} onClick={() => { setTool("measure"); setPending(null); setMeasure(null); }} title="Measure the move between two points">
            <Ruler size={15} /> <span className="lbl">Measure</span>
          </button>
          {onPickPrice && (
            <button className={`tool ${tool === "pick" ? "on" : ""}`} onClick={() => setTool("pick")} title={pickLabel}>
              <Spline size={15} /> <span className="lbl">{pickLabel}</span>
            </button>
          )}
          {drawCount > 0 && (
            <button className="tool" onClick={() => setDrawings({ hlines: [], trends: [] })} title="Remove your drawings on this stock">
              <Eraser size={15} /> <span className="lbl">Clear</span> {drawCount}
            </button>
          )}
          <span className="grow" />
          {source === "demo" && !data && <span className="pill accent">Simulated candles</span>}
        </div>
      )}
      <div className="chart-box" style={{ minHeight }}>
        {shown && (
          <div className="chart-legend">
            <span>
              O <b>{num(shown.open)}</b>
            </span>
            <span>
              H <b>{num(shown.high)}</b>
            </span>
            <span>
              L <b>{num(shown.low)}</b>
            </span>
            <span>
              C <b>{num(shown.close)}</b>
            </span>
            {prevClose ? <span className={tone(shown.close - prevClose)}>{percent(((shown.close - prevClose) / prevClose) * 100)}</span> : null}
          </div>
        )}
        {hint && tool !== "cursor" && <div className="chart-hint">{hint}. Esc to cancel.</div>}
        {measure && (
          <div className="measure-card" style={{ left: Math.min(measure.x + 12, (box.current?.clientWidth || 400) - 170), top: Math.max(measure.y - 40, 30) }}>
            <b className={tone(measure.to.price - measure.from.price)}>
              {percent(((measure.to.price - measure.from.price) / measure.from.price) * 100)}
            </b>{" "}
            ({measure.to.price - measure.from.price >= 0 ? "+" : ""}
            {num(measure.to.price - measure.from.price)}) over {measure.bars} bars
          </div>
        )}
        {loading && !candles.length && (
          <div className="center-page" style={{ minHeight }}>
            <div className="spinner" />
          </div>
        )}
        {error && !candles.length && (
          <div className="center-page" style={{ minHeight }}>
            <div className="notice error">Could not load the chart: {error}</div>
          </div>
        )}
        <div ref={box} style={{ position: "absolute", inset: 0 }} />
      </div>
    </div>
  );
}
