// Technical indicators calculated in the browser from chart candles.
// Every function takes candles [{time, open, high, low, close, volume}] (oldest first)
// and returns points [{time, value}] ready for a line on the chart.

export function sma(candles, period) {
  const out = [];
  let sum = 0;
  candles.forEach((c, i) => {
    sum += c.close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) out.push({ time: c.time, value: sum / period });
  });
  return out;
}

export function ema(candles, period, key = "close") {
  const out = [];
  const k = 2 / (period + 1);
  let prev;
  candles.forEach((c, i) => {
    const v = typeof c === "number" ? c : c[key];
    if (i < period - 1) return;
    if (prev === undefined) {
      // start with the simple average of the first "period" values
      const first = candles.slice(0, period).map((x) => (typeof x === "number" ? x : x[key]));
      prev = first.reduce((a, b) => a + b, 0) / period;
    } else {
      prev = v * k + prev * (1 - k);
    }
    out.push({ time: c.time, value: prev });
  });
  return out;
}

export function bollinger(candles, period = 20, mult = 2) {
  const upper = [];
  const middle = [];
  const lower = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1).map((c) => c.close);
    const mean = slice.reduce((a, b) => a + b, 0) / period;
    const sd = Math.sqrt(slice.reduce((a, b) => a + (b - mean) ** 2, 0) / period);
    const time = candles[i].time;
    middle.push({ time, value: mean });
    upper.push({ time, value: mean + mult * sd });
    lower.push({ time, value: mean - mult * sd });
  }
  return { upper, middle, lower };
}

// Volume-weighted average price, restarting every Indian trading day
export function vwap(candles) {
  const out = [];
  let day = null;
  let pv = 0;
  let vol = 0;
  for (const c of candles) {
    const d = new Date((c.time + 19800) * 1000).toISOString().slice(0, 10);
    if (d !== day) {
      day = d;
      pv = 0;
      vol = 0;
    }
    const typical = (c.high + c.low + c.close) / 3;
    const v = c.volume || 1;
    pv += typical * v;
    vol += v;
    out.push({ time: c.time, value: pv / vol });
  }
  return out;
}

export function rsi(candles, period = 14) {
  const out = [];
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    const g = Math.max(change, 0);
    const l = Math.max(-change, 0);
    if (i <= period) {
      gain += g;
      loss += l;
      if (i === period) {
        gain /= period;
        loss /= period;
        out.push({ time: candles[i].time, value: loss === 0 ? 100 : 100 - 100 / (1 + gain / loss) });
      }
    } else {
      // Wilder's smoothing
      gain = (gain * (period - 1) + g) / period;
      loss = (loss * (period - 1) + l) / period;
      out.push({ time: candles[i].time, value: loss === 0 ? 100 : 100 - 100 / (1 + gain / loss) });
    }
  }
  return out;
}

export function macd(candles, fast = 12, slow = 26, signal = 9) {
  const fastLine = ema(candles, fast);
  const slowLine = ema(candles, slow);
  const slowByTime = new Map(slowLine.map((p) => [p.time, p.value]));
  const line = fastLine.filter((p) => slowByTime.has(p.time)).map((p) => ({ time: p.time, value: p.value - slowByTime.get(p.time) }));
  const signalLine = ema(line.map((p) => ({ time: p.time, close: p.value })), signal);
  const signalByTime = new Map(signalLine.map((p) => [p.time, p.value]));
  const histogram = line
    .filter((p) => signalByTime.has(p.time))
    .map((p) => ({ time: p.time, value: p.value - signalByTime.get(p.time) }));
  return { line, signal: signalLine, histogram };
}

// The indicators a student can switch on, with their colours on the chart
export const OVERLAYS = [
  { id: "sma20", label: "SMA 20", color: "#5B8CFF" },
  { id: "sma50", label: "SMA 50", color: "#B07CFF" },
  { id: "ema9", label: "EMA 9", color: "#2EC5CE" },
  { id: "bb", label: "Bollinger", color: "#8A9BBC" },
  { id: "vwap", label: "VWAP", color: "#F2A93B" },
];

export const OSCILLATORS = [
  { id: "rsi", label: "RSI 14" },
  { id: "macd", label: "MACD" },
];
