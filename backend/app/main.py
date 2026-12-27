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
    Base.metadata.create_all(bind=engine)
    with session_scope() as db:
        seed_curriculum_if_needed(db)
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


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": settings.app_name,
        "database_dialect": engine.dialect.name,
        "supabase_configured": settings.supabase_configured,
    }
