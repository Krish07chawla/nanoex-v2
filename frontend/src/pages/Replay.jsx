// Replay of a finished class: candles rebuilt from the saved prices, the
// trader's levels on the chart, and a slider to travel through the lesson.

import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Pause, Play } from "lucide-react";
import { api } from "../api";
import { dateTimeText, money, timeText, toDate } from "../format";
import CandleChart from "../components/CandleChart";
import { Empty, Loading, PageHead, Panel, Tabs } from "../components/ui";

const KIND = { NOTE: "Note", BUY_IDEA: "Buy idea", SELL_IDEA: "Sell idea" };

// group saved ticks into 1-minute candles
function toCandles(ticks) {
  const out = [];
  for (const t of ticks) {
    const time = Math.floor(toDate(t.time).getTime() / 60000) * 60;
    const last = out[out.length - 1];
    if (last && last.time === time) {
      last.high = Math.max(last.high, t.price);
      last.low = Math.min(last.low, t.price);
      last.close = t.price;
    } else out.push({ time, open: last ? last.close : t.price, high: t.price, low: t.price, close: t.price, volume: 0 });
  }
  return out;
}

export default function Replay() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [symbol, setSymbol] = useState(null);
  const [position, setPosition] = useState(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    api(`/classes/${id}/replay`)
      .then((d) => {
        setData(d);
        setSymbol(d.class.symbols[0]);
      })
      .catch((err) => setError(err.message));
  }, [id]);

  const candles = useMemo(() => (data && symbol ? toCandles(data.ticks.filter((t) => t.symbol === symbol)) : []), [data, symbol]);
  const end = position ?? candles.length;
  useEffect(() => {
    setPosition(null);
  }, [symbol]);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setPosition((p) => {
        const next = (p ?? 2) + 1;
        if (next >= candles.length) {
          setPlaying(false);
          return null;
        }
        return next;
      });
    }, 350);
    return () => clearInterval(t);
  }, [playing, candles.length]);

  if (error) return <div className="page"><div className="notice error">{error}</div></div>;
  if (!data) return <div className="page"><Loading rows={5} /></div>;

  const shown = candles.slice(0, Math.max(2, end));
  const now = shown.length ? shown[shown.length - 1].time * 1000 + 60000 : 0;
  const notes = data.notes.filter((n) => toDate(n.created_at).getTime() <= now);
  const levels = (data.drawings || []).filter((d) => d.symbol === symbol);

  return (
    <div className="page">
      <PageHead title={`Replay: ${data.class.title}`} subtitle={`${data.class.trader}, ${dateTimeText(data.class.started_at)}`}>
        <Link className="button" to={`/app/classes/${id}`}>
          Back to class
        </Link>
      </PageHead>
      {candles.length < 2 ? (
        <Panel>
          <Empty title="Nothing to replay" text="Prices are saved only while a class is live. This class has no saved prices for this stock." />
        </Panel>
      ) : (
        <div className="grid main-side">
          <div className="panel flush">
            <div className="row between wrap" style={{ padding: "12px 14px 0" }}>
              <Tabs small value={symbol} onChange={setSymbol} options={data.class.symbols.map((s) => [s, s])} />
              <span className="muted small">{timeText(new Date(now).toISOString())}</span>
            </div>
            <CandleChart key={`${symbol}-${shown.length}`} symbol={symbol} data={shown} live={false} levels={levels} showTools={false} minHeight={420} />
            <div className="row" style={{ padding: 14 }}>
              <button className="icon" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause" : "Play"}>
                {playing ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <input
                type="range"
                min={2}
                max={candles.length}
                value={end}
                onChange={(e) => {
                  setPlaying(false);
                  setPosition(Number(e.target.value));
                }}
                aria-label="Replay position"
                style={{ padding: 0 }}
              />
            </div>
          </div>
          <Panel title="What the trader said" subtitle="Notes appear as the replay reaches them">
            <div className="scroll-box">
              {[...notes].reverse().map((n) => (
                <div key={n.id} className={`feed-item ${n.kind}`}>
                  <div className="row between small">
                    <b>
                      {KIND[n.kind]} {n.symbol}
                    </b>
                    <span className="faint">
                      {n.price ? `${money(n.price)} · ` : ""}
                      {timeText(n.created_at)}
                    </span>
                  </div>
                  <p style={{ marginTop: 4 }}>{n.text}</p>
                </div>
              ))}
              {!notes.length && <p className="muted small">No notes yet at this point of the class.</p>}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
