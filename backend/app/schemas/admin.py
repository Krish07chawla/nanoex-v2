"""Shapes of data for admin actions."""

from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class MoneyIn(BaseModel):
    """Send (CREDIT) or take back (DEBIT) virtual money."""

    kind: Literal["CREDIT", "DEBIT"] = "CREDIT"
    amount: float = Field(gt=0, le=10000000)
    note: str = Field(default="", max_length=200)
    user_ids: list[int] = []  # pick students ...
    all_students: bool = False  # ... or everyone


class ActiveIn(BaseModel):
    is_active: bool


class ApproveIn(BaseModel):
    is_approved: bool = True


class NewUserIn(BaseModel):
    """The admin creates an account (for example a whole class of students)."""

    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=6, max_length=72)
    role: Literal["STUDENT", "TRADER"] = "STUDENT"
    starting_cash: float = Field(default=0, ge=0, le=10000000)


class ResetPasswordIn(BaseModel):
    new_password: str = Field(min_length=6, max_length=72)


class BulkRow(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str | None = Field(default=None, min_length=6, max_length=72)  # empty: one is made up


class BulkUsersIn(BaseModel):
    """Create many accounts at once (for example a whole class of students)."""

    role: Literal["STUDENT", "TRADER"] = "STUDENT"
    starting_cash: float = Field(default=0, ge=0, le=10000000)
    rows: list[BulkRow] = Field(min_length=1, max_length=300)
