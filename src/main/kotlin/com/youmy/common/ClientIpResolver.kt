package com.youmy.common

import io.ktor.server.application.ApplicationCall
import io.ktor.server.plugins.origin
import org.slf4j.LoggerFactory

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
        if (host.equals("localhost", ignoreCase = true)) {
            return matchers.any { it.matches(IPV4_LOOPBACK) || it.matches(IPV6_LOOPBACK) }
        }
        val addr = parseLiteralAddress(host) ?: return false
        return matchers.any { it.matches(addr) }
    }

    private fun buildMatchers(entries: List<String>): List<CidrMatcher> {
        val result = mutableListOf<CidrMatcher>()
        for (raw in entries) {
            val trimmed = raw.trim()
            if (trimmed.isEmpty()) continue
            if (trimmed.equals("localhost", ignoreCase = true)) {
                result += CidrMatcher(IPV4_LOOPBACK, 32)
                result += CidrMatcher(IPV6_LOOPBACK, 128)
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

    /**
     * Parses literal IPv4/IPv6 addresses purely in memory without calling InetAddress.getByName,
     * preventing malformed X-Forwarded-For values from triggering blocking DNS lookups.
     */
    internal fun parseLiteralAddress(host: String): ByteArray? {
        val normalized = normalizeHost(host)
        if (normalized.isEmpty() || normalized.length > 45) return null
        return if (normalized.contains(':')) {
            parseIpv6(normalized)?.let(::normalizeIpv6Bytes)
        } else {
            parseIpv4(normalized)
        }
    }

    private fun parseIpv4(host: String): ByteArray? {
        val parts = host.split('.')
        if (parts.size != 4) return null
        val out = ByteArray(4)
        for (i in 0 until 4) {
            val part = parts[i]
            if (part.isEmpty() || part.length > 3) return null
            if (part.length > 1 && part[0] == '0') return null
            var value = 0
            for (ch in part) {
                if (ch !in '0'..'9') return null
                value = value * 10 + (ch - '0')
            }
            if (value !in 0..255) return null
            out[i] = value.toByte()
        }
        return out
    }

    private fun parseIpv6(host: String): ByteArray? {
        val doubleColonIndex = host.indexOf("::")
        if (doubleColonIndex >= 0 && host.indexOf("::", doubleColonIndex + 2) >= 0) return null

        val leftGroups = if (doubleColonIndex >= 0) {
            parseIpv6Groups(host.substring(0, doubleColonIndex), allowTrailingIpv4 = false) ?: return null
        } else {
            parseIpv6Groups(host, allowTrailingIpv4 = true) ?: return null
        }

        val rightGroups = if (doubleColonIndex >= 0) {
            parseIpv6Groups(host.substring(doubleColonIndex + 2), allowTrailingIpv4 = true) ?: return null
        } else {
            emptyList()
        }

        val totalGroups = leftGroups.size + rightGroups.size
        if (doubleColonIndex >= 0) {
            if (totalGroups >= 8) return null
        } else {
            if (totalGroups != 8) return null
        }

        val out = ByteArray(16)
        var pos = 0
        for (group in leftGroups) {
            out[pos++] = (group ushr 8).toByte()
            out[pos++] = (group and 0xFF).toByte()
        }
        pos += (8 - totalGroups) * 2
        for (group in rightGroups) {
            out[pos++] = (group ushr 8).toByte()
            out[pos++] = (group and 0xFF).toByte()
        }
        return out
    }

    private fun parseIpv6Groups(segment: String, allowTrailingIpv4: Boolean): List<Int>? {
        if (segment.isEmpty()) return emptyList()
        val parts = segment.split(':')
        val groups = ArrayList<Int>(parts.size + 1)
        for (idx in parts.indices) {
            val part = parts[idx]
            if (part.isEmpty()) return null
            if (allowTrailingIpv4 && idx == parts.lastIndex && part.contains('.')) {
                val ipv4 = parseIpv4(part) ?: return null
                groups += ((ipv4[0].toInt() and 0xFF) shl 8) or (ipv4[1].toInt() and 0xFF)
                groups += ((ipv4[2].toInt() and 0xFF) shl 8) or (ipv4[3].toInt() and 0xFF)
            } else {
                if (part.length > 4) return null
                var value = 0
                for (ch in part) {
                    val digit = when (ch) {
                        in '0'..'9' -> ch - '0'
                        in 'a'..'f' -> ch - 'a' + 10
                        in 'A'..'F' -> ch - 'A' + 10
                        else -> return null
                    }
                    value = (value shl 4) or digit
                }
                groups += value
            }
        }
        return groups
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
        private val IPV4_LOOPBACK = byteArrayOf(127, 0, 0, 1)
        private val IPV6_LOOPBACK = byteArrayOf(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1)
    }
}
