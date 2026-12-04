package com.gentlee.connection

import org.junit.Assert.*
import org.junit.Test
import java.security.KeyPairGenerator
import java.security.SecureRandom
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import java.util.Base64

class IdentityVerifierTest {
    @Test fun verifiesProofAndRejectsChanges() {
        val generator = KeyPairGenerator.getInstance("EC")
        generator.initialize(ECGenParameterSpec("secp256r1"))
        val pair = generator.generateKeyPair()
        val nonceBytes = ByteArray(24).also { SecureRandom().nextBytes(it) }
        val nonce = Base64.getEncoder().encodeToString(nonceBytes)
        val unsigned = IdentityReply(1, "00000000-0000-4000-8000-000000000001", Base64.getEncoder().encodeToString(pair.public.encoded), "192.168.4.8", 8000, nonce, "")
        val signer = Signature.getInstance("SHA256withECDSA")
        signer.initSign(pair.private)
        signer.update(IdentityVerifier.message(unsigned))
        val proof = unsigned.copy(signature = Base64.getEncoder().encodeToString(signer.sign()))
        assertEquals(64, IdentityVerifier.verify(proof, nonce, proof.host, proof.port).length)
        assertThrows(IllegalArgumentException::class.java) { IdentityVerifier.verify(proof, nonce, "192.168.4.9", 8000) }
        assertThrows(IllegalArgumentException::class.java) { IdentityVerifier.verify(proof.copy(host = "192.168.4.9"), nonce, "192.168.4.9", 8000) }
        assertThrows(IllegalArgumentException::class.java) { IdentityVerifier.verify(proof, Base64.getEncoder().encodeToString(ByteArray(24)), proof.host, 8000) }
    }
}
