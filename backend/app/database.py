"""Database connection. SQLite by default, PostgreSQL if DATABASE_URL says so."""

import logging

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app import config

log = logging.getLogger("database")

# Some hosts give "postgres://..." or "postgresql://...". We always use the
# psycopg (version 3) driver, so we say so explicitly in the address.
url = config.DATABASE_URL
for prefix in ("postgres://", "postgresql://"):
    if url.startswith(prefix):
        url = "postgresql+psycopg://" + url[len(prefix):]

if url.startswith("sqlite"):
    engine = create_engine(url, connect_args={"check_same_thread": False})
else:
    # pre_ping drops dead connections (free databases close idle ones)
    engine = create_engine(url, pool_pre_ping=True, pool_size=5, max_overflow=5, pool_recycle=300)

SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    """All database tables inherit from this class."""


def get_db():
    """Give each request its own database session and close it afterwards."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def upgrade_schema():
    """Create missing tables, then add any new columns to tables that already exist.

    This is a small, safe "migration": it only ADDS things, never drops or changes
    them, so an older NanoEX database keeps all of its data after an update.
    """
    import app.models  # noqa: F401  (registers every table)

    Base.metadata.create_all(engine)
    inspector = inspect(engine)
    with engine.begin() as connection:
        for table in Base.metadata.sorted_tables:
            columns = {column["name"]: column for column in inspector.get_columns(table.name)}
            existing = set(columns)
            for column in table.columns:
                if column.name in existing:
                    _widen_text_column(connection, table.name, column, columns[column.name])
                    continue
                column_type = column.type.compile(dialect=engine.dialect)
                ddl = f'ALTER TABLE {table.name} ADD COLUMN "{column.name}" {column_type}'
                if column.server_default is not None:
                    default = column.server_default.arg
                    default_sql = default.compile(dialect=engine.dialect) if hasattr(default, "compile") else default
                    ddl += f" DEFAULT {default_sql}"
                log.info("Adding column %s.%s", table.name, column.name)
                connection.execute(text(ddl))


def _widen_text_column(connection, table_name: str, column, current: dict):
    """Make a text column longer if the new version needs more characters.
    (SQLite does not enforce lengths, so this matters for PostgreSQL only.)"""
    wanted = getattr(column.type, "length", None)
    have = getattr(current["type"], "length", None)
    if engine.dialect.name != "postgresql" or not wanted or not have or have >= wanted:
        return
    log.info("Widening %s.%s to %s characters", table_name, column.name, wanted)
    connection.execute(text(f'ALTER TABLE {table_name} ALTER COLUMN "{column.name}" TYPE VARCHAR({wanted})'))
