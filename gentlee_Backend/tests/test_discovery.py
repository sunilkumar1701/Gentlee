import asyncio
import unittest

from app.services.discovery import DiscoveryPublisher, SERVICE_TYPE


class FakeZeroconf:
    instances = []

    def __init__(self, **kwargs):
        self.kwargs = kwargs
        self.registered = []
        self.unregistered = []
        self.closed = False
        self.instances.append(self)

    def register_service(self, info, **kwargs):
        self.registered.append(info)

    def unregister_service(self, info):
        self.unregistered.append(info)

    def close(self):
        self.closed = True


class DiscoveryTest(unittest.IsolatedAsyncioTestCase):
    async def test_register_once_and_unregister(self):
        FakeZeroconf.instances.clear()
        publisher = DiscoveryPublisher("192.0.2.5", 8000, "00000000-0000-4000-8000-000000000001", FakeZeroconf)
        publisher.register()
        publisher.register()
        self.assertEqual(len(FakeZeroconf.instances), 1)
        zc = FakeZeroconf.instances[0]
        self.assertEqual(zc.kwargs["interfaces"], ["192.0.2.5"])
        self.assertEqual(zc.registered[0].type, SERVICE_TYPE)
        self.assertEqual(zc.registered[0].port, 8000)
        self.assertEqual(zc.registered[0].parsed_addresses(), ["192.0.2.5"])
        await publisher.stop()
        self.assertEqual(zc.unregistered, zc.registered)
        self.assertTrue(zc.closed)


if __name__ == "__main__":
    unittest.main()
