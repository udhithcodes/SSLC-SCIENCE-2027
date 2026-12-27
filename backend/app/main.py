from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .core.config import REPO_ROOT, get_settings
from .core.database import Base, engine, session_scope
from .routers import admin, auth, curriculum, exams, learning
from .services.seed import seed_curriculum_if_needed


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        Base.metadata.create_all(bind=engine)
        with session_scope() as db:
            seed_curriculum_if_needed(db)
    except Exception as exc:
        print(f"[startup] DB init/seed warning: {exc}")
    yield


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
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
