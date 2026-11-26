"""Importing every model here makes sure all tables are created."""

from app.models.classroom import (  # noqa: F401
    ClassDrawing,
    ClassMember,
    ClassNote,
    ClassQuestion,
    ClassQuiz,
    ClassSession,
    PriceTick,
    QuizAnswer,
    StudentNote,
)
from app.models.trading import (  # noqa: F401
    AiSuggestion,
    Holding,
    Order,
    PriceAlert,
    WatchlistItem,
)
from app.models.user import (  # noqa: F401
    AuditLog,
    LoginAttempt,
    PortfolioSnapshot,
    User,
    Wallet,
    WalletTransaction,
)
