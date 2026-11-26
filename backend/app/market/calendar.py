"""NSE trading hours and holidays.

NSE equity trades Monday to Friday, 9:15 to 15:30 India time, except on the
holidays below (from the NSE 2026 holiday circular). Extra dates can be added
without a code change through the NSE_HOLIDAYS environment variable, e.g.
NSE_HOLIDAYS=2027-01-26,2027-03-22
"""

import os
from datetime import date, datetime, timedelta

from app.core.clock import utcnow

HOLIDAYS_2026 = {
    "2026-01-15": "Municipal Corporation Election (Maharashtra)",
    "2026-01-26": "Republic Day",
    "2026-03-03": "Holi",
    "2026-03-26": "Shri Ram Navami",
    "2026-03-31": "Shri Mahavir Jayanti",
    "2026-04-03": "Good Friday",
    "2026-04-14": "Dr. Baba Saheb Ambedkar Jayanti",
    "2026-05-01": "Maharashtra Day",
    "2026-05-28": "Bakri Id",
    "2026-06-26": "Muharram",
    "2026-09-14": "Ganesh Chaturthi",
    "2026-10-02": "Mahatma Gandhi Jayanti",
    "2026-10-20": "Dussehra",
    "2026-11-10": "Diwali Balipratipada",
    "2026-11-24": "Prakash Gurpurb Sri Guru Nanak Dev",
    "2026-12-25": "Christmas",
}

OPEN_MINUTE = 9 * 60 + 15
CLOSE_MINUTE = 15 * 60 + 30


def _extra_holidays() -> set[str]:
    raw = os.getenv("NSE_HOLIDAYS", "")
    return {item.strip() for item in raw.split(",") if item.strip()}


def now_ist() -> datetime:
    return utcnow() + timedelta(hours=5, minutes=30)


def holiday_name(day: date) -> str | None:
    key = day.isoformat()
    if key in HOLIDAYS_2026:
        return HOLIDAYS_2026[key]
    if key in _extra_holidays():
        return "Exchange holiday"
    return None


def is_trading_day(day: date) -> bool:
    return day.weekday() < 5 and holiday_name(day) is None


def is_market_open(moment: datetime | None = None) -> bool:
    moment = moment or now_ist()
    minutes = moment.hour * 60 + moment.minute
    return is_trading_day(moment.date()) and OPEN_MINUTE <= minutes <= CLOSE_MINUTE


def market_status(moment: datetime | None = None) -> dict:
    """Open/closed, the reason, and when the next session starts (IST)."""
    moment = moment or now_ist()
    if is_market_open(moment):
        return {"open": True, "reason": "Market is open", "next_open": None}
    reason = "Market is closed"
    name = holiday_name(moment.date())
    if name:
        reason = f"Holiday: {name}"
    elif moment.weekday() >= 5:
        reason = "Weekend"
    elif 9 * 60 <= moment.hour * 60 + moment.minute < OPEN_MINUTE:
        reason = "Pre-open session, trading starts at 9:15"
    # find the next trading day that has not started yet
    day = moment.date()
    if moment.hour * 60 + moment.minute >= OPEN_MINUTE:
        day += timedelta(days=1)
    while not is_trading_day(day):
        day += timedelta(days=1)
    return {"open": False, "reason": reason, "next_open": f"{day.isoformat()}T09:15:00+05:30"}
