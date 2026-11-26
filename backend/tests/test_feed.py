from app.market.feed import PriceFeed
from app.market.universe import STOCKS


def test_demo_feed_gives_a_price_for_every_stock():
    feed = PriceFeed()  # MARKET_PROVIDER is "demo" in tests
    prices = feed.refresh()
    assert set(prices) == set(STOCKS)
    assert feed.source == "demo"
    assert feed.snapshot()["delayed"] is False


def test_prices_move_only_a_little_each_step():
    feed = PriceFeed()
    first = feed.refresh()["TCS"]["price"]
    second = feed.refresh()["TCS"]["price"]
    assert abs(second - first) / first < 0.01


def test_yahoo_provider_reads_yfinance_table(monkeypatch):
    """Check our parsing with a table shaped like yfinance's real output."""
    import pandas as pd
    import yfinance

    from app.market.providers import YahooProvider

    times = pd.to_datetime(
        ["2026-11-25 15:29", "2026-11-26 09:15", "2026-11-26 09:16"]
    ).tz_localize("Asia/Kolkata")
    columns = pd.MultiIndex.from_product([["TCS.NS"], ["Close"]])
    table = pd.DataFrame([[3190.0], [3200.0], [3210.5]], index=times, columns=columns)
    monkeypatch.setattr(yfinance, "download", lambda *args, **kwargs: table)

    quotes = YahooProvider().get_quotes()
    assert quotes["TCS"]["price"] == 3210.5 and quotes["TCS"]["prev_close"] == 3190.0
    assert quotes["TCS"]["high"] == 3210.5 and quotes["TCS"]["low"] == 3200.0
    assert "INFY" not in quotes  # no data for it, so it is skipped


def test_feed_uses_demo_prices_when_yahoo_fails(monkeypatch):
    from app import config
    from app.market import feed as feed_module

    monkeypatch.setattr(config, "MARKET_PROVIDER", "yahoo")
    monkeypatch.setattr(feed_module.YahooProvider, "get_quotes", lambda self: (_ for _ in ()).throw(RuntimeError("blocked")))
    feed = PriceFeed()
    prices = feed.refresh()
    assert feed.source == "demo" and set(prices) == set(STOCKS)


def test_history_has_points_for_a_chart():
    points = PriceFeed().get_history("TCS")
    assert len(points) == 120 and "time" in points[0] and "price" in points[0]


def test_demo_candles_are_valid_and_end_at_live_price():
    feed = PriceFeed()
    feed.set_price("TCS", 3333.0)
    for interval in ("1m", "5m", "15m", "1h", "1d"):
        data = feed.get_candles("TCS", interval)
        candles = data["candles"]
        assert len(candles) > 100
        assert candles[-1]["close"] == 3333.0
        times = [c["time"] for c in candles]
        assert times == sorted(times) and len(set(times)) == len(times)
        for c in candles:
            assert c["low"] <= min(c["open"], c["close"]) and c["high"] >= max(c["open"], c["close"])


def test_depth_is_ordered_and_stats_have_ranges():
    feed = PriceFeed()
    feed.set_price("INFY", 1550.0, prev_close=1500.0)
    depth = feed.get_depth("INFY")
    bids = [b["price"] for b in depth["bids"]]
    asks = [a["price"] for a in depth["asks"]]
    assert bids == sorted(bids, reverse=True) and asks == sorted(asks)
    assert bids[0] < asks[0]
    stats = feed.get_stats("INFY")
    assert stats["change_pct"] == round(50 / 1500 * 100, 2)
    assert stats["year_low"] <= 1550.0 <= stats["year_high"]


def test_market_calendar_knows_holidays_and_weekends():
    from datetime import datetime

    from app.market import calendar

    assert calendar.is_market_open(datetime(2026, 11, 27, 10, 0)) is True  # Friday
    assert calendar.is_market_open(datetime(2026, 11, 27, 16, 0)) is False  # after close
    assert calendar.is_market_open(datetime(2026, 11, 28, 10, 0)) is False  # Saturday
    assert calendar.is_market_open(datetime(2026, 12, 25, 10, 0)) is False  # Christmas
    status = calendar.market_status(datetime(2026, 12, 24, 16, 0))
    assert status["reason"] == "Market is closed" and status["next_open"].startswith("2026-12-28")
