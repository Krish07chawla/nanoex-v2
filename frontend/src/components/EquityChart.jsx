// A small area chart for account value over time.

import { useEffect, useRef } from "react";
import { AreaSeries, ColorType, LineStyle, createChart } from "lightweight-charts";
import { themeColors, useTheme } from "../theme";
import { compactMoney, toDate } from "../format";

export default function EquityChart({ points, baseline, height = 220 }) {
  const box = useRef(null);
  const { theme } = useTheme();
  useEffect(() => {
    if (!box.current || !points?.length) return;
    const colors = themeColors();
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: colors.text, fontFamily: "Manrope Variable, Manrope, sans-serif", fontSize: 11 },
      grid: { vertLines: { visible: false }, horzLines: { color: colors.grid } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true },
      localization: { priceFormatter: compactMoney },
      handleScroll: false,
      handleScale: false,
    });
    const last = points[points.length - 1].value;
    const good = baseline ? last >= baseline : true;
    const color = good ? colors.up : colors.down;
    const series = chart.addSeries(AreaSeries, {
      lineColor: color,
      topColor: color + "44",
      bottomColor: color + "05",
      lineWidth: 2,
      priceLineVisible: false,
    });
    // one point per second at most, sorted (the chart needs unique, rising times)
    const seen = new Map();
    for (const p of points) seen.set(Math.floor(toDate(p.time).getTime() / 1000) + 19800, p.value);
    let data = [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([time, value]) => ({ time, value }));
    if (data.length === 1) data = [{ time: data[0].time - 3600, value: baseline || data[0].value }, data[0]];
    series.setData(data);
    if (baseline) series.createPriceLine({ price: baseline, color: colors.text, lineStyle: LineStyle.Dotted, lineWidth: 1, title: "Capital" });
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [points, baseline, theme]);
  return <div ref={box} style={{ height, position: "relative" }} />;
}
