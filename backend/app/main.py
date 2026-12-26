from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    analytics,
    attachments,
    auth,
    calendar,
    dashboard,
    expenses,
    health,
    income,
    loans,
    salary,
    savings,
    settings as settings_routes,
    tracking,
    transactions,
)
from app.core.config import settings
from app.tasks.scheduler import start_scheduler, stop_scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_scheduler()
    yield
    stop_scheduler()


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        description="PAYNEST – Personal Salary & Finance Management System API (Rule-based, Zero AI)",
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    prefix = settings.API_PREFIX
    app.include_router(health.router, prefix=prefix)
    app.include_router(auth.router, prefix=prefix)
    app.include_router(dashboard.router, prefix=prefix)
    app.include_router(salary.router, prefix=prefix)
    app.include_router(income.router, prefix=prefix)
    app.include_router(expenses.router, prefix=prefix)
    app.include_router(transactions.router, prefix=prefix)
    app.include_router(loans.loans_router, prefix=prefix)
    app.include_router(loans.emi_router, prefix=prefix)
    app.include_router(calendar.router, prefix=prefix)
    app.include_router(analytics.analytics_router, prefix=prefix)
    app.include_router(analytics.reports_router, prefix=prefix)
    app.include_router(savings.router, prefix=prefix)
    app.include_router(tracking.router, prefix=prefix)
    app.include_router(settings_routes.router, prefix=prefix)
    app.include_router(attachments.router, prefix=prefix)

    @app.get("/")
    def root():
        return {
            "app": settings.APP_NAME,
            "status": "running",
            "docs": "/docs",
        }

    return app


app = create_app()
