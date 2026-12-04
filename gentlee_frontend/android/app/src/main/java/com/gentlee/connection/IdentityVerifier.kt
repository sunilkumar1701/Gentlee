package com.gentlee.connection

import java.math.BigInteger
import java.nio.charset.StandardCharsets
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.X509EncodedKeySpec
import java.util.Base64
import java.util.UUID

internal data class IdentityReply(
    val protocol: Int,
    val serverId: String,
    val publicKey: String,
    val host: String,
    val port: Int,
    val nonce: String,
    val signature: String,
)

internal object IdentityVerifier {
    private val p256Order = BigInteger("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551", 16)

    fun message(reply: IdentityReply): ByteArray = (
        "Gentlee-Identity-v1\n${reply.serverId}\n${reply.publicKey}\n${reply.host}\n${reply.port}\n${reply.nonce}\n"
    ).toByteArray(StandardCharsets.US_ASCII)

    private fun canonicalBase64(value: String): ByteArray {
        val bytes = Base64.getDecoder().decode(value)
        require(Base64.getEncoder().encodeToString(bytes) == value) { "Noncanonical base64" }
        return bytes
    }

    fun verify(reply: IdentityReply, expectedNonce: String, expectedHost: String, expectedPort: Int): String {
        require(reply.protocol == 1 && reply.serverId == UUID.fromString(reply.serverId).toString()) { "Invalid protocol or server ID" }
        require(reply.host == expectedHost && reply.port == expectedPort && reply.nonce == expectedNonce) { "Endpoint or nonce changed" }
        require(canonicalBase64(reply.nonce).size in 16..64) { "Invalid nonce length" }
        val der = canonicalBase64(reply.publicKey)
        require(der.size in 80..256) { "Invalid public key length" }
        val key = KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(der)) as ECPublicKey
        require(key.encoded.contentEquals(der) && key.params.order == p256Order) { "Public key must be canonical P-256" }
        val sig = canonicalBase64(reply.signature)
        require(sig.size in 64..80) { "Invalid signature length" }
        val verifier = Signature.getInstance("SHA256withECDSA")
        verifier.initVerify(key)
        verifier.update(message(reply))
        require(verifier.verify(sig)) { "Invalid signature" }
        return MessageDigest.getInstance("SHA-256").digest(der).joinToString("") { "%02X".format(it) }
    }
}
