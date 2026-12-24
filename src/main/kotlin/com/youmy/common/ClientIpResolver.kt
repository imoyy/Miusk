package com.youmy.common

import io.ktor.server.application.ApplicationCall
import io.ktor.server.plugins.origin
import org.slf4j.LoggerFactory
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress

/**
 * Resolves the effective client IP address without blindly trusting spoofable proxy headers.
 * X-Forwarded-For is only consulted when the direct peer matches [trustedProxies], and hops
 * are walked from right to left skipping trusted proxies.
 */
class ClientIpResolver(
    trustedProxies: List<String>,
) {
    private val matchers: List<CidrMatcher> = buildMatchers(trustedProxies)

    fun resolve(call: ApplicationCall): String {
        val remoteHost = normalizeHost(call.request.origin.remoteHost)
        if (matchers.isEmpty() || !isTrusted(remoteHost)) {
            return remoteHost.take(MAX_IP_LENGTH)
        }

        val forwarded = call.request.headers["X-Forwarded-For"]
            ?.split(',')
            ?.map { normalizeHost(it) }
            ?.filter { it.isNotEmpty() }
            .orEmpty()
        if (forwarded.isEmpty()) {
            return remoteHost.take(MAX_IP_LENGTH)
        }

        for (idx in forwarded.indices.reversed()) {
            val hop = forwarded[idx]
            if (!isTrusted(hop)) {
                return hop.take(MAX_IP_LENGTH)
            }
        }
        return forwarded.first().take(MAX_IP_LENGTH)
    }

    internal fun isTrusted(host: String): Boolean {
        if (host.isEmpty()) return false
        val effectiveHost = if (host.equals("localhost", ignoreCase = true)) "127.0.0.1" else host
        val addr = parseLiteralAddress(effectiveHost) ?: return false
        return matchers.any { it.matches(addr) }
    }

    private fun buildMatchers(entries: List<String>): List<CidrMatcher> {
        val result = mutableListOf<CidrMatcher>()
        for (raw in entries) {
            val trimmed = raw.trim()
            if (trimmed.isEmpty()) continue
            if (trimmed.equals("localhost", ignoreCase = true)) {
                result += CidrMatcher(InetAddress.getByAddress(byteArrayOf(127, 0, 0, 1)).address, 32)
                result += CidrMatcher(
                    byteArrayOf(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1),
                    128,
                )
                continue
            }
            val parsed = parseCidr(trimmed)
            if (parsed != null) {
                result += parsed
            } else {
                logger.warn("Ignoring invalid MIUSK_TRUSTED_PROXIES entry: {}", trimmed)
            }
        }
        return result
    }

    private fun parseCidr(spec: String): CidrMatcher? {
        val slash = spec.indexOf('/')
        val hostPart = normalizeHost(if (slash >= 0) spec.substring(0, slash) else spec)
        val addr = parseLiteralAddress(hostPart) ?: return null
        val maxBits = addr.size * 8
        val prefixBits = if (slash >= 0) {
            val rawBits = spec.substring(slash + 1).trim().toIntOrNull() ?: return null
            if (rawBits !in 0..maxBits) return null
            rawBits
        } else {
            maxBits
        }
        return CidrMatcher(addr, prefixBits)
    }

    private fun parseLiteralAddress(host: String): ByteArray? {
        val normalized = normalizeHost(host)
        if (!isLiteralIp(normalized)) return null
        return runCatching {
            val inet = InetAddress.getByName(normalized)
            when (inet) {
                is Inet4Address -> inet.address
                is Inet6Address -> normalizeIpv6Bytes(inet.address)
                else -> null
            }
        }.getOrNull()
    }

    private fun normalizeIpv6Bytes(bytes: ByteArray): ByteArray {
        // Collapse IPv4-mapped IPv6 addresses (::ffff:a.b.c.d) to their 4-byte IPv4 form.
        if (bytes.size == 16 &&
            (0 until 10).all { bytes[it].toInt() == 0 } &&
            bytes[10] == 0xFF.toByte() &&
            bytes[11] == 0xFF.toByte()
        ) {
            return bytes.copyOfRange(12, 16)
        }
        return bytes
    }

    private fun isLiteralIp(host: String): Boolean {
        if (host.isEmpty() || host.length > 45) return false
        return if (host.contains(':')) {
            host.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' || it == ':' || it == '.' }
        } else {
            host.all { it in '0'..'9' || it == '.' } && host.count { it == '.' } == 3
        }
    }

    private fun normalizeHost(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            return trimmed.substring(1, trimmed.length - 1).substringBefore('%')
        }
        return trimmed.substringBefore('%')
    }

    private class CidrMatcher(
        private val network: ByteArray,
        private val prefixBits: Int,
    ) {
        fun matches(candidate: ByteArray): Boolean {
            if (candidate.size != network.size) return false
            val fullBytes = prefixBits / 8
            for (i in 0 until fullBytes) {
                if (candidate[i] != network[i]) return false
            }
            val remainingBits = prefixBits % 8
            if (remainingBits > 0) {
                val mask = (0xFF shl (8 - remainingBits)) and 0xFF
                if ((candidate[fullBytes].toInt() and mask) != (network[fullBytes].toInt() and mask)) {
                    return false
                }
            }
            return true
        }
    }

    companion object {
        private val logger = LoggerFactory.getLogger(ClientIpResolver::class.java)
        private const val MAX_IP_LENGTH = 64
    }
}
