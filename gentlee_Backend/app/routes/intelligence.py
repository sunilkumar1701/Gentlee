"""Phase 3 read-only intelligence metadata and bounded single-turn chat."""

import json
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, StrictStr, ValidationError, field_validator

from app import config
from app.services.intelligence import ModelFailure, service


router = APIRouter(prefix="/v1")


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: StrictStr

    @field_validator("message")
    @classmethod
    def nonblank(cls, value: str):
        value = value.strip()
        if not value:
            raise ValueError("Message must not be blank")
        return value


class ChatResponse(BaseModel):
    response: str
    model: str
    request_id: str
    finish_reason: str


@router.get("/intelligence")
async def intelligence():
    return await service.status()


@router.post("/chat", response_model=ChatResponse)
async def chat(request: Request):
    request_id = str(uuid4())
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > config.CHAT_MAX_MESSAGE_BYTES + 512:
            raise HTTPException(413, {"code": "MESSAGE_TOO_LARGE", "message": "Message is too large.", "request_id": request_id})
    try:
        payload = json.loads(body)
        parsed = ChatRequest.model_validate(payload)
    except (ValueError, TypeError, UnicodeError, ValidationError):
        raise HTTPException(422, {"code": "INVALID_MESSAGE", "message": "Enter a valid text message.", "request_id": request_id}) from None
    if len(parsed.message.encode("utf-8")) > config.CHAT_MAX_MESSAGE_BYTES:
        raise HTTPException(413, {"code": "MESSAGE_TOO_LARGE", "message": "Message is too large.", "request_id": request_id})
    try:
        return await service.chat(parsed.message, request_id)
    except ModelFailure as error:
        raise HTTPException(error.status, {"code": error.code, "message": error.message, "request_id": request_id}) from None
