"""AI advisor: ask for trade ideas, and see earlier ideas."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import constants as c
from app.core.security import require_roles
from app.database import get_db
from app.models import AiSuggestion, User
from app.services import advisor_service

router = APIRouter(prefix="/advisor", tags=["advisor"])


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    history: list[dict] = []


def limited(user: User):
    try:
        advisor_service.check_rate_limit(user.id)
    except advisor_service.AdvisorError as error:
        raise HTTPException(429, str(error)) from None


@router.post("/suggestions")
def new_suggestions(user: User = Depends(require_roles(c.STUDENT)), db: Session = Depends(get_db)):
    limited(user)
    return advisor_service.get_suggestions(db, user)


@router.post("/chat")
def chat(data: ChatIn, user: User = Depends(require_roles(c.STUDENT)), db: Session = Depends(get_db)):
    limited(user)
    return advisor_service.chat(db, user, data.message, data.history)


@router.get("/scorecard")
def scorecard(user: User = Depends(require_roles(c.STUDENT)), db: Session = Depends(get_db)):
    return advisor_service.scorecard(db, user)


@router.get("/suggestions")
def old_suggestions(user: User = Depends(require_roles(c.STUDENT)), db: Session = Depends(get_db)):
    rows = db.query(AiSuggestion).filter_by(user_id=user.id).order_by(AiSuggestion.id.desc()).limit(20).all()
    return [
        {
            "id": r.id, "symbol": r.symbol, "side": r.side, "quantity": r.quantity, "stop_loss": r.stop_loss,
            "outlook": r.outlook, "reason": r.reason, "confidence": r.confidence, "source": r.source, "price_at_idea": r.price_at_idea,
            "created_at": r.created_at.isoformat() + "Z",
        }
        for r in rows
    ]
