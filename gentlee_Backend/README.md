# Gentlee LAN backend (Phases 0–3)

The ASUS copy is the source of truth. Run the live service from the Victus-local `C:\Gentlee AI Server\gentlee_Backend` directory, never from the ASUS mapped drive. Phase 3 adds bounded text chat through Victus loopback Ollama; discovery and health stay independent.

## Setup on each Windows computer

Use an installed Python 3.11 or newer interpreter compatible with the pinned packages:

```powershell
python -m venv .venv
& '.\.venv\Scripts\python.exe' -m pip install -r requirements.txt
& '.\.venv\Scripts\python.exe' -m pip check
```

The venv is local to each computer and must never be copied. Copy `app/`, `requirements.txt`, `.env.example`, and this README from ASUS to Victus. Create the local `.env` from `.env.example` only if it does not already exist.

`GENTLEE_SERVICE_NAME` controls the `service` value returned by `/health` (default `Gentlee-AI`). `GENTLEE_PORT` records the intended port (default `8000`); the Uvicorn `--port` argument must match it. Process environment variables override `.env`. The bind address is deliberately selected at launch from the current Victus physical Wi-Fi IP, not stored in source.

## Run and check

On Victus, confirm the physical Wi-Fi interface has the Private profile and note its current IPv4 address, subnet, interface alias and listener executable. Check that port 8000 is unused. In **Administrator PowerShell on Victus**, create the dedicated rule if it does not exist, replacing all three placeholders with values verified on that machine:

```powershell
New-NetFirewallRule -Name 'Gentlee-Phase0-Health-LAN' -DisplayName 'Gentlee Phase 0 Health - Trusted LAN' -Direction Inbound -Action Allow -Enabled True -Profile Private -Protocol TCP -LocalPort 8000 -InterfaceAlias '<VERIFIED_WIFI_ALIAS>' -RemoteAddress '<VERIFIED_SUBNET_CIDR>' -Program '<VERIFIED_LISTENER_EXECUTABLE>' -EdgeTraversalPolicy Block
```

Check the rule and its filters before starting the LAN listener. If the router subnet or interface changes, recalculate and update only this dedicated rule. The ASUS source copy has the detailed verification and handoff report.

From a Victus PowerShell in the local backend directory, first test loopback:

```powershell
& '.\.venv\Scripts\python.exe' -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

In a second Victus terminal, run `Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/health`. Stop the foreground server with Ctrl+C. Then launch it with `--host` set to the verified current Victus physical Wi-Fi IPv4. Keep that terminal open. Check `http://<current-Victus-Wi-Fi-IP>:8000/health` from ASUS with `Invoke-WebRequest` and verify HTTP 200 and `{"service":"Gentlee-AI","status":"online"}`. The LAN-bound process will not respond on loopback.

After either laptop restarts, reconnect both to the trusted Wi-Fi, ensure Victus is awake, deploy any ASUS source changes, confirm Victus's current Wi-Fi IP and firewall scope, and restart the Victus-local foreground process. A DHCP change requires a new bind address. Stop with Ctrl+C. To roll back the dedicated firewall rule, verify its identity and run `Remove-NetFirewallRule -Name 'Gentlee-Phase0-Health-LAN'` in elevated Victus PowerShell. Leave models, runtimes, scripts, and the frontend untouched.

## Phase 1 launcher and discovery

For Phase 1, use `powershell -NoProfile -ExecutionPolicy Bypass -File '.\scripts\start-victus-backend.ps1'` from the **Victus-local** backend directory as the `gentlee_share` execution account. Keep that foreground terminal open. The launcher checks the current physical Private Wi-Fi IPv4, default gateway, and existing TCP 8000 firewall scope. It starts one Uvicorn worker bound only to that address, monitors for DHCP changes and restarts only its own child. It refuses to start if the firewall subnet does not match. Stop the launcher with Ctrl+C. The identity file belongs to the same account; switching execution accounts changes the identity and requires a deliberate new pairing.

If the healthy Gentlee backend is already listening, a second launcher verifies its process path, health response and local public identity fingerprint, then exits successfully with a single message. Keep the original foreground launcher open; do not run a second supervisor. An unverified port owner causes a one-time error and is never terminated.

Android still browses `_gentlee._tcp.` through NSD first. On the current trusted router, multicast between the two laptops has not crossed the Wi-Fi link in host tests, so the app also tries the router DNS name `Saran` as an explicitly labeled fallback. The hostname is configured in Android `res/values/strings.xml`; it is not an IP allowlist. Router DNS currently contains one stale A record, so every returned on-subnet address must independently pass the exact health and signed identity checks. A connected display labels mDNS, router DNS, a freshly verified saved address or manual entry according to the actual path used. DNS fallback is network dependent and cannot substitute for a successful mDNS acceptance test.

After the first launch, run `powershell -NoProfile -ExecutionPolicy Bypass -File '.\scripts\show-server-fingerprint.ps1'` in a second Victus terminal. Compare the **entire** displayed SHA-256 fingerprint with the Android pairing screen. The persistent P-256 key and UUID are stored under the execution account's private LocalAppData `Gentlee\server-identity` directory, outside the SMB share and repository. The private key must never be copied or printed.

The publisher advertises `Gentlee-AI._gentlee._tcp.local.` on the selected IPv4 interface, with TXT fields `protocol=1`, `service=Gentlee-AI`, `server_id=<UUID>`, `health=/health`, and `label=HP Victus`. The DNS target uses `gentlee-<first-eight-UUID-characters>.local.`; the actual A record and SRV port are the current bind address and 8000. The label and TXT are public hints, not identity proof. Registration follows an HTTP 200 readiness check, and shutdown unregisters it.

`GET /health` remains exactly `{"service":"Gentlee-AI","status":"online"}`. `POST /v1/connection/identity` accepts at most 256 request bytes with exactly `{"nonce":"<canonical standard-base64 of 16 to 64 random bytes>"}`. It returns `protocol` (integer 1), `server_id` (canonical UUID), `public_key` (base64 DER SubjectPublicKeyInfo), `host` (actual configured IPv4), `port` (integer), the echoed `nonce`, and `signature` (base64 DER ECDSA P-256/SHA-256). The signed ASCII bytes are `Gentlee-Identity-v1\n` followed by `server_id`, `public_key`, `host`, decimal `port`, and `nonce`, each terminated with `\n`. The client verifies the signature and compares the fingerprint of the DER public key with the out-of-band Victus display before storing the pin. The server signs no client-provided endpoint or arbitrary payload.

This proof establishes possession and continuity of the pinned server key. HTTP and mDNS remain unencrypted and do not authorize clients. Production chat, documents, audio or actions require authenticated encrypted transport and access control. The current debug app permits cleartext LAN transport for development; release cleartext remains disabled.

## Phase 3 local text chat

Install the pinned `langchain-ollama==1.2.0` and `langchain-core==1.9.0` dependencies in the **Victus backend venv**. The tested transitive Ollama Python client is `ollama==0.6.5`. Start the existing Victus Ollama launcher in its own terminal, then keep the existing backend launcher running. Ollama stays on `127.0.0.1:11434`; only FastAPI is reachable on the trusted Wi-Fi. No model pull, client-selected model or backend startup dependency on Ollama was added.

`GET /v1/intelligence` returns `model`, `display_name`, `quantization`, `engine`, `execution`, `context_window` and `status`. `ready` means the configured tag is installed and Ollama responds to a short read-only check; `unavailable` means Ollama is unreachable or the tag absent; `unknown` means metadata is malformed; `busy` means the single inference guard is active. It does not load or run the model.

`POST /v1/chat` accepts exactly `{"message":"nonblank text"}` and returns `response`, server-selected `model`, `request_id` and `finish_reason`. It trims surrounding whitespace, rejects extra fields and messages over 1200 UTF-8 bytes, and sends only one system plus one user message to LangChain `ChatOllama` with `reasoning=false`. Defaults are context 2048, output cap 256, temperature 0.2, keep-alive 60 seconds, timeout 180 seconds, one in-flight inference and a 1.2 GB available-RAM preflight. Environment overrides are listed in `.env.example`; the Ollama URL is restricted to the Victus loopback default.

Errors use `{"detail":{"code":"...","message":"...","request_id":"..."}}` with stable `INVALID_MESSAGE`, `MESSAGE_TOO_LARGE`, `SERVER_BUSY`, `LOW_MEMORY`, `MODEL_UNAVAILABLE`, `MODEL_TIMEOUT`, `MODEL_RESPONSE_ERROR` or `INTERNAL_ERROR` codes. Existing `/health` and identity contracts are unchanged. This is a **private-LAN development prototype for synthetic, non-sensitive text only**: pairing pins server identity in the app, while HTTP chat itself lacks encryption and client authorization. Physical-phone acceptance remains the owner's separate test.
