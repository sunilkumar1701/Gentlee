package com.gentlee.connection

import java.net.Inet4Address
import java.net.InetAddress

internal object ConnectionPolicy {
    fun ipv4(value: String): Inet4Address? {
        val parts = value.split('.')
        if (parts.size != 4 || parts.any { it.isEmpty() || it.length > 3 || it.any { c -> c !in '0'..'9' } || (it.length > 1 && it[0] == '0') }) return null
        val numbers = parts.map { it.toIntOrNull() ?: return null }
        if (numbers.any { it !in 0..255 }) return null
        return InetAddress.getByAddress(numbers.map { it.toByte() }.toByteArray()) as Inet4Address
    }

    fun port(value: Int): Boolean = value in 1..65535

    fun onLink(candidate: Inet4Address, local: Inet4Address, prefix: Int): Boolean {
        if (prefix !in 8..30 || candidate.isAnyLocalAddress || candidate.isLoopbackAddress || candidate.isMulticastAddress || candidate.isLinkLocalAddress) return false
        val c = candidate.address
        val l = local.address
        if ((c[0].toInt() and 255) == 0 || (c[0].toInt() and 255) >= 224) return false
        val mask = if (prefix == 0) 0L else (0xffffffffL shl (32 - prefix)) and 0xffffffffL
        fun bits(a: ByteArray): Long = a.fold(0L) { n, b -> (n shl 8) or (b.toLong() and 255) }
        val network = bits(l) and mask
        val address = bits(c)
        return (address and mask) == network && address != network && address != (network or (mask.inv() and 0xffffffffL))
    }
}
