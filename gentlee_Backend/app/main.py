"""Gentlee LAN liveness and paired-server identity application."""

from contextlib import asynccontextmanager
from fastapi import FastAPI

from app.config import BIND_IP, PORT
from app.routes.health import router as health_router
from app.routes.identity import router as identity_router
from app.routes.intelligence import router as intelligence_router
from app.services.discovery import DiscoveryPublisher
from app.services.server_identity import load_identity


@asynccontextmanager
async def lifespan(app: FastAPI):
    publisher = None
    if BIND_IP:
        identity = load_identity()
        app.state.identity = identity
        publisher = DiscoveryPublisher(BIND_IP, PORT, identity.server_id)
        await publisher.start_when_ready()
    try:
        yield
    finally:
        if publisher is not None:
            await publisher.stop()


app = FastAPI(
    title="Gentlee AI Backend",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    lifespan=lifespan,
)
app.include_router(health_router)
app.include_router(identity_router)
app.include_router(intelligence_router)
