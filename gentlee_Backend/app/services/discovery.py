"""Advertise only a ready LAN-bound API over the selected IPv4 interface."""

import asyncio
import ipaddress
import logging

from zeroconf import IPVersion, ServiceInfo, Zeroconf


LOG = logging.getLogger(__name__)
SERVICE_TYPE = "_gentlee._tcp.local."


class DiscoveryPublisher:
    def __init__(self, host: str, port: int, server_id: str, zeroconf_factory=Zeroconf):
        self.host = str(ipaddress.IPv4Address(host))
        self.port = port
        self.server_id = server_id
        self.zeroconf_factory = zeroconf_factory
        self.zeroconf = None
        self.info = None
        self.task = None

    async def start_when_ready(self) -> None:
        if self.task is None:
            self.task = asyncio.create_task(self._wait_and_register())

    async def _wait_and_register(self) -> None:
        for _ in range(30):
            await asyncio.sleep(0.25)
            try:
                reader, writer = await asyncio.wait_for(asyncio.open_connection(self.host, self.port), 0.5)
                writer.write(b"GET /health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
                await writer.drain()
                status = await asyncio.wait_for(reader.readline(), 1)
                writer.close()
                await writer.wait_closed()
                if status.startswith(b"HTTP/1.1 200"):
                    await asyncio.to_thread(self.register)
                    return
            except (OSError, asyncio.TimeoutError):
                continue
        LOG.error("mDNS advertisement skipped: backend did not become ready")

    def register(self) -> None:
        if self.zeroconf is not None:
            return
        self.info = ServiceInfo(
            SERVICE_TYPE,
            "Gentlee-AI." + SERVICE_TYPE,
            addresses=[ipaddress.IPv4Address(self.host).packed],
            port=self.port,
            properties={
                b"protocol": b"1",
                b"service": b"Gentlee-AI",
                b"server_id": self.server_id.encode("ascii"),
                b"health": b"/health",
                b"label": b"HP Victus",
            },
            server=f"gentlee-{self.server_id[:8]}.local.",
        )
        zc = self.zeroconf_factory(interfaces=[self.host], ip_version=IPVersion.V4Only)
        try:
            zc.register_service(self.info, allow_name_change=True)
            self.zeroconf = zc
            LOG.info("mDNS service registered on selected Wi-Fi IPv4")
        except Exception:
            zc.close()
            LOG.exception("mDNS registration failed; manual connection remains available")

    async def stop(self) -> None:
        if self.task is not None:
            self.task.cancel()
            try:
                await self.task
            except asyncio.CancelledError:
                pass
            self.task = None
        if self.zeroconf is not None:
            zc = self.zeroconf
            self.zeroconf = None
            await asyncio.to_thread(zc.unregister_service, self.info)
            await asyncio.to_thread(zc.close)
