"""New order rules: money/shares set aside, AMO, bracket, trailing stop, reviews, journal."""

from app import config
from app.database import SessionLocal
from app.market.feed import feed
from app.services import trading_service
from tests.conftest import rich_student


def order(client, student, **body):
    data = {"symbol": "TCS", "side": "BUY", "order_type": "MARKET", "quantity": 1, **body}
    return client.post("/api/orders", json=data, headers=student["headers"])


def portfolio(client, student):
    return client.get("/api/portfolio", headers=student["headers"]).json()


def tick():
    with SessionLocal() as db:
        return trading_service.process_pending_orders(db, feed.latest)


def test_waiting_buy_sets_cash_aside(client):
    student = rich_student(client, amount=10000)
    # 3 x 3000 = 9000 set aside for a limit buy below the price
    assert order(client, student, order_type="LIMIT", quantity=3, limit_price=3000).status_code == 200
    data = portfolio(client, student)
    assert data["cash"] == 10000 and data["available_cash"] < 1100
    # the same money cannot be used again
    reply = order(client, student, order_type="LIMIT", quantity=3, limit_price=3000)
    assert reply.status_code == 400 and "cash" in reply.json()["detail"]


def test_waiting_sells_set_shares_aside(client):
    student = rich_student(client)
    order(client, student, quantity=10)
    assert order(client, student, side="SELL", order_type="LIMIT", quantity=10, limit_price=3500).status_code == 200
    reply = order(client, student, side="SELL", order_type="LIMIT", quantity=1, limit_price=3600)
    assert reply.status_code == 400
    assert portfolio(client, student)["holdings"][0]["available"] == 0


def test_editing_an_order_checks_money_again(client):
    student = rich_student(client, amount=10000)
    placed = order(client, student, order_type="LIMIT", quantity=1, limit_price=3000).json()
    reply = client.patch(f"/api/orders/{placed['id']}", json={"quantity": 50}, headers=student["headers"])
    assert reply.status_code == 400
    reply = client.patch(f"/api/orders/{placed['id']}", json={"quantity": 2}, headers=student["headers"])
    assert reply.status_code == 200 and reply.json()["quantity"] == 2


def test_amo_waits_for_the_market_to_open(client, monkeypatch):
    from app.market import calendar
    from app.services import trading_service as ts

    student = rich_student(client)
    monkeypatch.setattr(calendar, "is_market_open", lambda moment=None: False)
    placed = order(client, student, amo=True, quantity=2).json()
    assert placed["status"] == "PENDING" and placed["amo"] is True
    tick()
    assert client.get(f"/api/orders/{placed['id']}", headers=student["headers"]).json()["status"] == "PENDING"
    monkeypatch.setattr(calendar, "is_market_open", lambda moment=None: True)
    tick()
    assert client.get(f"/api/orders/{placed['id']}", headers=student["headers"]).json()["status"] == "FILLED"
    assert ts  # module imported fine


def test_market_hours_mode_turns_orders_into_amo(client, monkeypatch):
    from app.market import calendar

    student = rich_student(client)
    monkeypatch.setattr(config, "TRADING_HOURS", "market")
    monkeypatch.setattr(calendar, "is_market_open", lambda moment=None: False)
    placed = order(client, student).json()
    assert placed["status"] == "PENDING" and placed["amo"] is True


def test_bracket_order_places_exits_and_cancels_the_other(client):
    student = rich_student(client)
    reply = order(client, student, quantity=5, target_price=3400, stop_price=3100)
    assert reply.json()["status"] == "FILLED"
    waiting = client.get("/api/orders?status=PENDING", headers=student["headers"]).json()
    assert sorted(o["order_type"] for o in waiting) == ["LIMIT", "STOP_LOSS"]
    assert portfolio(client, student)["holdings"][0]["available"] == 0  # both exits share the 5 shares
    feed.set_price("TCS", 3405.0)
    tick()
    orders = client.get("/api/orders", headers=student["headers"]).json()
    statuses = {o["order_type"]: o["status"] for o in orders if o["parent_id"]}
    assert statuses == {"LIMIT": "FILLED", "STOP_LOSS": "CANCELLED"}
    target = [o for o in orders if o["parent_id"] and o["status"] == "FILLED"][0]
    assert "bracket target" in target["review"]


def test_bracket_prices_must_make_sense(client):
    student = rich_student(client)
    assert order(client, student, target_price=3000).status_code == 400  # target below price
    assert order(client, student, stop_price=3300).status_code == 400  # stop above price
    assert order(client, student, side="SELL", target_price=3500).status_code == 400


def test_trailing_stop_follows_the_high(client):
    student = rich_student(client)
    order(client, student, quantity=4)
    placed = order(client, student, side="SELL", order_type="TRAILING_STOP", quantity=4, trail_pct=5).json()
    assert placed["limit_price"] == 3040.0  # 5% below 3200
    feed.set_price("TCS", 3500.0)
    tick()  # new high: trigger moves to 3325
    feed.set_price("TCS", 3400.0)
    tick()
    assert client.get(f"/api/orders/{placed['id']}", headers=student["headers"]).json()["status"] == "PENDING"
    feed.set_price("TCS", 3320.0)
    tick()
    filled = client.get(f"/api/orders/{placed['id']}", headers=student["headers"]).json()
    assert filled["status"] == "FILLED" and filled["realized_pnl"] > 0
    assert "trailing stop" in filled["review"]


def test_every_closed_trade_gets_a_review(client):
    student = rich_student(client)
    order(client, student, quantity=10)
    feed.set_price("TCS", 3000.0)
    sold = order(client, student, side="SELL", quantity=10).json()
    assert "Result:" in sold["review"] and "no stop-loss" in sold["review"]


def test_journal_numbers(client):
    student = rich_student(client)
    order(client, student, quantity=10)
    feed.set_price("TCS", 3300.0)
    order(client, student, side="SELL", quantity=5)  # win
    feed.set_price("TCS", 3100.0)
    order(client, student, side="SELL", quantity=5)  # loss
    data = client.get("/api/journal", headers=student["headers"]).json()
    assert data["closed_trades"] == 2 and data["win_rate"] == 50.0
    assert data["best_trade"] > 0 > data["worst_trade"]
    assert data["by_symbol"][0]["symbol"] == "TCS" and data["by_symbol"][0]["trades"] == 2
    assert len(data["equity_curve"]) >= 2 and len(data["reviews"]) == 2


def test_snapshots_build_the_equity_curve(client):
    from app.services import journal_service

    student = rich_student(client)
    with SessionLocal() as db:
        journal_service.save_snapshots(db, force=True)
    data = client.get("/api/journal", headers=student["headers"]).json()
    assert data["equity_curve"][0]["value"] == 100000


def test_selling_everything_cancels_leftover_sells(client):
    student = rich_student(client)
    order(client, student, quantity=4)
    stop = order(client, student, side="SELL", order_type="STOP_LOSS", quantity=2, limit_price=3000).json()
    order(client, student, side="SELL", quantity=2)
    order(client, student, side="SELL", quantity=1, order_type="LIMIT", limit_price=3500)
    # sell the last share with a market order: the stop must not be left behind
    client.delete(f"/api/orders/{stop['id']}", headers=student["headers"])
    order(client, student, side="SELL", quantity=1)
    waiting = client.get("/api/orders?status=PENDING", headers=student["headers"]).json()
    assert waiting == []
