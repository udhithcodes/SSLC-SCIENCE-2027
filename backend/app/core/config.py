from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
REPO_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "SSLC Science 2027 API"
    environment: str = "development"
    database_url: str = f"sqlite:///{BACKEND_DIR / 'sslc_science.db'}"

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_jwt_secret: str = ""
    supabase_service_role_key: str = ""

    admin_emails: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    allow_dev_auth: bool = True
    dev_jwt_secret: str = "local-dev-only-change-in-production"

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return origins or ["http://localhost:5173"]

    @property
    def admin_email_set(self) -> set[str]:
        return {e.strip().lower() for e in self.admin_emails.split(",") if e.strip()}

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url.strip()) and bool(
            self.supabase_jwt_secret.strip() or self.supabase_anon_key.strip()
        )

    @property
    def dev_auth_enabled(self) -> bool:
        # Local dev auth only allowed when explicitly enabled and not in strict production without flag
        return self.allow_dev_auth and not self.supabase_configured


@lru_cache
def get_settings() -> Settings:
    return Settings()
