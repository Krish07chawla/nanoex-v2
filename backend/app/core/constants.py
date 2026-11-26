"""Fixed names used across the project, so we do not mistype strings."""

# User roles
ADMIN = "ADMIN"
TRADER = "TRADER"
STUDENT = "STUDENT"

# Order sides and types
BUY = "BUY"
SELL = "SELL"
MARKET = "MARKET"
LIMIT = "LIMIT"
STOP_LOSS = "STOP_LOSS"
TRAILING_STOP = "TRAILING_STOP"

# Order status
PENDING = "PENDING"
FILLED = "FILLED"
CANCELLED = "CANCELLED"
REJECTED = "REJECTED"

# Wallet transaction kinds
ADMIN_CREDIT = "ADMIN_CREDIT"
ADMIN_DEBIT = "ADMIN_DEBIT"
TRADE_BUY = "TRADE_BUY"
TRADE_SELL = "TRADE_SELL"

# Class session status
SCHEDULED = "SCHEDULED"
LIVE = "LIVE"
ENDED = "ENDED"

# Quiz status
QUIZ_OPEN = "OPEN"
QUIZ_CLOSED = "CLOSED"

# Chart candle sizes the API accepts
INTERVALS = ("1m", "5m", "15m", "1h", "1d")
