"""Where prices come from.

Two providers with the same methods:
    get_quotes()                    -> latest price of every stock
    get_candles(symbol, interval)   -> OHLCV candles for the chart

A candle is {"time": unix seconds (UTC), "open", "high", "low", "close", "volume"}.
"""

import math
import random
import time

from app.market.universe import STOCKS

# How long one candle lasts, in seconds
INTERVAL_SECONDS = {"1m": 60, "5m": 300, "15m": 900, "1h": 3600, "1d": 86400}
# How many candles the demo makes for each interval
DEMO_COUNT = {"1m": 375, "5m": 300, "15m": 300, "1h": 300, "1d": 260}
# How far back we ask Yahoo for each interval
YAHOO_PERIOD = {"1m": "5d", "5m": "1mo", "15m": "1mo", "1h": "6mo", "1d": "1y"}
# Typical move of one candle (as a fraction of price) in the demo
DEMO_VOLATILITY = {"1m": 0.0012, "5m": 0.0026, "15m": 0.0045, "1h": 0.008, "1d": 0.016}


def candle_start(timestamp: float, interval: str) -> int:
    """The start time of the candle that contains this moment.

    Daily candles start at 00:00 India time, so a day on the chart is an Indian day.
    """
    size = INTERVAL_SECONDS[interval]
    if interval == "1d":
        ist = timestamp + 19800
        return int(ist // size * size - 19800)
    return int(timestamp // size * size)


class DemoProvider:
    """Simulated prices (a random walk). Used when Yahoo is not available."""

    name = "demo"

    def get_quotes(self, previous: dict) -> dict:
        """Move every price a tiny bit from its previous value."""
        quotes = {}
        for symbol, info in STOCKS.items():
            old = previous.get(symbol)
            last = old["price"] if old else info["base"]
            prev_close = old["prev_close"] if old else info["base"]
            new_price = round(last * (1 + random.uniform(-0.0009, 0.0009)), 2)
            open_ = old.get("open", last) if old else last
            quotes[symbol] = {
                "price": new_price,
                "prev_close": prev_close,
                "open": open_,
                "high": round(max(old.get("high", new_price) if old else new_price, new_price), 2),
                "low": round(min(old.get("low", new_price) if old else new_price, new_price), 2),
                "volume": (old.get("volume", 0) if old else 0) + random.randint(500, 5000),
            }
        return quotes

    def get_candles(self, symbol: str, interval: str, end_price: float | None = None) -> list[dict]:
        """Make realistic-looking candles ending now. The same stock and interval
        always give the same shape; the last close matches the live price."""
        size = INTERVAL_SECONDS[interval]
        count = DEMO_COUNT[interval]
        vol = DEMO_VOLATILITY[interval]
        rng = random.Random(f"{symbol}-{interval}")
        base = STOCKS[symbol]["base"]
        last_start = candle_start(time.time(), interval)

        candles = []
        price = base
        drift = rng.uniform(-0.12, 0.16) * vol  # a gentle trend, scaled to the candle size
        for i in range(count):
            # gentle waves plus noise make trends and pullbacks
            wave = math.sin(i / 24) * vol * 0.35
            change = drift + wave + rng.gauss(0, vol)
            open_ = price
            close = max(1.0, open_ * (1 + change))
            high = max(open_, close) * (1 + abs(rng.gauss(0, vol * 0.5)))
            low = min(open_, close) * (1 - abs(rng.gauss(0, vol * 0.5)))
            volume = int(rng.uniform(0.5, 1.6) * 200000 * (size / 60) ** 0.6 * (1 + abs(change) * 60))
            candles.append(
                {"time": last_start - (count - 1 - i) * size, "open": open_, "high": high, "low": low,
                 "close": close, "volume": volume}
            )
            price = close

        if end_price:  # scale the whole series so it ends at the live price
            scale = end_price / candles[-1]["close"]
            for candle in candles:
                for key in ("open", "high", "low", "close"):
                    candle[key] *= scale
            last = candles[-1]
            last["close"] = end_price
            last["high"] = max(last["high"], end_price)
            last["low"] = min(last["low"], end_price)
        for candle in candles:
            for key in ("open", "high", "low", "close"):
                candle[key] = round(candle[key], 2)
        return candles


class YahooProvider:
    """Real NSE prices from Yahoo Finance using the yfinance library.

    Yahoo data is about 15 minutes delayed. It is not an official exchange feed.
    """

    name = "yahoo"

    def get_quotes(self) -> dict:
        import yfinance as yf  # imported here so the demo works without it

        tickers = [symbol + ".NS" for symbol in STOCKS]
        data = yf.download(
            tickers,
            period="5d",
            interval="1m",
            group_by="ticker",
            progress=False,
            threads=True,
        )
        quotes = {}
        for symbol in STOCKS:
            try:
                frame = data[symbol + ".NS"].dropna(subset=["Close"])
                closes = frame["Close"]
                last = float(closes.iloc[-1])
                today = closes.index[-1].date()
                is_today = [d.date() == today for d in frame.index]
                earlier = closes[[not flag for flag in is_today]]
                prev_close = float(earlier.iloc[-1]) if len(earlier) else last
                today_rows = frame[is_today]

                def column(name):
                    return today_rows[name] if name in today_rows.columns else today_rows["Close"]

                quotes[symbol] = {
                    "price": round(last, 2),
                    "prev_close": round(prev_close, 2),
                    "open": round(float(column("Open").iloc[0]), 2),
                    "high": round(float(column("High").max()), 2),
                    "low": round(float(column("Low").min()), 2),
                    "volume": int(today_rows["Volume"].fillna(0).sum()) if "Volume" in today_rows.columns else 0,
                }
            except (KeyError, IndexError):
                continue  # this stock had no data, skip it
        return quotes

    def get_candles(self, symbol: str, interval: str) -> list[dict]:
        import yfinance as yf

        yahoo_interval = "60m" if interval == "1h" else interval
        frame = yf.Ticker(symbol + ".NS").history(period=YAHOO_PERIOD[interval], interval=yahoo_interval)
        frame = frame.dropna(subset=["Open", "High", "Low", "Close"])
        candles = []
        for moment, row in frame.iterrows():
            candles.append(
                {
                    "time": int(moment.timestamp()),
                    "open": round(float(row["Open"]), 2),
                    "high": round(float(row["High"]), 2),
                    "low": round(float(row["Low"]), 2),
                    "close": round(float(row["Close"]), 2),
                    "volume": int(row.get("Volume", 0) or 0),
                }
            )
        return candles
