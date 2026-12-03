package com.gentlee.local

import androidx.annotation.Keep
import org.json.JSONObject

@Keep
internal class LocalEngine(private val emit: (String) -> Unit) {
    init { System.loadLibrary("gentlee_inference") }
    private external fun runNative(id: Long, input: ByteArray): ByteArray
    external fun cancelNative(id: Long)
    external fun unloadNative()
    fun snapshot(bytes: ByteArray) = emit(bytes.toString(Charsets.UTF_8))
    fun run(id: Long, request: JSONObject): JSONObject =
        JSONObject(runNative(id, request.toString().toByteArray(Charsets.UTF_8)).toString(Charsets.UTF_8))
}
