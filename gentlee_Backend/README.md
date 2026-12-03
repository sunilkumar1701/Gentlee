# Gentlee Phase 0 backend

This folder contains only the FastAPI liveness foundation. The ASUS copy is the source of truth. Run the live service from the Victus-local `C:\Gentlee AI Server\gentlee_Backend` directory, never from the ASUS mapped drive.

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
