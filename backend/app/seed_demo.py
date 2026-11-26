"""Optional: makes a demo trader and two demo students with virtual money.

Run from the backend folder:   python -m app.seed_demo
On Render: set SEED_DEMO=true once and the app does it at start-up.
"""

from app.core import constants as c
from app.core.security import hash_password
from app.database import SessionLocal, upgrade_schema
from app.models import User
from app.services import wallet_service

DEMO_PASSWORD = "Demo1234"
DEMO_USERS = [
    ("Demo Trader", "trader@demo.in", c.TRADER),
    ("Demo Student One", "student1@demo.in", c.STUDENT),
    ("Demo Student Two", "student2@demo.in", c.STUDENT),
]


def seed():
    with SessionLocal() as db:
        for name, email, role in DEMO_USERS:
            if db.query(User).filter_by(email=email).first():
                continue
            user = User(name=name, email=email, password_hash=hash_password(DEMO_PASSWORD), role=role, is_approved=True)
            db.add(user)
            db.flush()
            wallet_service.get_wallet(db, user.id)
            if role == c.STUDENT:
                wallet_service.change_balance(db, user.id, 100000, c.ADMIN_CREDIT, "Demo starting money")
        db.commit()


def main():
    upgrade_schema()
    seed()
    print(f"Demo users ready. Password for all: {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
