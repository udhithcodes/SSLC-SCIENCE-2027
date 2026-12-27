from contextlib import contextmanager
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from .config import get_settings


class Base(DeclarativeBase):
    pass


def _build_engine():
    settings = get_settings()
    url = settings.resolved_database_url
    # Normalize postgres:// to postgresql+psycopg2:// for SQLAlchemy 2.0 (Neon / Supabase)
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)
    elif url.startswith("postgresql://") and "+psycopg2" not in url and "+asyncpg" not in url:
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)

    # Strip channel_binding=require if older libpq on serverless doesn't support it (sslmode=require remains)
    if "channel_binding=" in url:
        import re
        url = re.sub(r"([?&])channel_binding=[^&]*&?", r"\1", url).rstrip("?&")

    is_sqlite = url.startswith("sqlite")
    if is_sqlite:
        connect_args = {"check_same_thread": False}
        engine = create_engine(
            url,
            connect_args=connect_args,
            future=True,
        )
    else:
        # Bounded serverless-safe pool sized for Neon PgBouncer (-pooler) under high concurrency
        engine = create_engine(
            url,
            connect_args={"connect_timeout": 10},
            pool_size=3,
            max_overflow=5,
            pool_timeout=15,
            pool_pre_ping=True,
            pool_recycle=240,
            future=True,
        )
    if is_sqlite:
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    return engine


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def session_scope():
    db = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
