"""One bounded, stateless Victus-local text model. No model work at import time."""

import asyncio
import ctypes
import json
import logging
import os
import re
import time
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

# Phase 3 never sends traces or model content to a cloud service.
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

import httpx
from ollama import ResponseError
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_ollama import ChatOllama

from app import config


SYSTEM_PROMPT = (
    "You are Gentlee, a helpful local AI assistant. Answer clearly, accurately and "
    "concisely in the user's language when possible. If uncertain, say so. You have "
    "no live internet access or ability to execute actions in this chat. Do not claim "
    "to have accessed files, applications, live data or performed actions. Give only "
    "the final answer, without internal reasoning."
)
LOGGER = logging.getLogger(__name__)
MODEL_LABELS = {"gentlee-qwen3.5:2b-q4_k_m": ("Qwen3.5-2B", "Q4_K_M")}


class ModelFailure(Exception):
    def __init__(self, code: str, status: int, message: str):
        self.code, self.status, self.message = code, status, message
        super().__init__(message)


def available_memory_bytes():
    if os.name != "nt":
        return None  # ASUS mocked tests may run on other platforms.

    class MemoryStatus(ctypes.Structure):
        _fields_ = [("length", ctypes.c_ulong), ("load", ctypes.c_ulong),
                   ("total", ctypes.c_ulonglong), ("available", ctypes.c_ulonglong),
                   ("page_total", ctypes.c_ulonglong), ("page_available", ctypes.c_ulonglong),
                   ("virtual_total", ctypes.c_ulonglong), ("virtual_available", ctypes.c_ulonglong),
                   ("extended", ctypes.c_ulonglong)]

    state = MemoryStatus()
    state.length = ctypes.sizeof(state)
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(state)):
        return None
    return state.available


def installed_tags(base_url: str, timeout: float):
    with urlopen(base_url + "/api/tags", timeout=timeout) as response:
        payload = json.load(response)
    if not isinstance(payload, dict) or not isinstance(payload.get("models"), list):
        raise ValueError("Malformed Ollama model inventory")
    return {item.get("name") for item in payload["models"] if isinstance(item, dict) and isinstance(item.get("name"), str)}


def final_text(content):
    if isinstance(content, str):
        text = content
    elif isinstance(content, list):
        text = "".join(item.get("text", "") for item in content if isinstance(item, dict) and item.get("type") == "text" and isinstance(item.get("text"), str))
    else:
        text = ""
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL | re.IGNORECASE)
    text = re.sub(r"<think>.*$", "", text, flags=re.DOTALL | re.IGNORECASE)
    return text.replace("</think>", "").strip()


class IntelligenceService:
    def __init__(self, tags_reader=installed_tags, memory_reader=available_memory_bytes, model_factory=ChatOllama):
        self.tags_reader = tags_reader
        self.memory_reader = memory_reader
        self.model_factory = model_factory
        self.lock = asyncio.Lock()
        self._model = None

    def _loopback(self):
        if config.OLLAMA_BASE_URL.rstrip("/") != "http://127.0.0.1:11434":
            raise ModelFailure("MODEL_UNAVAILABLE", 503, "Local AI configuration is unavailable.")
        return config.OLLAMA_BASE_URL.rstrip("/")

    async def _tags(self):
        return await asyncio.wait_for(
            asyncio.to_thread(self.tags_reader, self._loopback(), 2.5), timeout=3.0
        )

    async def status(self):
        label, quant = MODEL_LABELS.get(config.OLLAMA_MODEL, (config.OLLAMA_MODEL, None))
        result = {"model": config.OLLAMA_MODEL, "display_name": label,
                  "quantization": quant, "engine": "ollama", "execution": "local_server",
                  "context_window": config.OLLAMA_NUM_CTX, "status": "unknown"}
        try:
            tags = await self._tags()
            result["status"] = "ready" if config.OLLAMA_MODEL in tags else "unavailable"
        except ValueError:
            result["status"] = "unknown"
        except (TimeoutError, HTTPError, URLError, OSError, ModelFailure):
            result["status"] = "unavailable"
        if self.lock.locked() and result["status"] == "ready":
            result["status"] = "busy"
        return result

    async def chat(self, message: str, request_id: str):
        if self.lock.locked():
            raise ModelFailure("SERVER_BUSY", 429, "Local AI is busy. Try again shortly.")
        await self.lock.acquire()
        started = time.monotonic()
        outcome = "ok"
        try:
            available = self.memory_reader()
            if available is None and os.name == "nt":
                raise ModelFailure("LOW_MEMORY", 503, "Available memory could not be checked on Victus.")
            if available is not None and available < config.CHAT_MIN_AVAILABLE_MEMORY_BYTES:
                raise ModelFailure("LOW_MEMORY", 503, "Victus is low on available memory.")
            try:
                tags = await self._tags()
            except (TimeoutError, HTTPError, URLError, OSError, ValueError, ModelFailure) as error:
                raise ModelFailure("MODEL_UNAVAILABLE", 503, "The local AI model is unavailable. Check Ollama on Victus.") from error
            if config.OLLAMA_MODEL not in tags:
                raise ModelFailure("MODEL_UNAVAILABLE", 503, "The local AI model is unavailable. Check Ollama on Victus.")
            if self._model is None:
                # These fields were verified against installed ChatOllama 1.2.0.
                self._model = self.model_factory(
                    model=config.OLLAMA_MODEL, base_url=self._loopback(),
                    num_ctx=config.OLLAMA_NUM_CTX, num_predict=config.OLLAMA_NUM_PREDICT,
                    temperature=config.OLLAMA_TEMPERATURE, keep_alive=config.OLLAMA_KEEP_ALIVE,
                    reasoning=False, validate_model_on_init=False,
                    async_client_kwargs={"timeout": config.OLLAMA_TIMEOUT_SECONDS},
                )
            try:
                answer = await asyncio.wait_for(
                    self._model.ainvoke([SystemMessage(content=SYSTEM_PROMPT), HumanMessage(content=message)]),
                    timeout=config.OLLAMA_TIMEOUT_SECONDS,
                )
            except (TimeoutError, httpx.TimeoutException) as error:
                raise ModelFailure("MODEL_TIMEOUT", 504, "Local AI timed out. Try again.") from error
            except (httpx.NetworkError, ConnectionError, OSError) as error:
                raise ModelFailure("MODEL_UNAVAILABLE", 503, "The local AI model is unavailable. Check Ollama on Victus.") from error
            except ResponseError as error:
                if error.status_code == 404:
                    raise ModelFailure("MODEL_UNAVAILABLE", 503, "The local AI model is unavailable. Check Ollama on Victus.") from error
                raise ModelFailure("MODEL_RESPONSE_ERROR", 502, "Local AI returned an invalid response.") from error
            except Exception as error:
                raise ModelFailure("MODEL_RESPONSE_ERROR", 502, "Local AI returned an invalid response.") from error
            content = final_text(answer.content)
            if not content:
                raise ModelFailure("MODEL_RESPONSE_ERROR", 502, "Local AI returned no final answer.")
            reason = answer.response_metadata.get("done_reason") if isinstance(answer.response_metadata, dict) else None
            return {"response": content, "model": config.OLLAMA_MODEL,
                    "request_id": request_id, "finish_reason": reason or "unknown"}
        except ModelFailure as error:
            outcome = error.code
            raise
        except Exception:
            outcome = "INTERNAL_ERROR"
            raise ModelFailure("INTERNAL_ERROR", 500, "Local AI could not complete the request.") from None
        finally:
            self.lock.release()
            LOGGER.info("chat request_id=%s status=%s model=%s elapsed_ms=%d",
                        request_id, outcome, config.OLLAMA_MODEL, int((time.monotonic() - started) * 1000))


service = IntelligenceService()
