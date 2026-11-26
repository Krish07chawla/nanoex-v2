from tests.conftest import admin_login, make_headers, register


def test_register_and_login(client):
    register(client, "Asha")
    reply = client.post("/api/auth/login", json={"email": "asha@test.in", "password": "secret123"})
    assert reply.status_code == 200
    token = reply.json()["token"]
    me = client.get("/api/auth/me", headers=make_headers(token))
    assert me.json()["role"] == "STUDENT"


def test_duplicate_email_is_rejected(client):
    register(client, "Asha")
    reply = client.post(
        "/api/admin/users", json={"name": "Asha", "email": "asha@test.in", "password": "secret123", "role": "STUDENT"},
        headers=admin_login(client),
    )
    assert reply.status_code == 400


def test_public_sign_up_is_off_by_default(client):
    assert client.get("/api/auth/options").json() == {"self_register": False}
    for role in ("STUDENT", "TRADER"):
        reply = client.post(
            "/api/auth/register", json={"name": "Someone", "email": f"{role}@x.in", "password": "secret123", "role": role}
        )
        assert reply.status_code == 403 and "admin" in reply.json()["detail"]
    # and nobody was created
    assert client.post("/api/auth/login", json={"email": "student@x.in", "password": "secret123"}).status_code == 401


def test_only_the_admin_can_create_accounts(client):
    student = register(client, "Asha")
    trader = register(client, "Tara", "TRADER")
    body = {"name": "Sneaky", "email": "sneaky@x.in", "password": "secret123", "role": "STUDENT"}
    for who in (student, trader):
        assert client.post("/api/admin/users", json=body, headers=who["headers"]).status_code == 403
        assert client.post("/api/admin/users/bulk", json={"rows": [body]}, headers=who["headers"]).status_code == 403


def test_admin_creates_a_batch_of_students(client):
    rows = [
        {"name": "Batch One", "email": "one@x.in", "password": "secret123"},
        {"name": "Batch Two", "email": "two@x.in"},  # no password: one is made up
        {"name": "Batch One Again", "email": "ONE@x.in"},  # same email: skipped
    ]
    reply = client.post("/api/admin/users/bulk", json={"role": "STUDENT", "starting_cash": 50000, "rows": rows},
                        headers=admin_login(client))
    data = reply.json()
    assert [c["email"] for c in data["created"]] == ["one@x.in", "two@x.in"]
    assert data["skipped"][0]["email"] == "one@x.in"
    made_up = data["created"][1]["password"]
    login = client.post("/api/auth/login", json={"email": "two@x.in", "password": made_up})
    assert login.status_code == 200
    wallet = client.get("/api/wallet", headers=make_headers(login.json()["token"])).json()
    assert wallet["balance"] == 50000


def test_wrong_password_is_rejected(client):
    register(client, "Asha")
    reply = client.post("/api/auth/login", json={"email": "asha@test.in", "password": "wrong-password"})
    assert reply.status_code == 401


def test_too_many_wrong_passwords_are_blocked(client):
    register(client, "Asha")
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "asha@test.in", "password": "wrong-password"})
    reply = client.post("/api/auth/login", json={"email": "asha@test.in", "password": "secret123"})
    assert reply.status_code == 429


def test_nobody_can_register_as_admin(client, monkeypatch):
    from app import config

    monkeypatch.setattr(config, "ALLOW_SELF_REGISTER", True)
    reply = client.post(
        "/api/auth/register", json={"name": "Evil", "email": "evil@test.in", "password": "secret123", "role": "ADMIN"}
    )
    assert reply.status_code == 422


def test_pages_need_login(client):
    assert client.get("/api/portfolio").status_code == 401


def test_student_cannot_use_admin_pages(client):
    student = register(client, "Asha")
    assert client.get("/api/admin/users", headers=student["headers"]).status_code == 403


def test_trader_cannot_trade(client):
    trader = register(client, "Tara", "TRADER")
    order = {"symbol": "TCS", "side": "BUY", "order_type": "MARKET", "quantity": 1}
    assert client.post("/api/orders", json=order, headers=trader["headers"]).status_code == 403


def test_disabled_user_cannot_log_in(client):
    student = register(client, "Asha")
    admin = admin_login(client)
    client.patch(f"/api/admin/users/{student['id']}/active", json={"is_active": False}, headers=admin)
    reply = client.post("/api/auth/login", json={"email": "asha@test.in", "password": "secret123"})
    assert reply.status_code == 403
    # the old token stops working too
    assert client.get("/api/auth/me", headers=student["headers"]).status_code == 401
