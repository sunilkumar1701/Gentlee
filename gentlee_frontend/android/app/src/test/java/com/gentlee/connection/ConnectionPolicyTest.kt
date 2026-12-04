package com.gentlee.connection

import org.junit.Assert.*
import org.junit.Test

class ConnectionPolicyTest {
    @Test fun strictLocalEndpoint() {
        val local = ConnectionPolicy.ipv4("192.168.4.2")!!
        assertTrue(ConnectionPolicy.onLink(ConnectionPolicy.ipv4("192.168.4.8")!!, local, 24))
        for (value in listOf("127.0.0.1", "192.168.5.8", "192.168.4.0", "192.168.4.255", "224.0.0.1")) {
            assertFalse(ConnectionPolicy.onLink(ConnectionPolicy.ipv4(value)!!, local, 24))
        }
        for (value in listOf("example.com", "192.168.4.08", "192.168.4.999", "192.168.4.8/path", "::1")) {
            assertNull(ConnectionPolicy.ipv4(value))
        }
        assertTrue(ConnectionPolicy.port(8000))
        assertFalse(ConnectionPolicy.port(0))
        assertFalse(ConnectionPolicy.port(65536))
    }
}
