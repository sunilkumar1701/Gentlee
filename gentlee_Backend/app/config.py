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
