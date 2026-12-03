"""Phase 0 service identity and port configuration."""

import os
from pathlib import Path

from dotenv import load_dotenv


load_dotenv(dotenv_path=Path(__file__).resolve().parent.parent / ".env", override=False)

SERVICE_NAME = os.getenv("GENTLEE_SERVICE_NAME", "Gentlee-AI")
PORT = int(os.getenv("GENTLEE_PORT", "8000"))
