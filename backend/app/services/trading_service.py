"""Trading: place, fill, change and cancel orders, and build the portfolio.

Rules that keep the virtual market fair:
* Waiting BUY orders set cash aside, waiting SELL orders set shares aside, so a
  student can never promise the same money or shares twice.
* After-market orders (AMO) wait until NSE opens, then work like normal orders.
* A bracket order is a BUY with a target and/or stop-loss. When the BUY fills,
  the exits are placed automatically; when one exit fills, the other is cancelled.
* A trailing stop-loss follows the highest price and sells if the price falls
  by the chosen percent from that high.
"""

from sqlalchemy.orm import Session

from app import config
from app.core import constants as c
from app.core.clock import utcnow
from app.market import calendar
from app.market.feed import feed
from app.market.universe import STOCKS
from app.models import Holding, Order, User
from app.services import review_service
from app.services.wallet_service import change_balance, get_wallet, total_capital


class TradingError(Exception):
    """A normal "you cannot do that" problem. The message is shown to the user."""


EXIT_TYPES = (c.STOP_LOSS, c.TRAILING_STOP)  # sell-only order types


# ---------- small helpers ----------


def calc_charges(trade_value: float) -> float:
    """Brokerage: 0.03% of the trade value, at most Rs 20."""
    return round(min(trade_value * config.BROKERAGE_RATE, config.BROKERAGE_MAX), 2)


def get_holding(db: Session, user_id: int, symbol: str) -> Holding | None:
    return db.query(Holding).filter_by(user_id=user_id, symbol=symbol).first()


def pending_orders(db: Session, user_id: int, exclude_id: int | None = None):
    query = db.query(Order).filter_by(user_id=user_id, status=c.PENDING)
    if exclude_id:
        query = query.filter(Order.id != exclude_id)
    return query.all()


def order_cost(quantity: int, price: float) -> float:
    value = quantity * price
    return round(value + calc_charges(value), 2)


def reserved_cash(db: Session, user_id: int, exclude_id: int | None = None) -> float:
    """Cash promised to waiting BUY orders."""
    total = 0.0
    for order in pending_orders(db, user_id, exclude_id):
        if order.side != c.BUY:
            continue
        # a waiting market order (AMO) may fill a little higher, keep 2% extra aside
        price = order.limit_price or (feed.price(order.symbol) or 0) * 1.02
        total += order_cost(order.quantity, price)
    return round(total, 2)


def available_cash(db: Session, user_id: int, exclude_id: int | None = None) -> float:
    return round(get_wallet(db, user_id).balance - reserved_cash(db, user_id, exclude_id), 2)


def reserved_shares(db: Session, user_id: int, symbol: str, exclude_id: int | None = None) -> int:
    """Shares promised to waiting SELL orders. The two exits of one bracket
    (target and stop) can never both fill, so they count once."""
    total = 0
    bracket_exits: dict[int, int] = {}
    for order in pending_orders(db, user_id, exclude_id):
        if order.side != c.SELL or order.symbol != symbol:
            continue
        if order.parent_id:
            bracket_exits[order.parent_id] = max(bracket_exits.get(order.parent_id, 0), order.quantity)
        else:
            total += order.quantity
    return total + sum(bracket_exits.values())


def available_shares(db: Session, user_id: int, symbol: str, exclude_id: int | None = None) -> int:
    holding = get_holding(db, user_id, symbol)
    owned = holding.quantity if holding else 0
    return owned - reserved_shares(db, user_id, symbol, exclude_id)


def trading_allowed_now() -> bool:
    return config.TRADING_HOURS != "market" or calendar.is_market_open()


def update_trailing(order: Order, price: float):
    """Move a trailing stop's trigger up when the price makes a new high."""
    if order.order_type != c.TRAILING_STOP or not order.trail_pct:
        return
    if order.peak_price is None or price > order.peak_price:
        order.peak_price = price
    order.limit_price = round(order.peak_price * (1 - order.trail_pct / 100), 2)


def should_fill(order: Order, price: float) -> bool:
    """Is the live price good enough to fill this order now?"""
    if order.order_type == c.MARKET:
        return True
    if order.order_type == c.LIMIT:
        if order.side == c.BUY:
            return price <= order.limit_price  # buy at the limit price or cheaper
        return price >= order.limit_price  # sell at the limit price or higher
    if order.order_type == c.TRAILING_STOP:
        update_trailing(order, price)
    # STOP_LOSS and TRAILING_STOP are sells that fire when the price falls to the trigger
    return price <= order.limit_price


# ---------- filling ----------


def fill_order(db: Session, order: Order, price: float):
    """Complete an order at the given price. Raises TradingError if impossible."""
    value = round(price * order.quantity, 2)
    charges = calc_charges(value)

    if order.side == c.BUY:
        note = f"Bought {order.quantity} {order.symbol} @ {price}"
        try:
            change_balance(db, order.user_id, -(value + charges), c.TRADE_BUY, note)
        except ValueError:
            raise TradingError("Not enough virtual cash") from None
        holding = get_holding(db, order.user_id, order.symbol)
        if holding:
            new_qty = holding.quantity + order.quantity
            holding.avg_price = round((holding.avg_price * holding.quantity + value) / new_qty, 2)
            holding.quantity = new_qty
        else:
            db.add(Holding(user_id=order.user_id, symbol=order.symbol, quantity=order.quantity, avg_price=price,
                           opened_at=utcnow()))
        order.realized_pnl = 0.0
    else:
        holding = get_holding(db, order.user_id, order.symbol)
        if holding is None or holding.quantity < order.quantity:
            raise TradingError("Not enough shares to sell")
        order.realized_pnl = round((price - holding.avg_price) * order.quantity - charges, 2)
        note = f"Sold {order.quantity} {order.symbol} @ {price}"
        change_balance(db, order.user_id, value - charges, c.TRADE_SELL, note)
        order.review = review_service.review_closed_trade(db, order, holding, price)
        holding.quantity -= order.quantity
        if holding.quantity == 0:
            db.delete(holding)

    order.status = c.FILLED
    order.fill_price = price
    order.charges = charges
    order.filled_at = utcnow()
    db.flush()

    if order.side == c.BUY and (order.target_price or order.stop_price):
        place_bracket_exits(db, order)
    if order.side == c.SELL:
        cancel_after_sell(db, order)


def place_bracket_exits(db: Session, parent: Order):
    """After a bracket BUY fills, place its target and stop-loss sells."""
    common = {"user_id": parent.user_id, "symbol": parent.symbol, "side": c.SELL, "quantity": parent.quantity,
              "source": "BRACKET", "parent_id": parent.id, "status": c.PENDING}
    if parent.target_price:
        db.add(Order(order_type=c.LIMIT, limit_price=parent.target_price, **common))
    if parent.stop_price:
        db.add(Order(order_type=c.STOP_LOSS, limit_price=parent.stop_price, **common))
    db.flush()


def cancel_after_sell(db: Session, sold: Order):
    """Cancel the other exit of a bracket, and any sell that no longer has shares."""
    if sold.parent_id:
        siblings = db.query(Order).filter_by(parent_id=sold.parent_id, status=c.PENDING).all()
        for sibling in siblings:
            if sibling.id != sold.id:
                sibling.status = c.CANCELLED
                sibling.reject_reason = "Other bracket exit filled"
    if get_holding(db, sold.user_id, sold.symbol) is None:
        leftovers = db.query(Order).filter_by(user_id=sold.user_id, symbol=sold.symbol, side=c.SELL,
                                              status=c.PENDING).all()
        for order in leftovers:
            order.status = c.CANCELLED
            order.reject_reason = "No shares left"


# ---------- placing and changing orders ----------


def _check_prices(data, price: float):
    order_type = data.order_type
    if order_type in (c.LIMIT, c.STOP_LOSS) and not data.limit_price:
        raise TradingError("Please enter a price for this order type")
    if order_type in EXIT_TYPES and data.side != c.SELL:
        raise TradingError("Stop-loss orders are only for selling")
    if order_type == c.TRAILING_STOP and not data.trail_pct:
        raise TradingError("Please enter the trailing percent")
    if order_type == c.STOP_LOSS and data.limit_price >= price:
        raise TradingError("A stop-loss trigger must be below the current price")
    if data.target_price or data.stop_price:
        if data.side != c.BUY or order_type not in (c.MARKET, c.LIMIT):
            raise TradingError("Target and stop-loss (bracket) can only be added to a BUY")
        entry = data.limit_price or price
        if data.target_price and data.target_price <= entry:
            raise TradingError("The target must be above the buy price")
        if data.stop_price and data.stop_price >= entry:
            raise TradingError("The stop-loss must be below the buy price")


def place_order(db: Session, user: User, data) -> Order:
    """Create an order. Market orders fill at once, others may wait."""
    if data.symbol not in STOCKS:
        raise TradingError("Unknown stock")
    price = feed.price(data.symbol)
    if price is None:
        raise TradingError("Live price is not ready yet, try again in a few seconds")
    _check_prices(data, price)
    amo = bool(getattr(data, "amo", False)) or not trading_allowed_now()

    if data.side == c.SELL:
        if available_shares(db, user.id, data.symbol) < data.quantity:
            raise TradingError("You do not own that many shares (some may be set aside for waiting orders)")
    else:
        needed = order_cost(data.quantity, data.limit_price or price)
        if available_cash(db, user.id) < needed:
            raise TradingError("Not enough virtual cash for this order")

    order = Order(
        user_id=user.id,
        symbol=data.symbol,
        side=data.side,
        order_type=data.order_type,
        quantity=data.quantity,
        limit_price=data.limit_price,
        source=data.source,
        status=c.PENDING,
        amo=amo,
        target_price=getattr(data, "target_price", None),
        stop_price=getattr(data, "stop_price", None),
        trail_pct=getattr(data, "trail_pct", None),
    )
    if order.order_type == c.TRAILING_STOP:
        update_trailing(order, price)
    db.add(order)
    try:
        if not amo and should_fill(order, price):
            fill_order(db, order, price)
    except TradingError:
        db.rollback()
        raise
    db.commit()
    return order


def _own_order(db: Session, user: User, order_id: int) -> Order:
    order = db.get(Order, order_id)
    if order is None or order.user_id != user.id:
        raise TradingError("Order not found")
    return order


def cancel_order(db: Session, user: User, order_id: int) -> Order:
    order = _own_order(db, user, order_id)
    if order.status != c.PENDING:
        raise TradingError("Only waiting orders can be cancelled")
    order.status = c.CANCELLED
    db.commit()
    return order


def edit_order(db: Session, user: User, order_id: int, quantity: int | None, limit_price: float | None) -> Order:
    """Change a waiting order. The same money and share checks as a new order apply."""
    order = _own_order(db, user, order_id)
    if order.status != c.PENDING:
        raise TradingError("Only waiting orders can be changed")
    if order.order_type == c.TRAILING_STOP and limit_price:
        raise TradingError("A trailing stop moves by itself; change its quantity or cancel it")
    new_qty = quantity or order.quantity
    new_price = limit_price or order.limit_price
    if order.side == c.SELL:
        if available_shares(db, user.id, order.symbol, exclude_id=order.id) < new_qty:
            raise TradingError("You do not own that many shares")
    else:
        price = new_price or feed.price(order.symbol) or 0
        if available_cash(db, user.id, exclude_id=order.id) < order_cost(new_qty, price):
            raise TradingError("Not enough virtual cash for this change")
    order.quantity = new_qty
    if limit_price:
        order.limit_price = limit_price
    db.commit()
    return order


def process_pending_orders(db: Session, prices: dict) -> list[dict]:
    """Called on every price update. Fills waiting orders whose price is reached."""
    events = []
    market_open = calendar.is_market_open()
    waiting = db.query(Order).filter_by(status=c.PENDING).order_by(Order.id).all()
    for order in waiting:
        if order.status != c.PENDING:  # cancelled earlier in this same loop
            continue
        if order.amo and not market_open:
            continue
        quote = prices.get(order.symbol)
        if quote is None or not should_fill(order, quote["price"]):
            continue
        try:
            fill_order(db, order, quote["price"])
            message = f"{order.order_type.replace('_', ' ')} {order.side} of {order.quantity} {order.symbol} filled at Rs {quote['price']}"
        except TradingError as error:
            order.status = c.REJECTED
            order.reject_reason = str(error)
            message = f"{order.order_type} {order.side} of {order.symbol} was rejected: {error}"
        events.append({"type": "order", "user_id": order.user_id, "message": message, "order_id": order.id})
    db.commit()
    return events


# ---------- portfolio ----------


def get_portfolio(db: Session, user_id: int) -> dict:
    """Cash, holdings with live value and profit, and totals."""
    cash = get_wallet(db, user_id).balance
    rows = []
    holdings_value = 0.0
    invested = 0.0
    day_pnl = 0.0
    for holding in db.query(Holding).filter_by(user_id=user_id).all():
        quote = feed.latest.get(holding.symbol, {})
        price = quote.get("price") or holding.avg_price
        prev_close = quote.get("prev_close") or price
        value = round(price * holding.quantity, 2)
        cost = round(holding.avg_price * holding.quantity, 2)
        rows.append(
            {
                "symbol": holding.symbol,
                "name": STOCKS[holding.symbol]["name"],
                "sector": STOCKS[holding.symbol]["sector"],
                "quantity": holding.quantity,
                "available": holding.quantity - reserved_shares(db, user_id, holding.symbol),
                "avg_price": holding.avg_price,
                "price": price,
                "value": value,
                "pnl": round(value - cost, 2),
                "pnl_pct": round((value - cost) / cost * 100, 2) if cost else 0.0,
                "day_change_pct": round((price - prev_close) / prev_close * 100, 2) if prev_close else 0.0,
            }
        )
        holdings_value += value
        invested += cost
        day_pnl += (price - prev_close) * holding.quantity

    capital = total_capital(db, user_id)
    total_value = round(cash + holdings_value, 2)
    realized = (
        db.query(Order).filter_by(user_id=user_id, status=c.FILLED, side=c.SELL).with_entities(Order.realized_pnl).all()
    )
    reserved = reserved_cash(db, user_id)
    return {
        "cash": round(cash, 2),
        "reserved_cash": reserved,
        "available_cash": round(cash - reserved, 2),
        "holdings_value": round(holdings_value, 2),
        "invested": round(invested, 2),
        "total_value": total_value,
        "capital": capital,
        "total_pnl": round(total_value - capital, 2),
        "total_pnl_pct": round((total_value - capital) / capital * 100, 2) if capital else 0.0,
        "realized_pnl": round(sum(r[0] or 0 for r in realized), 2),
        "unrealized_pnl": round(holdings_value - invested, 2),
        "day_pnl": round(day_pnl, 2),
        "holdings": rows,
    }


def get_trade_summary(db: Session, user_id: int) -> dict:
    """Short facts about the student's past trades (used by the AI advisor)."""
    sells = db.query(Order).filter_by(user_id=user_id, status=c.FILLED, side=c.SELL).all()
    wins = [o for o in sells if o.realized_pnl > 0]
    losses = [o for o in sells if o.realized_pnl <= 0]
    all_orders = db.query(Order).filter_by(user_id=user_id, status=c.FILLED).all()
    counts = {}
    for order in all_orders:
        counts[order.symbol] = counts.get(order.symbol, 0) + 1
    return {
        "total_trades": len(all_orders),
        "closed_trades": len(sells),
        "wins": len(wins),
        "losses": len(losses),
        "average_win": round(sum(o.realized_pnl for o in wins) / len(wins), 2) if wins else 0.0,
        "average_loss": round(sum(o.realized_pnl for o in losses) / len(losses), 2) if losses else 0.0,
        "most_traded": sorted(counts, key=counts.get, reverse=True)[:3],
    }
