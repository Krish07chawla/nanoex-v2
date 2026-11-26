"""Shapes of data for live classes."""

from typing import Literal

from pydantic import BaseModel, Field


class ClassIn(BaseModel):
    title: str = Field(min_length=3, max_length=150)
    symbols: list[str] = Field(min_length=1, max_length=6)


class JoinIn(BaseModel):
    code: str = Field(min_length=6, max_length=6)


class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    symbol: str | None = None
    kind: Literal["NOTE", "BUY_IDEA", "SELL_IDEA"] = "NOTE"


class TextIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


class QuizIn(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    options: list[str] = Field(min_length=2, max_length=4)
    correct_index: int = Field(ge=0, le=3)


class QuizAnswerIn(BaseModel):
    choice: int = Field(ge=0, le=3)


class DrawingIn(BaseModel):
    symbol: str
    price: float = Field(gt=0)
    label: str = Field(default="", max_length=40)
    color: str = Field(default="#f59e0b", pattern=r"^#[0-9a-fA-F]{6}$")
