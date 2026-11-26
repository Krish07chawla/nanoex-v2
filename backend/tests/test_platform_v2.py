"""New platform features: candles API, security, admin tools, quizzes, AI chat, schema upgrade."""

from app.core.security import read_token
from tests.conftest import admin_login, register, rich_student


def test_candles_depth_and_stats_endpoints(client):
    student = rich_student(client)
    reply = client.get("/api/market/candles/TCS?interval=15m", headers=student["headers"])
    assert reply.status_code == 200
    candles = reply.json()["candles"]
    assert len(candles) > 100 and {"open", "high", "low", "close", "volume", "time"} <= set(candles[0])
    assert client.get("/api/market/candles/TCS?interval=7m", headers=student["headers"]).status_code == 400
    assert client.get("/api/market/candles/NOPE", headers=student["headers"]).status_code == 404
    depth = client.get("/api/market/depth/TCS", headers=student["headers"]).json()
    assert len(depth["bids"]) == 5 and depth["simulated"] is True
    stats = client.get("/api/market/stats/TCS", headers=student["headers"]).json()
    assert stats["sector"] == "IT" and "signals" in stats
    status = client.get("/api/market/status", headers=student["headers"]).json()
    assert "open" in status and "reason" in status


def test_ws_ticket_works_once_and_is_not_a_login_token(client):
    student = rich_student(client)
    ticket = client.post("/api/auth/ws-ticket", headers=student["headers"]).json()["ticket"]
    # a ticket cannot be used as a login token for the API
    assert client.get("/api/portfolio", headers={"Authorization": f"Bearer {ticket}"}).status_code == 401
    assert read_token(ticket, kind="ws") == student["id"]
    assert read_token(ticket, kind="ws") is None  # second use is refused


def test_websocket_needs_a_ticket(client):
    import pytest
    from starlette.websockets import WebSocketDisconnect

    student = rich_student(client)
    ticket = client.post("/api/auth/ws-ticket", headers=student["headers"]).json()["ticket"]
    with client.websocket_connect(f"/ws?ticket={ticket}") as socket:
        assert socket.receive_json()["type"] == "prices"
    token = student["headers"]["Authorization"].split()[1]
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/ws?ticket={token}") as socket:
            socket.receive_json()


def test_login_limit_is_stored_in_the_database(client):
    register(client, "Ravi")
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "ravi@test.in", "password": "wrong-one"})
    reply = client.post("/api/auth/login", json={"email": "ravi@test.in", "password": "secret123"})
    assert reply.status_code == 429


def test_new_trader_waits_for_approval_when_sign_up_is_on(client, monkeypatch):
    from app import config

    monkeypatch.setattr(config, "ALLOW_SELF_REGISTER", True)
    reply = client.post("/api/auth/register", json={"name": "Tara", "email": "tara@test.in", "password": "secret123",
                                                     "role": "TRADER"})
    assert reply.json()["token"] is None
    login = client.post("/api/auth/login", json={"email": "tara@test.in", "password": "secret123"})
    assert login.status_code == 403 and "approval" in login.json()["detail"]
    users = client.get("/api/admin/users?role=TRADER", headers=admin_login(client)).json()
    tara = [u for u in users if u["email"] == "tara@test.in"][0]
    assert tara["is_approved"] is False
    client.patch(f"/api/admin/users/{tara['id']}/approve", json={"is_approved": True}, headers=admin_login(client))
    assert client.post("/api/auth/login", json={"email": "tara@test.in", "password": "secret123"}).status_code == 200


def test_change_password_and_profile(client):
    student = register(client, "Meera")
    reply = client.post("/api/auth/password", json={"old_password": "nope-nope", "new_password": "newpass123"},
                        headers=student["headers"])
    assert reply.status_code == 400
    reply = client.post("/api/auth/password", json={"old_password": "secret123", "new_password": "newpass123"},
                        headers=student["headers"])
    assert reply.status_code == 200
    assert client.post("/api/auth/login", json={"email": "meera@test.in", "password": "newpass123"}).status_code == 200
    assert client.patch("/api/auth/me", json={"name": "Meera K"}, headers=student["headers"]).json()["name"] == "Meera K"


def test_admin_creates_users_resets_passwords_and_sees_stats(client):
    admin = admin_login(client)
    reply = client.post("/api/admin/users", json={"name": "Batch One", "email": "b1@test.in", "password": "secret123",
                                                  "role": "STUDENT", "starting_cash": 50000}, headers=admin)
    assert reply.status_code == 200 and reply.json()["cash"] == 50000
    user_id = reply.json()["id"]
    assert client.post("/api/admin/users", json={"name": "Again", "email": "b1@test.in", "password": "secret123"},
                       headers=admin).status_code == 400
    client.post(f"/api/admin/users/{user_id}/password", json={"new_password": "reset1234"}, headers=admin)
    assert client.post("/api/auth/login", json={"email": "b1@test.in", "password": "reset1234"}).status_code == 200
    stats = client.get("/api/admin/stats", headers=admin).json()
    assert stats["students"] == 1 and stats["money_issued"] == 50000 and len(stats["daily_trades"]) == 14
    # students cannot see admin stats
    student = register(client, "Nosy")
    assert client.get("/api/admin/stats", headers=student["headers"]).status_code == 403


def test_quiz_flow_and_class_levels(client):
    trader = register(client, "Teach", role="TRADER")
    student = rich_student(client, "Learner")
    made = client.post("/api/classes", json={"title": "Breakouts", "symbols": ["TCS", "INFY"]},
                       headers=trader["headers"]).json()
    client.post("/api/classes/join", json={"code": made["code"]}, headers=student["headers"])
    quiz_body = {"question": "Where does a stop-loss go?", "options": ["Above entry", "Below swing low"],
                 "correct_index": 1}
    # no quiz before the class is live
    assert client.post(f"/api/classes/{made['id']}/quizzes", json=quiz_body, headers=trader["headers"]).status_code == 400
    client.post(f"/api/classes/{made['id']}/start", headers=trader["headers"])
    quiz = client.post(f"/api/classes/{made['id']}/quizzes", json=quiz_body, headers=trader["headers"]).json()
    # the student does not see the answer while it is open
    seen = client.get(f"/api/classes/{made['id']}", headers=student["headers"]).json()["quizzes"][0]
    assert seen["correct_index"] is None
    answer = client.post(f"/api/quizzes/{quiz['id']}/answer", json={"choice": 1}, headers=student["headers"])
    assert answer.json()["my_choice"] == 1
    assert client.post(f"/api/quizzes/{quiz['id']}/answer", json={"choice": 0},
                       headers=student["headers"]).status_code == 400  # only once
    closed = client.post(f"/api/quizzes/{quiz['id']}/close", headers=trader["headers"]).json()
    assert closed["counts"] == [0, 1] and closed["correct_index"] == 1

    level = client.post(f"/api/classes/{made['id']}/drawings", json={"symbol": "TCS", "price": 3150, "label": "Support"},
                        headers=trader["headers"])
    assert level.status_code == 200
    assert client.post(f"/api/classes/{made['id']}/drawings", json={"symbol": "SBIN", "price": 800},
                       headers=trader["headers"]).status_code == 400
    detail = client.get(f"/api/classes/{made['id']}", headers=student["headers"]).json()
    assert detail["drawings"][0]["label"] == "Support"
    board = client.get(f"/api/classes/{made['id']}/leaderboard", headers=student["headers"]).json()
    assert [row["name"] for row in board] == ["Learner"]


def test_ai_tutor_chat_without_key(client):
    student = rich_student(client)
    reply = client.post("/api/advisor/chat", json={"message": "How is TCS looking?"}, headers=student["headers"])
    assert reply.status_code == 200
    data = reply.json()
    assert data["source"] == "rules" and "TCS" in data["answer"]
    card = client.get("/api/advisor/scorecard", headers=student["headers"]).json()
    assert "groups" in card


def test_ai_rate_limit(client, monkeypatch):
    from app import config

    monkeypatch.setattr(config, "ADVISOR_PER_HOUR", 2)
    student = rich_student(client)
    for _ in range(2):
        assert client.post("/api/advisor/chat", json={"message": "hi"}, headers=student["headers"]).status_code == 200
    assert client.post("/api/advisor/chat", json={"message": "hi"}, headers=student["headers"]).status_code == 429


def test_schema_upgrade_adds_new_columns_to_an_old_database(tmp_path, monkeypatch):
    """An old v1 database (without the new columns) is upgraded in place, data kept."""
    import sqlite3

    from sqlalchemy import create_engine, inspect

    from app import database

    path = tmp_path / "old.db"
    connection = sqlite3.connect(path)
    connection.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name VARCHAR(100), email VARCHAR(200), "
                       "password_hash VARCHAR(200), role VARCHAR(10), is_active BOOLEAN, created_at DATETIME)")
    connection.execute("INSERT INTO users VALUES (1, 'Old', 'old@x.in', 'h', 'TRADER', 1, NULL)")
    connection.commit()
    connection.close()

    old_engine = create_engine(f"sqlite:///{path}")
    monkeypatch.setattr(database, "engine", old_engine)
    database.upgrade_schema()
    columns = {c["name"] for c in inspect(old_engine).get_columns("users")}
    assert {"is_approved", "last_login_at"} <= columns
    with old_engine.connect() as conn:
        row = conn.exec_driver_sql("SELECT name, is_approved FROM users").fetchone()
    assert row[0] == "Old" and row[1] in (1, True)  # existing traders stay approved


def test_health_reports_database(client):
    data = client.get("/api/health").json()
    assert data["status"] == "ok" and data["database"] == "ok"
