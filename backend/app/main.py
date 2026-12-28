from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .core.config import REPO_ROOT, get_settings
from .core.database import Base, engine, session_scope
from .models.tables import BugReport
from .routers import admin, auth, bugdrop, curriculum, exams, learning, onboarding
from .services.onboarding_seed import ensure_onboarding_schema, seed_onboarding_data
from .services.seed import (
    TWO_SOURCE_SYNC_MARKER,
    ensure_two_source_schema,
    seed_curriculum_if_needed,
    sync_two_source_dataset,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        # Fast-path check: avoid redundant DDL when core schema is already present
        already_seeded = False
        try:
            with engine.connect() as conn:
                row = conn.execute(text("SELECT 1 FROM questions LIMIT 1")).first()
                already_seeded = row is not None
        except Exception:
            already_seeded = False

        if not already_seeded:
            Base.metadata.create_all(bind=engine)
            with session_scope() as db:
                seed_curriculum_if_needed(db)
        else:
            # Fast-path check for two-source section schema & v2 sync
            v2_ready = False
            try:
                with engine.connect() as conn:
                    conn.execute(text("SELECT section_key, source_type FROM questions LIMIT 1")).first()
                    m_row = conn.execute(
                        text("SELECT 1 FROM pdf_uploads WHERE filename = :fn AND status = 'reviewed' LIMIT 1"),
                        {"fn": TWO_SOURCE_SYNC_MARKER},
                    ).first()
                    v2_ready = m_row is not None
            except Exception:
                v2_ready = False

            if not v2_ready:
                ensure_two_source_schema(engine)
                with session_scope() as db:
                    sync_two_source_dataset(db)

        # Ensure onboarding tables/columns & Sathyamangalam school seeds exist cleanly
        onboarding_ready = False
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT onboarding_completed FROM profiles LIMIT 1")).first()
                s_row = conn.execute(text("SELECT 1 FROM schools LIMIT 1")).first()
                d_row = conn.execute(text("SELECT 1 FROM departments LIMIT 1")).first()
                onboarding_ready = s_row is not None and d_row is not None
        except Exception:
            onboarding_ready = False

        if not onboarding_ready:
            ensure_onboarding_schema(engine)
            with session_scope() as db:
                seed_onboarding_data(db)

        # Ensure BugDrop reports table exists on existing deployments
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1 FROM bug_reports LIMIT 1")).first()
        except Exception:
            Base.metadata.create_all(bind=engine, tables=[BugReport.__table__])
    except Exception as exc:
        print(f"[startup] DB init/seed warning: {exc}")
    yield


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(onboarding.router)
app.include_router(bugdrop.router)
app.include_router(curriculum.router)
app.include_router(learning.router)
app.include_router(exams.router)
app.include_router(admin.router)

diagrams_dir = REPO_ROOT / "frontend" / "public" / "diagrams"
if diagrams_dir.exists():
    app.mount("/diagrams", StaticFiles(directory=str(diagrams_dir)), name="diagrams")


@app.get("/")
def root():
    return {
        "status": "ok",
        "service": settings.app_name,
        "health": "/api/health",
    }


@app.get("/api/health")
def health_check():
    db_ok = True
    db_error = ""
    try:
        from sqlalchemy import text
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        db_ok = False
        db_error = str(exc)
    return {
        "status": "ok" if db_ok else "degraded",
        "service": settings.app_name,
        "database_dialect": engine.dialect.name,
        "database_connected": db_ok,
        "database_error": db_error,
        "google_oauth_configured": settings.google_oauth_configured,
    }
