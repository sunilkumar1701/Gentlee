"""Phase 0 service identity and port configuration."""

import os
from pathlib import Path

from dotenv import load_dotenv


load_dotenv(dotenv_path=Path(__file__).resolve().parent.parent / ".env", override=False)

SERVICE_NAME = os.getenv("GENTLEE_SERVICE_NAME", "Gentlee-AI")
PORT = int(os.getenv("GENTLEE_PORT", "8000"))
# Set by the Victus launcher after selecting the trusted physical Wi-Fi adapter.
# Identity proof and mDNS stay disabled without an explicit bind address.
BIND_IP = os.getenv("GENTLEE_BIND_IP", "")

# Phase 3 text intelligence remains on the Victus loopback Ollama instance.
OLLAMA_BASE_URL = os.getenv("GENTLEE_OLLAMA_BASE_URL", "http://127.0.0.1:11434")
OLLAMA_MODEL = os.getenv("GENTLEE_OLLAMA_MODEL", "gentlee-qwen3.5:2b-q4_k_m")
OLLAMA_NUM_CTX = int(os.getenv("GENTLEE_OLLAMA_NUM_CTX", "2048"))
OLLAMA_NUM_PREDICT = int(os.getenv("GENTLEE_OLLAMA_NUM_PREDICT", "256"))
OLLAMA_TEMPERATURE = float(os.getenv("GENTLEE_OLLAMA_TEMPERATURE", "0.2"))
OLLAMA_KEEP_ALIVE = os.getenv("GENTLEE_OLLAMA_KEEP_ALIVE", "60s")
OLLAMA_TIMEOUT_SECONDS = int(os.getenv("GENTLEE_OLLAMA_TIMEOUT_SECONDS", "180"))
CHAT_MAX_MESSAGE_BYTES = int(os.getenv("GENTLEE_CHAT_MAX_MESSAGE_BYTES", "1200"))
CHAT_MIN_AVAILABLE_MEMORY_BYTES = int(os.getenv("GENTLEE_CHAT_MIN_AVAILABLE_MEMORY_BYTES", "1200000000"))
