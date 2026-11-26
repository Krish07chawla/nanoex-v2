"""App settings. Values come from environment variables (or a .env file)."""

import os

from dotenv import load_dotenv

load_dotenv()


def _flag(name: str, default: str) -> bool:
    return os.getenv(name, default).strip().lower() in ("1", "true", "yes", "on")


# Database
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./nanoex.db")

# Login tokens
JWT_SECRET = os.getenv("JWT_SECRET", "development-only-secret-change-it-in-production")
JWT_HOURS = int(os.getenv("JWT_HOURS", "8"))
WS_TICKET_SECONDS = int(os.getenv("WS_TICKET_SECONDS", "60"))  # one-time ticket for the live socket

# Login protection: this many wrong passwords inside the window blocks login for a while
LOGIN_MAX_TRIES = int(os.getenv("LOGIN_MAX_TRIES", "5"))
LOGIN_WINDOW_SECONDS = int(os.getenv("LOGIN_WINDOW_SECONDS", "300"))

# First admin account
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@nanoex.in")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "ChangeMe123")

# Who can create accounts. false (default): ONLY the admin creates student and
# trader accounts; the public sign-up page is switched off.
ALLOW_SELF_REGISTER = _flag("ALLOW_SELF_REGISTER", "false")

# Only used when self sign-up is on: new traders wait for the admin's approval
REQUIRE_TRADER_APPROVAL = _flag("REQUIRE_TRADER_APPROVAL", "true")

# Price feed
MARKET_PROVIDER = os.getenv("MARKET_PROVIDER", "yahoo")  # "yahoo" or "demo"
START_FEED = _flag("START_FEED", "true")
FEED_SECONDS = float(os.getenv("FEED_SECONDS", "3"))  # how often we broadcast
YAHOO_SECONDS = float(os.getenv("YAHOO_SECONDS", "20"))  # how often we ask Yahoo

# "always": students can trade any time (good for demos and the simulated feed).
# "market": outside NSE hours, orders are queued as AMO (after-market orders)
#           and are executed when the market opens.
TRADING_HOURS = os.getenv("TRADING_HOURS", "always").strip().lower()

# How often (minutes) the equity curve of every student is saved
SNAPSHOT_MINUTES = int(os.getenv("SNAPSHOT_MINUTES", "15"))

# AI advisor (Grok from xAI)
XAI_API_KEY = os.getenv("XAI_API_KEY", "")
XAI_MODEL = os.getenv("XAI_MODEL", "grok-4")
XAI_BASE_URL = os.getenv("XAI_BASE_URL", "https://api.x.ai/v1")
ADVISOR_PER_HOUR = int(os.getenv("ADVISOR_PER_HOUR", "20"))  # AI requests per student per hour

# Trading rules
BROKERAGE_RATE = 0.0003  # 0.03% of trade value ...
BROKERAGE_MAX = 20.0  # ... but never more than Rs 20 per order
