import base64
import tempfile
import unittest
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec

from app.services.server_identity import DOMAIN, ServerIdentity, load_identity


class IdentityTest(unittest.TestCase):
    def test_persistence_and_signature(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "private" / "identity.json"
            first = load_identity(path)
            second = load_identity(path)
            self.assertEqual(first.server_id, second.server_id)
            self.assertEqual(first.fingerprint, second.fingerprint)
            nonce = base64.b64encode(bytes(range(24))).decode("ascii")
            proof = first.proof(nonce, "192.0.2.5", 8000)
            message = DOMAIN + ("\n".join((proof["server_id"], proof["public_key"], proof["host"], str(proof["port"]), proof["nonce"])) + "\n").encode("ascii")
            second.private_key.public_key().verify(base64.b64decode(proof["signature"]), message, ec.ECDSA(hashes.SHA256()))
            self.assertEqual(proof["protocol"], 1)
            self.assertNotIn("private_key_pem", proof)

    def test_rejects_bad_nonce_and_endpoint(self):
        identity = ServerIdentity("00000000-0000-4000-8000-000000000001", ec.generate_private_key(ec.SECP256R1()))
        for nonce, host, port in (("bad", "192.0.2.5", 8000), (base64.b64encode(b"x" * 16).decode(), "localhost", 8000), (base64.b64encode(b"x" * 16).decode(), "192.0.2.5", 0)):
            with self.assertRaises(ValueError):
                identity.proof(nonce, host, port)


if __name__ == "__main__":
    unittest.main()
