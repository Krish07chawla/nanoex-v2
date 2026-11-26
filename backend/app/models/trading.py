"""Tables for trading: orders, holdings, watchlist, price alerts, AI ideas."""

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text, false

from app.core.clock import utcnow
from app.database import Base


class Order(Base):
    """One buy/sell order. A filled order is also the trade record."""

    __tablename__ = "orders"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    symbol = Column(String(20), nullable=False)
    side = Column(String(4), nullable=False)  # BUY or SELL
    order_type = Column(String(15), nullable=False)  # MARKET, LIMIT, STOP_LOSS, TRAILING_STOP
    quantity = Column(Integer, nullable=False)
    limit_price = Column(Float, nullable=True)  # limit price or stop trigger price
    status = Column(String(10), default="PENDING", index=True)
    fill_price = Column(Float, nullable=True)
    charges = Column(Float, default=0.0)
    realized_pnl = Column(Float, default=0.0)  # profit made when a SELL is filled
    reject_reason = Column(String(100), default="")
    source = Column(String(10), default="MANUAL")  # MANUAL, AI or BRACKET
    created_at = Column(DateTime, default=utcnow)
    filled_at = Column(DateTime, nullable=True)

    # After-market order: waits until the market opens, then works like a normal order
    amo = Column(Boolean, default=False, server_default=false(), nullable=False)
    # Bracket order: after the BUY fills, a target (limit sell) and a stop-loss are placed.
    target_price = Column(Float, nullable=True)
    stop_price = Column(Float, nullable=True)
    parent_id = Column(Integer, nullable=True, index=True)  # the BUY that created this exit
    # Trailing stop-loss: the trigger follows the highest price by this many percent
    trail_pct = Column(Float, nullable=True)
    peak_price = Column(Float, nullable=True)
    # Short coaching note written when a SELL closes a trade
    review = Column(Text, nullable=True)


class Holding(Base):
    """Shares a user currently owns."""

    __tablename__ = "holdings"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    symbol = Column(String(20), nullable=False)
    quantity = Column(Integer, nullable=False)
    avg_price = Column(Float, nullable=False)
    opened_at = Column(DateTime, nullable=True, default=utcnow)


class WatchlistItem(Base):
    __tablename__ = "watchlist_items"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    symbol = Column(String(20), nullable=False)


class PriceAlert(Base):
    __tablename__ = "price_alerts"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    symbol = Column(String(20), nullable=False)
    direction = Column(String(5), nullable=False)  # ABOVE or BELOW
    price = Column(Float, nullable=False)
    triggered = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow)


class AiSuggestion(Base):
    """A trade idea made by the AI advisor (or the rule-based backup)."""

    __tablename__ = "ai_suggestions"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    symbol = Column(String(20), nullable=False)
    side = Column(String(4), nullable=False)
    quantity = Column(Integer, nullable=False)
    stop_loss = Column(Float, nullable=True)
    outlook = Column(String(200), default="")
    reason = Column(Text, default="")
    confidence = Column(String(10), default="MEDIUM")
    source = Column(String(10), default="rules")  # "grok" or "rules"
    price_at_idea = Column(Float, nullable=True)  # lets us score the idea later
    created_at = Column(DateTime, default=utcnow)
