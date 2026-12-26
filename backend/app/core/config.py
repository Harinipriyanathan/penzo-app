from functools import lru_cache
from typing import List
from urllib.parse import quote_plus

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    APP_NAME: str = "PAYNEST API"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_PREFIX: str = "/api"

    HOST: str = "127.0.0.1"
    PORT: int = 8000
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # MySQL Settings
    DB_HOST: str = "127.0.0.1"
    DB_PORT: int = 3306
    DB_NAME: str = "paynest_db"
    DB_USER: str = "root"
    DB_PASSWORD: str = ""
    DB_SSL: bool = False

    # Security Settings
    SECRET_KEY: str = "dev-only-change-in-env"
    SESSION_EXPIRE_HOURS: int = 168
    RECOVERY_CODE_COUNT: int = 8

    # Scheduler Settings
    ENABLE_SCHEDULER: bool = True
    REMINDER_CHECK_INTERVAL_MINUTES: int = 5
    WEEKLY_SUMMARY_DAY: str = "sat"
    WEEKLY_SUMMARY_HOUR: int = 20
    WEEKLY_SUMMARY_MINUTE: int = 0

    # Uploads
    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_SIZE_MB: int = 5

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def database_url(self) -> str:
        encoded_user = quote_plus(self.DB_USER)
        encoded_password = quote_plus(self.DB_PASSWORD)
        return (
            f"mysql+pymysql://{encoded_user}:{encoded_password}"
            f"@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}?charset=utf8mb4"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
