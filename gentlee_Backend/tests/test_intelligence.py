"""Focused Phase 3 checks; all model calls are injected fakes."""

import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.services.intelligence import IntelligenceService, ModelFailure, final_text
from app.routes.intelligence import service


class FakeModel:
    def __init__(self, **settings):
        self.settings = settings

    async def ainvoke(self, messages):
        return SimpleNamespace(content="<think>private</think>Actual answer", response_metadata={"done_reason": "stop"})


class ServiceTests(unittest.IsolatedAsyncioTestCase):
    async def test_status_installed_missing_unreachable_and_malformed(self):
        model = "gentlee-qwen3.5:2b-q4_k_m"
        for reader, expected in (
            (lambda _url, _timeout: {model}, "ready"),
            (lambda _url, _timeout: set(), "unavailable"),
            (lambda _url, _timeout: (_ for _ in ()).throw(OSError("offline")), "unavailable"),
            (lambda _url, _timeout: (_ for _ in ()).throw(ValueError("bad inventory")), "unknown"),
        ):
            value = await IntelligenceService(tags_reader=reader).status()
            self.assertEqual(value["status"], expected)
            self.assertEqual(value["model"], model)

    async def test_chat_guard_and_final_answer(self):
        model = "gentlee-qwen3.5:2b-q4_k_m"
        service = IntelligenceService(tags_reader=lambda _url, _timeout: {model},
                                      memory_reader=lambda: 2_000_000_000, model_factory=FakeModel)
        answer = await service.chat("Hello", "test-id")
        self.assertEqual(answer["response"], "Actual answer")
        self.assertEqual(answer["finish_reason"], "stop")
        self.assertEqual(service._model.settings["reasoning"], False)
        self.assertEqual(service._model.settings["num_ctx"], 2048)
        self.assertEqual(final_text("<think>unclosed"), "")
        await service.lock.acquire()
        try:
            with self.assertRaises(ModelFailure) as failure:
                await service.chat("Again", "busy")
            self.assertEqual(failure.exception.code, "SERVER_BUSY")
        finally:
            service.lock.release()

    async def test_low_memory_and_empty_answer(self):
        model = "gentlee-qwen3.5:2b-q4_k_m"
        low = IntelligenceService(tags_reader=lambda _url, _timeout: {model}, memory_reader=lambda: 1)
        with self.assertRaises(ModelFailure) as failure:
            await low.chat("Hello", "low")
        self.assertEqual(failure.exception.code, "LOW_MEMORY")

        class Empty(FakeModel):
            async def ainvoke(self, messages):
                return SimpleNamespace(content="<think>hidden</think>", response_metadata={"done_reason": "stop"})

        empty = IntelligenceService(tags_reader=lambda _url, _timeout: {model},
                                    memory_reader=lambda: 2_000_000_000, model_factory=Empty)
        with self.assertRaises(ModelFailure) as failure:
            await empty.chat("Hello", "empty")
        self.assertEqual(failure.exception.code, "MODEL_RESPONSE_ERROR")

    async def test_model_timeout(self):
        class Slow(FakeModel):
            async def ainvoke(self, messages):
                await asyncio.sleep(0.1)
                return await super().ainvoke(messages)

        model = "gentlee-qwen3.5:2b-q4_k_m"
        slow = IntelligenceService(tags_reader=lambda _url, _timeout: {model},
                                   memory_reader=lambda: 2_000_000_000, model_factory=Slow)
        with patch("app.services.intelligence.config.OLLAMA_TIMEOUT_SECONDS", 0.01):
            with self.assertRaises(ModelFailure) as failure:
                await slow.chat("Hello", "timeout")
        self.assertEqual(failure.exception.code, "MODEL_TIMEOUT")


class RouteTests(unittest.TestCase):
    def test_validation_and_success_contract(self):
        async def fake_chat(message, request_id):
            return {"response": "From fake model", "model": "gentlee-qwen3.5:2b-q4_k_m",
                    "request_id": request_id, "finish_reason": "stop"}

        with TestClient(app) as client, patch.object(service, "chat", side_effect=fake_chat):
            for payload in ({"message": " "}, {"message": 4}, {"message": "Hi", "model": "other"}):
                response = client.post("/v1/chat", json=payload)
                self.assertEqual(response.status_code, 422)
            self.assertEqual(client.post("/v1/chat", json={"message": "x" * 1201}).status_code, 413)
            self.assertEqual(client.post("/v1/chat", json={"message": "é" * 601}).status_code, 413)
            self.assertEqual(client.post("/v1/chat", data="{" ).status_code, 422)
            result = client.post("/v1/chat", json={"message": "  Hello  "})
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json()["response"], "From fake model")
            self.assertTrue(result.json()["request_id"])

    def test_error_envelope(self):
        async def unavailable(_message, _request_id):
            raise ModelFailure("MODEL_UNAVAILABLE", 503, "The local AI model is unavailable.")

        with TestClient(app) as client, patch.object(service, "chat", side_effect=unavailable):
            result = client.post("/v1/chat", json={"message": "Hello"})
            self.assertEqual(result.status_code, 503)
            self.assertEqual(result.json()["detail"]["code"], "MODEL_UNAVAILABLE")


if __name__ == "__main__":
    unittest.main()
