"""Shapes of data for orders, watchlist and alerts."""

from typing import Literal

from pydantic import BaseModel, Field


class OrderIn(BaseModel):
    symbol: str
    side: Literal["BUY", "SELL"]
    order_type: Literal["MARKET", "LIMIT", "STOP_LOSS", "TRAILING_STOP"] = "MARKET"
    quantity: int = Field(gt=0, le=100000)
    limit_price: float | None = Field(default=None, gt=0)  # limit or stop price
    source: Literal["MANUAL", "AI"] = "MANUAL"
    amo: bool = False  # after-market order: wait until the market opens
    target_price: float | None = Field(default=None, gt=0)  # bracket: take profit
    stop_price: float | None = Field(default=None, gt=0)  # bracket: stop-loss
    trail_pct: float | None = Field(default=None, ge=0.1, le=20)  # trailing stop percent


class OrderEdit(BaseModel):
    quantity: int | None = Field(default=None, gt=0, le=100000)
    limit_price: float | None = Field(default=None, gt=0)


class SymbolIn(BaseModel):
    symbol: str


class AlertIn(BaseModel):
    symbol: str
    direction: Literal["ABOVE", "BELOW"]
    price: float = Field(gt=0)


def iso(moment) -> str | None:
    return moment.isoformat() + "Z" if moment else None


def order_to_dict(order) -> dict:
    return {
        "id": order.id,
        "symbol": order.symbol,
        "side": order.side,
        "order_type": order.order_type,
        "quantity": order.quantity,
        "limit_price": order.limit_price,
        "status": order.status,
        "fill_price": order.fill_price,
        "charges": order.charges,
        "realized_pnl": order.realized_pnl,
        "reject_reason": order.reject_reason,
        "source": order.source,
        "amo": bool(order.amo),
        "target_price": order.target_price,
        "stop_price": order.stop_price,
        "parent_id": order.parent_id,
        "trail_pct": order.trail_pct,
        "review": order.review,
        "created_at": iso(order.created_at),
        "filled_at": iso(order.filled_at),
    }
