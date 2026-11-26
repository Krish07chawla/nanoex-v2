"""The price feed: keeps the latest price of every stock in memory, and serves
chart candles, market depth and quick stats."""

import logging
import random
import time

from app import config
from app.core.clock import utcnow
from app.market import calendar
from app.market.providers import INTERVAL_SECONDS, DemoProvider, YahooProvider, candle_start
from app.market.universe import STOCKS

log = logging.getLogger("feed")

# How long (seconds) chart candles are kept before we ask the provider again
CANDLE_CACHE_SECONDS = {"1m": 30, "5m": 60, "15m": 120, "1h": 300, "1d": 900}


def is_market_open() -> bool:
    """Kept for older code: NSE open right now (weekends and holidays included)."""
    return calendar.is_market_open()


class PriceFeed:
    def __init__(self):
        self.latest = {}  # {"TCS": {"price": 3200.5, "prev_close": 3190.0, "high": ..., ...}}
        self.source = "starting"  # "yahoo" or "demo"
        self.updated_at = None
        self._demo = DemoProvider()
        self._last_yahoo_call = 0.0
        self._candle_cache = {}  # {("TCS", "5m"): (time_saved, candles, source)}

    # ---------- live quotes ----------

    def refresh(self) -> dict:
        """Get new prices. This blocks, so the loop runs it in a thread."""
        if config.MARKET_PROVIDER == "yahoo":
            if time.time() - self._last_yahoo_call >= config.YAHOO_SECONDS:
                self._last_yahoo_call = time.time()
                self._refresh_from_yahoo()
            elif self.source == "yahoo":
                return self.latest  # asked Yahoo recently, nothing new yet
        if self.source != "yahoo":
            self.latest = self._demo.get_quotes(self.latest)
            self.source = "demo"
            self.updated_at = utcnow()
        return self.latest

    def _refresh_from_yahoo(self):
        try:
            quotes = YahooProvider().get_quotes()
        except Exception as error:  # Yahoo can fail in many ways
            log.warning("Yahoo failed, using demo prices: %s", error)
            quotes = {}
        if quotes:
            # Any stock Yahoo did not return keeps its old (or demo) price
            missing = self._demo.get_quotes(self.latest)
            for symbol in STOCKS:
                if symbol not in quotes:
                    quotes[symbol] = missing[symbol]
            self.latest = quotes
            self.source = "yahoo"
            self.updated_at = utcnow()
        else:
            self.source = "demo"

    def price(self, symbol: str) -> float | None:
        quote = self.latest.get(symbol)
        return quote["price"] if quote else None

    def set_price(self, symbol: str, price: float, prev_close: float | None = None):
        """Set a price by hand (used by tests)."""
        self.latest[symbol] = {
            "price": price, "prev_close": prev_close or price, "open": price, "high": price, "low": price, "volume": 0,
        }

    def snapshot(self) -> dict:
        """What we send to browsers."""
        status = calendar.market_status()
        return {
            "type": "prices",
            "source": self.source,
            "delayed": self.source == "yahoo",
            "market_open": status["open"],
            "market_reason": status["reason"],
            "next_open": status["next_open"],
            "updated_at": self.updated_at.isoformat() + "Z" if self.updated_at else None,
            "prices": self.latest,
        }

    # ---------- chart candles ----------

    def get_candles(self, symbol: str, interval: str) -> dict:
        """OHLCV candles for one stock. The last candle always includes the live price."""
        key = (symbol, interval)
        saved = self._candle_cache.get(key)
        if saved and time.time() - saved[0] < CANDLE_CACHE_SECONDS[interval]:
            candles, source = saved[1], saved[2]
        else:
            candles, source = [], "demo"
            if self.source == "yahoo":
                try:
                    candles = YahooProvider().get_candles(symbol, interval)
                    source = "yahoo"
                except Exception as error:
                    log.warning("Candles failed for %s %s: %s", symbol, interval, error)
            if not candles:
                candles = self._demo.get_candles(symbol, interval, self.price(symbol))
                source = "demo"
            self._candle_cache[key] = (time.time(), candles, source)
        candles = [dict(c) for c in candles]
        self._merge_live_price(candles, symbol, interval)
        return {"symbol": symbol, "interval": interval, "source": source, "candles": candles}

    def _merge_live_price(self, candles: list[dict], symbol: str, interval: str):
        """Make the newest candle agree with the live price (or start a new one)."""
        live = self.price(symbol)
        if not live or not candles:
            return
        last = candles[-1]
        start = candle_start(time.time(), interval)
        if self.source == "demo" and start > last["time"]:
            candles.append({"time": start, "open": last["close"], "high": max(last["close"], live),
                            "low": min(last["close"], live), "close": live, "volume": 0})
            return
        last["close"] = live
        last["high"] = max(last["high"], live)
        last["low"] = min(last["low"], live)

    def get_history(self, symbol: str) -> list[dict]:
        """Simple price points (used by the AI advisor and old screens)."""
        candles = self.get_candles(symbol, "5m")["candles"][-120:]
        return [{"time": c["time"], "price": c["close"]} for c in candles]

    # ---------- depth and stats ----------

    def get_depth(self, symbol: str, levels: int = 5) -> dict:
        """Simulated order book around the live price (5 best bids and asks).

        A free data source does not give real market depth, so this is a teaching
        model: the spread and sizes look like a liquid NSE stock.
        """
        price = self.price(symbol) or STOCKS[symbol]["base"]
        tick = 0.05
        spread_ticks = max(1, round(price * 0.0002 / tick))
        rng = random.Random(f"{symbol}-{int(time.time() // 3)}")
        best_bid = round(round((price - tick * spread_ticks / 2) / tick) * tick, 2)
        best_ask = round(best_bid + tick * spread_ticks, 2)
        bids, asks = [], []
        for i in range(levels):
            bids.append({"price": round(best_bid - i * tick * rng.randint(1, 3), 2),
                         "quantity": rng.randint(50, 2500), "orders": rng.randint(1, 40)})
            asks.append({"price": round(best_ask + i * tick * rng.randint(1, 3), 2),
                         "quantity": rng.randint(50, 2500), "orders": rng.randint(1, 40)})
        # keep prices strictly ordered
        for side, sign in ((bids, -1), (asks, 1)):
            for i in range(1, len(side)):
                if sign * (side[i]["price"] - side[i - 1]["price"]) <= 0:
                    side[i]["price"] = round(side[i - 1]["price"] + sign * tick, 2)
        total_bid = sum(b["quantity"] for b in bids)
        total_ask = sum(a["quantity"] for a in asks)
        return {"symbol": symbol, "bids": bids, "asks": asks, "total_bid": total_bid, "total_ask": total_ask,
                "simulated": True}

    def get_stats(self, symbol: str) -> dict:
        """Day range, 52-week range, volume and change for the stats strip."""
        quote = self.latest.get(symbol, {})
        price = quote.get("price") or STOCKS[symbol]["base"]
        prev_close = quote.get("prev_close") or price
        daily = self.get_candles(symbol, "1d")["candles"][-252:]
        year_high = max([c["high"] for c in daily] + [price])
        year_low = min([c["low"] for c in daily] + [price])
        return {
            "symbol": symbol,
            "name": STOCKS[symbol]["name"],
            "sector": STOCKS[symbol]["sector"],
            "price": price,
            "prev_close": prev_close,
            "change": round(price - prev_close, 2),
            "change_pct": round((price - prev_close) / prev_close * 100, 2) if prev_close else 0.0,
            "open": quote.get("open", price),
            "day_high": quote.get("high", price),
            "day_low": quote.get("low", price),
            "volume": quote.get("volume", 0),
            "year_high": round(year_high, 2),
            "year_low": round(year_low, 2),
        }


# One shared feed for the whole app
feed = PriceFeed()

__all__ = ["feed", "is_market_open", "INTERVAL_SECONDS"]
