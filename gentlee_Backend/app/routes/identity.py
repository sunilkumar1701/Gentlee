"""Bounded public challenge endpoint for server pairing."""

import json

from fastapi import APIRouter, HTTPException, Request

from app.config import BIND_IP, PORT


router = APIRouter()


@router.post("/v1/connection/identity")
async def identity(request: Request) -> dict:
    if not BIND_IP or not hasattr(request.app.state, "identity"):
        raise HTTPException(503, "Identity is unavailable without a configured LAN bind")
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > 256:
            raise HTTPException(413, "Challenge is too large")
    try:
        challenge = json.loads(body)
        if not isinstance(challenge, dict) or set(challenge) != {"nonce"} or not isinstance(challenge["nonce"], str):
            raise ValueError("Invalid challenge schema")
        return request.app.state.identity.proof(challenge["nonce"], BIND_IP, PORT)
    except (ValueError, UnicodeError, TypeError):
        raise HTTPException(400, "Invalid challenge") from None
