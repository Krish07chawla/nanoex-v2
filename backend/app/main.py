"""Starts the app: creates tables, the first admin, the price loop and the routes."""

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app import config
from app.core import constants as c
from app.core.security import hash_password
from app.database import SessionLocal, upgrade_schema
from app.models import User
from app.routes import admin, advisor, auth, classes, market, trading, ws
from app.services import wallet_service
from app.market.feed import feed
from app.services.tick_service import run_feed_loop

logging.basicConfig(level=logging.INFO)

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"  # the built website


def create_first_admin():
    """Make the admin account from .env if it does not exist yet."""
    with SessionLocal() as db:
        if not db.query(User).filter_by(email=config.ADMIN_EMAIL.lower()).first():
            admin_user = User(
                name="Admin",
                email=config.ADMIN_EMAIL.lower(),
                password_hash=hash_password(config.ADMIN_PASSWORD),
                role=c.ADMIN,
            )
            db.add(admin_user)
            db.flush()
            wallet_service.get_wallet(db, admin_user.id)
            db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    upgrade_schema()
    create_first_admin()
    if os.getenv("SEED_DEMO", "false").lower() == "true":
        from app.seed_demo import seed

        seed()
    task = asyncio.create_task(run_feed_loop()) if config.START_FEED else None
    yield
    if task:
        task.cancel()


VERSION = "2.0.0"

app = FastAPI(title="NanoEX", version=VERSION, lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1000)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """Basic browser protections on every response."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith("/assets/"):
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"  # file names change on every build
    return response

for module in (auth, market, trading, advisor, classes, admin):
    app.include_router(module.router, prefix="/api")
app.include_router(ws.router)


@app.get("/api/health")
def health():
    """Used by Render to check the app is alive. Also checks the database."""
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
        database = "ok"
    except Exception:
        database = "error"
    body = {"status": "ok" if database == "ok" else "degraded", "version": VERSION, "database": database,
            "feed": feed.source}
    return JSONResponse(body, status_code=200 if database == "ok" else 503)


# If the website was built (static folder exists), serve it from this same app.
if STATIC_DIR.exists():
    app.mount("/assets", StaticFiles(directory=STATIC_DIR / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def website(path: str):
        file = STATIC_DIR / path
        if path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        if path and file.is_file() and STATIC_DIR in file.resolve().parents:
            return FileResponse(file)
        return FileResponse(STATIC_DIR / "index.html")
