from fastapi import APIRouter

from app.core.config import settings
from app.database.session import check_db_connection

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check():
    db_ok = check_db_connection()
    return {
        "status": "ok" if db_ok else "degraded",
        "app": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "database": "connected" if db_ok else "disconnected",
    }
