"""Trading journal: performance numbers and the equity curve for one student."""

import time

from sqlalchemy.orm import Session

from app import config
from app.core import constants as c
from app.core.clock import utcnow
from app.models import Order, PortfolioSnapshot, User
from app.services import trading_service
from app.services.wallet_service import total_capital

_last_snapshot = 0.0


def iso(moment) -> str | None:
    return moment.isoformat() + "Z" if moment else None


def max_drawdown(values: list[float]) -> tuple[float, float]:
    """Biggest fall from a peak, in rupees and percent."""
    peak = None
    worst, worst_pct = 0.0, 0.0
    for value in values:
        peak = value if peak is None else max(peak, value)
        fall = peak - value
        if fall > worst:
            worst = fall
            worst_pct = fall / peak * 100 if peak else 0.0
    return round(worst, 2), round(worst_pct, 2)


def build_journal(db: Session, user_id: int) -> dict:
    closed = (
        db.query(Order).filter_by(user_id=user_id, status=c.FILLED, side=c.SELL)
        .order_by(Order.filled_at, Order.id).all()
    )
    filled = db.query(Order).filter_by(user_id=user_id, status=c.FILLED).all()
    wins = [o.realized_pnl for o in closed if o.realized_pnl > 0]
    losses = [o.realized_pnl for o in closed if o.realized_pnl <= 0]
    gross_win, gross_loss = sum(wins), abs(sum(losses))

    # streaks of wins and losses in order
    best_streak = current = 0
    for order in closed:
        current = current + 1 if order.realized_pnl > 0 else 0
        best_streak = max(best_streak, current)

    by_symbol: dict[str, dict] = {}
    by_day: dict[str, float] = {}
    for order in closed:
        row = by_symbol.setdefault(order.symbol, {"symbol": order.symbol, "pnl": 0.0, "trades": 0, "wins": 0})
        row["pnl"] = round(row["pnl"] + order.realized_pnl, 2)
        row["trades"] += 1
        row["wins"] += 1 if order.realized_pnl > 0 else 0
        day = order.filled_at.date().isoformat()
        by_day[day] = round(by_day.get(day, 0.0) + order.realized_pnl, 2)

    capital = total_capital(db, user_id)
    portfolio = trading_service.get_portfolio(db, user_id)
    snapshots = (
        db.query(PortfolioSnapshot).filter_by(user_id=user_id)
        .order_by(PortfolioSnapshot.created_at.desc()).limit(500).all()
    )
    curve = [{"time": iso(s.created_at), "value": round(s.total_value, 2)} for s in reversed(snapshots)]
    if not curve and closed:  # no snapshots yet: build it from closed trades
        running = capital
        for order in closed:
            running += order.realized_pnl
            curve.append({"time": iso(order.filled_at), "value": round(running, 2)})
    curve.append({"time": iso(utcnow()), "value": portfolio["total_value"]})
    drawdown, drawdown_pct = max_drawdown([point["value"] for point in curve])

    reviews = [
        {"order_id": o.id, "symbol": o.symbol, "pnl": o.realized_pnl, "time": iso(o.filled_at), "review": o.review}
        for o in reversed(closed[-15:]) if o.review
    ]
    count = len(closed)
    return {
        "capital": capital,
        "total_value": portfolio["total_value"],
        "total_pnl": portfolio["total_pnl"],
        "total_pnl_pct": portfolio["total_pnl_pct"],
        "realized_pnl": portfolio["realized_pnl"],
        "unrealized_pnl": portfolio["unrealized_pnl"],
        "closed_trades": count,
        "total_orders": len(filled),
        "win_rate": round(len(wins) / count * 100, 1) if count else 0.0,
        "average_win": round(gross_win / len(wins), 2) if wins else 0.0,
        "average_loss": round(-gross_loss / len(losses), 2) if losses else 0.0,
        "profit_factor": round(gross_win / gross_loss, 2) if gross_loss else (None if not wins else 999.0),
        "expectancy": round((gross_win - gross_loss) / count, 2) if count else 0.0,
        "best_trade": round(max(wins), 2) if wins else 0.0,
        "worst_trade": round(min(losses), 2) if losses else 0.0,
        "best_win_streak": best_streak,
        "total_charges": round(sum(o.charges or 0 for o in filled), 2),
        "max_drawdown": drawdown,
        "max_drawdown_pct": drawdown_pct,
        "equity_curve": curve,
        "by_symbol": sorted(by_symbol.values(), key=lambda r: -r["pnl"]),
        "by_day": [{"day": d, "pnl": v} for d, v in sorted(by_day.items())],
        "reviews": reviews,
    }


def save_snapshots(db: Session, force: bool = False):
    """Every SNAPSHOT_MINUTES, save each funded student's account value."""
    global _last_snapshot
    if not force and time.time() - _last_snapshot < config.SNAPSHOT_MINUTES * 60:
        return
    _last_snapshot = time.time()
    for student in db.query(User).filter_by(role=c.STUDENT, is_active=True).all():
        if total_capital(db, student.id) <= 0:
            continue
        portfolio = trading_service.get_portfolio(db, student.id)
        db.add(PortfolioSnapshot(user_id=student.id, total_value=portfolio["total_value"], cash=portfolio["cash"]))
    db.commit()
