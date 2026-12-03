"""Minimal Phase 0 ASGI application."""

from fastapi import FastAPI

from app.routes.health import router as health_router


app = FastAPI(
    title="Gentlee AI Backend",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
app.include_router(health_router)
