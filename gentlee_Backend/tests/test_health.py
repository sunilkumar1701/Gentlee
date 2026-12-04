"""Standard-library contract check; no test packages in Victus runtime."""

import json
import subprocess
import sys
import time
import unittest
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

from app.main import app
from app.routes.health import router


class HealthContractTest(unittest.TestCase):
    def test_only_health_application_route(self) -> None:
        self.assertEqual(len(app.routes), 2)
        routes = [(route.path, sorted(route.methods or [])) for route in router.routes]
        self.assertEqual(routes, [("/health", ["GET"])])

    def test_http_contract(self) -> None:
        process = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "18743", "--workers", "1"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            for _ in range(50):
                if process.poll() is not None:
                    self.fail("Uvicorn exited before accepting requests")
                try:
                    with urlopen("http://127.0.0.1:18743/health", timeout=1) as response:
                        self.assertEqual(response.status, 200)
                        self.assertEqual(json.load(response), {"service": "Gentlee-AI", "status": "online"})
                    break
                except URLError:
                    time.sleep(0.1)
            else:
                self.fail("Uvicorn did not become ready")
            for path in ("/docs", "/redoc", "/openapi.json", "/v1/chat"):
                with self.assertRaises(HTTPError) as error:
                    urlopen(f"http://127.0.0.1:18743{path}", timeout=2)
                self.assertEqual(error.exception.code, 404)
                error.exception.close()
        finally:
            process.terminate()
            process.wait(timeout=5)


if __name__ == "__main__":
    unittest.main()
