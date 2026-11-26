"""Admin tools: send or take back virtual money, and overview of accounts."""

from sqlalchemy.orm import Session

from app.core import constants as c
from app.core.clock import utcnow
from app.core.security import hash_password
from app.models import ClassSession, Order, User, WalletTransaction
from app.services import wallet_service
from app.services import audit_service, trading_service
from app.services.wallet_service import change_balance


class AdminError(Exception):
    """A normal "you cannot do that" problem. The message is shown to the user."""


def move_money(db: Session, admin: User, data) -> int:
    """Credit or debit virtual money for chosen students. Returns how many students."""
    if data.all_students:
        students = db.query(User).filter_by(role=c.STUDENT, is_active=True).all()
    else:
        students = db.query(User).filter(User.id.in_(data.user_ids), User.role == c.STUDENT).all()
    if not students:
        raise AdminError("No students selected")

    sign = 1 if data.kind == "CREDIT" else -1
    kind = c.ADMIN_CREDIT if data.kind == "CREDIT" else c.ADMIN_DEBIT
    try:
        for student in students:
            change_balance(db, student.id, sign * data.amount, kind, data.note or kind.title(), admin.id)
            audit_service.log_action(
                db, admin.id, kind, student.id, f"{data.kind} Rs {data.amount} for {student.email}. {data.note}"
            )
    except ValueError:
        db.rollback()
        raise AdminError(f"{student.name} does not have enough cash to take back") from None
    db.commit()
    return len(students)


def user_overview(db: Session, user: User) -> dict:
    """One row for the admin users table."""
    row = {
        "id": user.id, "name": user.name, "email": user.email, "role": user.role, "is_active": user.is_active,
        "is_approved": user.is_approved,
        "created_at": user.created_at.isoformat() + "Z" if user.created_at else None,
        "last_login_at": user.last_login_at.isoformat() + "Z" if user.last_login_at else None,
    }
    if user.role == c.STUDENT:
        portfolio = trading_service.get_portfolio(db, user.id)
        row.update(
            cash=portfolio["cash"],
            holdings_value=portfolio["holdings_value"],
            total_value=portfolio["total_value"],
            capital=portfolio["capital"],
            total_pnl=portfolio["total_pnl"],
        )
    return row


def leaderboard(db: Session, user_ids: list[int] | None = None) -> list[dict]:
    """Students ranked by percentage return on the money they were given.

    Pass user_ids to rank only some students (for example the members of one class).
    """
    query = db.query(User).filter_by(role=c.STUDENT, is_active=True)
    if user_ids is not None:
        query = query.filter(User.id.in_(user_ids or [-1]))
    rows = []
    for student in query.all():
        portfolio = trading_service.get_portfolio(db, student.id)
        if portfolio["capital"] > 0:
            summary = trading_service.get_trade_summary(db, student.id)
            closed = summary["closed_trades"]
            rows.append(
                {
                    "user_id": student.id,
                    "name": student.name,
                    "total_value": portfolio["total_value"],
                    "return_pct": portfolio["total_pnl_pct"],
                    "pnl": portfolio["total_pnl"],
                    "trades": summary["total_trades"],
                    "win_rate": round(summary["wins"] / closed * 100, 1) if closed else 0.0,
                }
            )
    rows.sort(key=lambda row: -row["return_pct"])
    for position, row in enumerate(rows, start=1):
        row["rank"] = position
    return rows


def create_user(db: Session, admin: User, data) -> User:
    email = data.email.lower()
    if db.query(User).filter_by(email=email).first():
        raise AdminError("That email is already registered")
    user = User(name=data.name.strip(), email=email, password_hash=hash_password(data.password), role=data.role,
                is_approved=True)
    db.add(user)
    db.flush()
    wallet_service.get_wallet(db, user.id)
    if data.role == c.STUDENT and data.starting_cash > 0:
        change_balance(db, user.id, data.starting_cash, c.ADMIN_CREDIT, "Starting money", admin.id)
    audit_service.log_action(db, admin.id, "CREATE_USER", user.id, f"{data.role} {email}")
    db.commit()
    return user


def make_password() -> str:
    """A readable temporary password like 'Kite-4821-Mint'."""
    import secrets

    words = ["Kite", "Mint", "Bull", "Nifty", "Lotus", "Tiger", "Delta", "Pearl", "River", "Cedar", "Orbit", "Spark"]
    return f"{secrets.choice(words)}-{secrets.randbelow(9000) + 1000}-{secrets.choice(words)}"


def create_many(db: Session, admin: User, data) -> dict:
    """Create several accounts. Rows with a problem are skipped and reported."""
    from types import SimpleNamespace

    created, skipped = [], []
    seen = set()
    for row in data.rows:
        email = row.email.lower()
        if email in seen or db.query(User).filter_by(email=email).first():
            skipped.append({"email": email, "reason": "Email already registered"})
            continue
        seen.add(email)
        password = row.password or make_password()
        one = SimpleNamespace(name=row.name, email=email, password=password, role=data.role,
                              starting_cash=data.starting_cash)
        user = create_user(db, admin, one)
        created.append({"id": user.id, "name": user.name, "email": user.email, "password": password, "role": user.role})
    return {"created": created, "skipped": skipped}


def platform_stats(db: Session) -> dict:
    """Numbers for the admin dashboard."""
    from sqlalchemy import func

    today_start = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    users = db.query(User).all()
    by_role = {role: sum(1 for u in users if u.role == role) for role in (c.ADMIN, c.TRADER, c.STUDENT)}
    issued = db.query(func.sum(WalletTransaction.amount)).filter(
        WalletTransaction.kind.in_([c.ADMIN_CREDIT, c.ADMIN_DEBIT])).scalar() or 0.0
    filled = db.query(Order).filter_by(status=c.FILLED)
    trades_today = filled.filter(Order.filled_at >= today_start).count()
    volume_today = sum((o.fill_price or 0) * o.quantity for o in filled.filter(Order.filled_at >= today_start).all())
    # trades per day for the last 14 days
    since = today_start.replace() - __import__("datetime").timedelta(days=13)
    daily = {}
    for order in filled.filter(Order.filled_at >= since).all():
        key = order.filled_at.date().isoformat()
        daily[key] = daily.get(key, 0) + 1
    days = []
    for i in range(14):
        day = (since + __import__("datetime").timedelta(days=i)).date().isoformat()
        days.append({"day": day, "trades": daily.get(day, 0)})
    return {
        "users": len(users),
        "students": by_role[c.STUDENT],
        "traders": by_role[c.TRADER],
        "pending_traders": sum(1 for u in users if u.role == c.TRADER and not u.is_approved),
        "disabled": sum(1 for u in users if not u.is_active),
        "money_issued": round(issued, 2),
        "total_trades": filled.count(),
        "trades_today": trades_today,
        "volume_today": round(volume_today, 2),
        "live_classes": db.query(ClassSession).filter_by(status=c.LIVE).count(),
        "classes": db.query(ClassSession).count(),
        "daily_trades": days,
    }
