"""Persistent P-256 identity and strictly defined challenge signing."""

import base64
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import subprocess
import uuid

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec


DOMAIN = b"Gentlee-Identity-v1\n"


def identity_path() -> Path:
    local = os.getenv("LOCALAPPDATA")
    if not local:
        raise RuntimeError("LOCALAPPDATA is required for Victus identity storage")
    return Path(local) / "Gentlee" / "server-identity" / "identity.json"


def _lock_down(directory: Path) -> None:
    if os.name != "nt":
        directory.chmod(0o700)
        return
    user = os.getenv("USERNAME")
    if not user:
        raise RuntimeError("Cannot determine identity file owner")
    # Remove inherited access and grant only the execution account, SYSTEM and
    # Administrators. Never continue if Windows rejects the ACL change.
    commands = [
        ["icacls", str(directory), "/inheritance:r"],
        ["icacls", str(directory), "/grant:r", f"{user}:(OI)(CI)F", "SYSTEM:(OI)(CI)F", "Administrators:(OI)(CI)F"],
    ]
    for command in commands:
        subprocess.run(command, check=True, capture_output=True, text=True)


class ServerIdentity:
    def __init__(self, server_id: str, private_key: ec.EllipticCurvePrivateKey):
        self.server_id = str(uuid.UUID(server_id))
        if not isinstance(private_key.curve, ec.SECP256R1):
            raise ValueError("Identity key must use P-256")
        self.private_key = private_key
        self.public_der = private_key.public_key().public_bytes(
            serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo
        )
        self.public_key_b64 = base64.b64encode(self.public_der).decode("ascii")
        self.fingerprint = hashlib.sha256(self.public_der).hexdigest().upper()

    def proof(self, nonce_b64: str, host: str, port: int) -> dict:
        raw = base64.b64decode(nonce_b64, validate=True)
        if not 16 <= len(raw) <= 64 or base64.b64encode(raw).decode("ascii") != nonce_b64:
            raise ValueError("Nonce must be canonical base64 of 16 to 64 bytes")
        ip = str(ipaddress.IPv4Address(host))
        if not 1 <= port <= 65535:
            raise ValueError("Invalid port")
        fields = (self.server_id, self.public_key_b64, ip, str(port), nonce_b64)
        message = DOMAIN + "\n".join(fields).encode("ascii") + b"\n"
        signature = self.private_key.sign(message, ec.ECDSA(hashes.SHA256()))
        return {
            "protocol": 1,
            "server_id": self.server_id,
            "public_key": self.public_key_b64,
            "host": ip,
            "port": port,
            "nonce": nonce_b64,
            "signature": base64.b64encode(signature).decode("ascii"),
        }


def load_identity(path: Path | None = None) -> ServerIdentity:
    destination = path or identity_path()
    destination.parent.mkdir(parents=True, exist_ok=True)
    _lock_down(destination.parent)
    if not destination.exists():
        key = ec.generate_private_key(ec.SECP256R1())
        data = {
            "server_id": str(uuid.uuid4()),
            "private_key_pem": key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.PKCS8,
                serialization.NoEncryption(),
            ).decode("ascii"),
        }
        with destination.open("x", encoding="utf-8") as output:
            json.dump(data, output)
        if os.name == "nt":
            subprocess.run(["icacls", str(destination), "/inheritance:r"], check=True, capture_output=True)
            subprocess.run(["icacls", str(destination), "/grant:r", f"{os.environ['USERNAME']}:F", "SYSTEM:F", "Administrators:F"], check=True, capture_output=True)
        else:
            destination.chmod(0o600)
    data = json.loads(destination.read_text(encoding="utf-8"))
    private_key = serialization.load_pem_private_key(data["private_key_pem"].encode("ascii"), password=None)
    if not isinstance(private_key, ec.EllipticCurvePrivateKey):
        raise ValueError("Identity file has no EC private key")
    return ServerIdentity(data["server_id"], private_key)


if __name__ == "__main__":
    location = identity_path()
    if not location.is_file():
        raise SystemExit("No server identity exists. Start the Victus backend first.")
    current = load_identity(location)
    print("Server ID:", current.server_id)
    print("Public key SHA-256:", " ".join(current.fingerprint[i:i + 4] for i in range(0, 64, 4)))
