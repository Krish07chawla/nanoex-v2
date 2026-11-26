// Public home page. The hero is a moving candlestick chart with a trader's
// note pinned to a price level: the classroom idea in one picture.

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CandlestickSeries, ColorType, LineStyle, createChart } from "lightweight-charts";
import { CandlestickChart, GraduationCap, LineChart, ShieldCheck, Moon, Sun } from "lucide-react";
import { HOME, useAuth } from "../auth";
import { themeColors, useTheme } from "../theme";
import { Avatar } from "../components/ui";

// A made-up but realistic intraday chart (clearly labelled as a preview)
function previewCandles() {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out = [];
  let price = 3180;
  const start = Math.floor(Date.now() / 1000 / 300) * 300 - 90 * 300;
  for (let i = 0; i < 90; i++) {
    const drift = i < 35 ? -0.0011 : i < 52 ? 0.0002 : 0.0013;
    const open = price;
    const close = open * (1 + drift + (rand() - 0.5) * 0.006);
    const high = Math.max(open, close) * (1 + rand() * 0.0022);
    const low = Math.min(open, close) * (1 - rand() * 0.0022);
    out.push({ time: start + i * 300 + 19800, open, high, low, close });
    price = close;
  }
  return out;
}

function HeroChart() {
  const box = useRef(null);
  const { theme } = useTheme();
  const [noteTop, setNoteTop] = useState(null);
  useEffect(() => {
    const colors = themeColors();
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: colors.bg }, textColor: colors.text, fontFamily: "Manrope Variable, Manrope, sans-serif" },
      grid: { vertLines: { visible: false }, horzLines: { color: colors.grid } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true },
      handleScroll: false,
      handleScale: false,
      crosshair: { vertLine: { visible: false }, horzLine: { visible: false } },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: colors.up, downColor: colors.down, borderVisible: false, wickUpColor: colors.up, wickDownColor: colors.down, priceLineVisible: false,
    });
    const data = previewCandles();
    const support = Math.min(...data.slice(30, 50).map((c) => c.low));
    series.setData(data.slice(0, 40));
    series.createPriceLine({ price: support, color: colors.accent, lineWidth: 2, lineStyle: LineStyle.LargeDashed, title: "Support" });
    chart.timeScale().fitContent();

    // the candles arrive one by one, like a live session
    let shown = 40;
    const place = () => setNoteTop(series.priceToCoordinate(support));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setInterval(() => {
      if (shown >= data.length) return clearInterval(timer);
      series.update(data[shown++]);
      chart.timeScale().fitContent();
      place();
    }, reduce ? 0 : 140);
    setTimeout(place, 50);
    window.addEventListener("resize", place);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", place);
      chart.remove();
    };
  }, [theme]);

  return (
    <div className="hero-chart" aria-label="Preview of a class: a trader marks a support level on a TCS chart">
      <div className="chart-legend" style={{ top: 12, left: 14 }}>
        <b style={{ fontSize: 14 }}>TCS</b> <span>5 min</span> <span className="pill">Preview</span>
      </div>
      {noteTop !== null && (
        <div className="pinned-note" style={{ top: noteTop }}>
          <div className="who">
            <Avatar name="Ritu Sharma" /> Ritu, your trader
          </div>
          Buyers keep defending this level. If it holds again, a long with a stop just below is a clean, small-risk trade.
        </div>
      )}
      <div ref={box} style={{ position: "absolute", inset: 0 }} />
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const { theme, toggle } = useTheme();
  return (
    <div className="landing">
      <nav className="landing-nav">
        <Link to="/" className="brand" style={{ padding: 0 }}>
          <span className="brand-mark">
            <CandlestickChart size={16} strokeWidth={2.5} />
          </span>
          NanoEX
        </Link>
        <span className="grow" />
        <button className="ghost icon" onClick={toggle} aria-label="Switch light or dark">
          {theme === "night" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        {user ? (
          <Link className="button primary" to={HOME[user.role]}>
            Open NanoEX
          </Link>
        ) : (
          <Link className="button primary" to="/login">
            Log in
          </Link>
        )}
      </nav>

      <section className="hero">
        <div>
          <h1>Learn the market while it moves.</h1>
          <p className="lede">
            NanoEX puts students on the same NSE chart as an experienced trader. Watch the reasoning live, then place your own trades with
            virtual money and get honest feedback on every one.
          </p>
          <div className="row wrap">
            <Link className="button primary" to={user ? HOME[user.role] : "/login"} style={{ padding: "11px 20px" }}>
              {user ? "Go to your dashboard" : "Log in"}
            </Link>
          </div>
          <p className="faint small" style={{ marginTop: 18 }}>
            Accounts are created by your institute's admin. Practice money only; NSE prices via Yahoo Finance, about 15 minutes delayed.
          </p>
        </div>
        <HeroChart />
      </section>

      <section className="roles">
        <div>
          <GraduationCap size={22} color="var(--accent)" />
          <h3>Students</h3>
          <p className="muted">Practise without risking a rupee, and see exactly why each trade worked or didn't.</p>
          <ul>
            <li>Candlestick charts with RSI, MACD, VWAP and drawing tools</li>
            <li>Bracket orders with risk-reward shown before you buy</li>
            <li>A journal with win rate, drawdown and a coach note on every closed trade</li>
          </ul>
        </div>
        <div>
          <LineChart size={22} color="var(--accent)" />
          <h3>Traders</h3>
          <p className="muted">Teach on the live chart instead of screenshots from last week.</p>
          <ul>
            <li>Mark levels that appear on every student's chart instantly</li>
            <li>Post buy and sell ideas stamped with the price at that moment</li>
            <li>Run quick quizzes and see who understood</li>
          </ul>
        </div>
        <div>
          <ShieldCheck size={22} color="var(--accent)" />
          <h3>Admins</h3>
          <p className="muted">Run the whole cohort from one place.</p>
          <ul>
            <li>Create every student and trader account, one by one or as a whole batch</li>
            <li>Fund one student, a batch or everyone with virtual money</li>
            <li>Every money move is recorded in an audit log</li>
          </ul>
        </div>
      </section>

      <section className="how">
        <h2>From first chart to first good habit</h2>
        <div className="steps">
          {[
            ["Get your login", "Your admin creates your account and sends practice money to your wallet. It behaves like real cash, including brokerage."],
            ["Join a class", "Enter the six-letter code from your trader and follow their chart, levels and ideas in real time."],
            ["Plan the trade", "Draw your levels, set a target and stop-loss, and check the risk-reward before you press buy."],
            ["Review it", "When the trade closes, NanoEX writes a short review and your journal tracks the habits that matter."],
          ].map(([title, text], i) => (
            <div key={title}>
              <span className="n">{i + 1}</span>
              <div>
                <h3>{title}</h3>
                <p className="muted">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="footer row between wrap">
        <span>NanoEX is a learning platform. Nothing here is a real order or financial advice.</span>
        <span>Built at TIET</span>
      </footer>
    </div>
  );
}
