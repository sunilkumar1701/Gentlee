"""Lightweight liveness endpoint; does not check models or dependencies."""

from fastapi import APIRouter

from app.config import SERVICE_NAME


router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    return {"service": SERVICE_NAME, "status": "online"}
