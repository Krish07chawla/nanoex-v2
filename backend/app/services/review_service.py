"""Coaching note for every closed trade.

When a SELL fills, we look at how the trade was handled (result, holding time,
stop-loss use, position size, where the exit was in the day's range) and write
a few short, practical lines. No AI call is needed, so it is instant and free.
"""

from sqlalchemy.orm import Session

from app.core import constants as c
from app.core.clock import utcnow
from app.market.feed import feed
from app.models import Holding, Order
from app.services.wallet_service import total_capital


def _duration_text(seconds: float) -> str:
    if seconds < 3600:
        return f"{max(1, int(seconds // 60))} min"
    if seconds < 86400:
        return f"{seconds / 3600:.1f} hours"
    return f"{seconds / 86400:.1f} days"


def review_closed_trade(db: Session, order: Order, holding: Holding, price: float) -> str:
    lines = []
    pnl_pct = (price - holding.avg_price) / holding.avg_price * 100 if holding.avg_price else 0.0
    result = "profit" if pnl_pct > 0 else "loss"
    lines.append(f"Result: {pnl_pct:+.2f}% {result} on {order.quantity} {order.symbol} "
                 f"(bought at Rs {holding.avg_price}, sold at Rs {price}).")

    if holding.opened_at:
        held = (utcnow() - holding.opened_at).total_seconds()
        lines.append(f"Held for {_duration_text(held)}.")

    protected = order.order_type in (c.STOP_LOSS, c.TRAILING_STOP) or order.parent_id is not None
    if not protected:
        protected = db.query(Order).filter(
            Order.user_id == order.user_id, Order.symbol == order.symbol, Order.id != order.id,
            Order.order_type.in_([c.STOP_LOSS, c.TRAILING_STOP]),
        ).first() is not None
    if order.order_type == c.STOP_LOSS:
        lines.append("Your stop-loss closed this trade. Taking a small planned loss is good discipline.")
    elif order.order_type == c.TRAILING_STOP:
        lines.append("Your trailing stop locked in the move. Nice way to let profits run.")
    elif order.source == "BRACKET" and order.order_type == c.LIMIT:
        lines.append("Your bracket target was hit. Planning the exit before entry is a pro habit.")
    elif not protected and pnl_pct < -2:
        lines.append("Tip: this loss had no stop-loss. Next time add a stop when you buy (bracket order).")
    elif not protected:
        lines.append("Tip: you traded without a stop-loss. Decide your exit before you enter.")

    capital = total_capital(db, order.user_id)
    if capital > 0:
        size_pct = holding.avg_price * order.quantity / capital * 100
        if size_pct > 25:
            lines.append(f"Position size was {size_pct:.0f}% of your capital. Most traders risk far less on one stock.")
        elif size_pct < 2:
            lines.append(f"Position size was small ({size_pct:.1f}% of capital), so the risk was well controlled.")

    quote = feed.latest.get(order.symbol, {})
    high, low = quote.get("high"), quote.get("low")
    if high and low and high > low:
        place = (price - low) / (high - low)
        if place >= 0.8:
            lines.append("You sold near the day's high. Good exit timing.")
        elif place <= 0.2:
            lines.append("You sold near the day's low. Selling into weakness often gives a worse price.")
    return "\n".join(lines)
