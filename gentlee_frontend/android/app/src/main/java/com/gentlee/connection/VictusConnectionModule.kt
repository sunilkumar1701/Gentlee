package com.gentlee.connection

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkAddress
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.gentlee.R
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.URL
import java.security.SecureRandom
import java.util.ArrayDeque
import java.util.Base64
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.min

internal data class WifiLink(val network: Network, val local: Inet4Address, val prefix: Int)
internal data class VerifiedServer(val host: String, val port: Int, val serverId: String, val key: String, val fingerprint: String, val source: String)

class VictusConnectionModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context), LifecycleEventListener {
    private val logTag = "GentleeConnection"
    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private val generation = AtomicLong(0)
    private val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val nsd = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    private val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    private val preferences = context.getSharedPreferences("gentlee-victus-trust", Context.MODE_PRIVATE)
    private val pending = ArrayDeque<NsdServiceInfo>()
    private val seen = mutableSetOf<String>()
    private var discovery: NsdManager.DiscoveryListener? = null
    private var resolution: NsdManager.ServiceInfoCallback? = null
    private var multicast: WifiManager.MulticastLock? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var foreground = false
    private var resolving = false
    private var retryCount = 0
    private var current: VerifiedServer? = null
    private var candidate: VerifiedServer? = null
    private var healthTimer: Runnable? = null
    private var state = "discovering"
    private var message = "Searching for a local server"

    init {
        context.addLifecycleEventListener(this)
        val request = NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build()
        networkCallback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) { main.post { if (foreground) restartDiscovery() } }
            override fun onLost(network: Network) { main.post { if (foreground) restartDiscovery() } }
            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) { main.post { if (foreground && currentWifi() == null) restartDiscovery() } }
        }
        connectivity.registerNetworkCallback(request, networkCallback!!)
    }

    override fun getName() = "GentleeVictusConnection"

    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}

    private fun snapshot() = Arguments.createMap().apply {
        val visible = current ?: candidate
        putString("state", state)
        putString("message", message)
        putBoolean("paired", preferences.contains("server_id"))
        putString("serverId", visible?.serverId ?: preferences.getString("server_id", null))
        putString("host", visible?.host)
        putInt("port", visible?.port ?: 0)
        putString("source", visible?.source)
        putString("lastHost", preferences.getString("last_host", null))
        putInt("lastPort", preferences.getInt("last_port", 0))
        putString("fingerprint", visible?.fingerprint)
        putBoolean("backendOnline", state == "connected")
    }

    private fun emit(next: String, detail: String, candidate: VerifiedServer? = null) {
        if (candidate != null) this.candidate = candidate
        state = next
        message = detail
        Log.i(logTag, "state=$next")
        val map = snapshot()
        if (candidate != null) {
            val item = Arguments.createMap().apply {
                putString("host", candidate.host)
                putInt("port", candidate.port)
                putString("serverId", candidate.serverId)
                putString("fingerprint", candidate.fingerprint)
                putString("source", candidate.source)
            }
            map.putMap("candidate", item)
        }
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("GentleeConnection", map)
    }

    @ReactMethod fun getSnapshot(promise: Promise) { main.post { promise.resolve(snapshot()) } }
    @ReactMethod fun startDiscovery(promise: Promise) { main.post { foreground = true; restartDiscovery(); promise.resolve(snapshot()) } }
    @ReactMethod fun stopDiscovery(promise: Promise) { main.post { foreground = false; stopDiscoveryInternal(); promise.resolve(snapshot()) } }

    private fun currentWifi(): WifiLink? {
        val active = connectivity.activeNetwork?.let { connectivity.getNetworkCapabilities(it) }
        if (active?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true) return null
        for (network in connectivity.allNetworks) {
            val caps = connectivity.getNetworkCapabilities(network) ?: continue
            if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue
            val links = connectivity.getLinkProperties(network) ?: continue
            if (links.routes.none { it.isDefaultRoute && it.gateway is Inet4Address }) continue
            val address = links.linkAddresses.firstOrNull { it.address is Inet4Address && it.prefixLength in 8..30 } ?: continue
            return WifiLink(network, address.address as Inet4Address, address.prefixLength)
        }
        return null
    }

    private fun stopDiscoveryInternal() {
        generation.incrementAndGet()
        pending.clear()
        seen.clear()
        resolving = false
        resolution?.let { callback -> try { nsd.unregisterServiceInfoCallback(callback) } catch (_: Exception) {} }
        resolution = null
        discovery?.let { listener -> try { nsd.stopServiceDiscovery(listener) } catch (_: Exception) {} }
        discovery = null
        multicast?.let { lock -> if (lock.isHeld) lock.release() }
        multicast = null
        main.removeCallbacksAndMessages(null)
        healthTimer = null
    }

    private fun restartDiscovery() {
        stopDiscoveryInternal()
        current = null
        candidate = null
        val link = currentWifi()
        if (link == null) { emit("no_wifi", "Connect to an accessible local Wi-Fi network; VPN routes are unsupported"); return }
        emit("discovering", "Searching on local Wi-Fi")
        try {
            multicast = wifiManager.createMulticastLock("gentlee-nsd").apply { setReferenceCounted(false); acquire() }
            val token = generation.get()
            val listener = object : NsdManager.DiscoveryListener {
                override fun onDiscoveryStarted(serviceType: String) { Log.i(logTag, "NSD browse started") }
                override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) { Log.w(logTag, "NSD browse start failed code=$errorCode"); main.post { if (token == generation.get()) failDiscovery("Discovery could not start") } }
                override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
                override fun onDiscoveryStopped(serviceType: String) {}
                override fun onServiceFound(info: NsdServiceInfo) { main.post {
                    if (token != generation.get() || info.serviceType.trimEnd('.').lowercase().removeSuffix(".local") != "_gentlee._tcp") return@post
                    Log.i(logTag, "NSD service found")
                    if (seen.add(info.serviceName)) { pending.add(info); resolveNext(token) }
                } }
                override fun onServiceLost(info: NsdServiceInfo) { main.post {
                    Log.i(logTag, "NSD service lost")
                    seen.remove(info.serviceName)
                    if (token == generation.get()) {
                        if (current?.source == "automatic") recheckCurrent(token)
                        else if (candidate?.source == "automatic") candidate?.let { verifyCandidate(it.host, it.port, it.source, token, null, quiet = true) }
                    }
                } }
            }
            discovery = listener
            nsd.discoverServices("_gentlee._tcp.", NsdManager.PROTOCOL_DNS_SD, listener)
            tryLastKnown(token)
            main.postDelayed({ if (token == generation.get() && foreground && current == null) tryRouterDns(token) }, 2500)
            main.postDelayed({ if (token == generation.get() && current == null && state == "discovering") failDiscovery("No local server was found") }, 10000)
        } catch (error: SecurityException) { stopDiscoveryInternal(); emit("permission_denied", "Local discovery permission was denied") }
        catch (error: Exception) { stopDiscoveryInternal(); failDiscovery("Discovery is unavailable") }
    }

    private fun failDiscovery(reason: String) {
        if (current != null || !foreground) return
        emit("unreachable", reason)
        val delay = min(30000L, (2000L shl min(retryCount++, 4))) + SecureRandom().nextInt(800)
        main.postDelayed({ if (foreground && state == "unreachable") restartDiscovery() }, delay)
    }

    private fun resolveNext(token: Long) {
        if (resolving || pending.isEmpty() || token != generation.get()) return
        val info = pending.removeFirst()
        resolving = true
        emit("resolving", "Resolving local server")
        if (Build.VERSION.SDK_INT >= 34) {
            val callback = object : NsdManager.ServiceInfoCallback {
                override fun onServiceUpdated(serviceInfo: NsdServiceInfo) { main.post { if (token == generation.get()) resolved(serviceInfo, token) } }
                override fun onServiceLost() { main.post { Log.w(logTag, "NSD service lost during resolution"); finishResolve(token) } }
                override fun onServiceInfoCallbackRegistrationFailed(errorCode: Int) { main.post { Log.w(logTag, "NSD callback registration failed code=$errorCode"); finishResolve(token) } }
                override fun onServiceInfoCallbackUnregistered() {}
            }
            resolution = callback
            try { nsd.registerServiceInfoCallback(info, { task -> main.post(task) }, callback) }
            catch (_: Exception) { finishResolve(token) }
        } else {
            @Suppress("DEPRECATION")
            val listener = object : NsdManager.ResolveListener {
                override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) { main.post { Log.w(logTag, "NSD resolve failed code=$errorCode"); finishResolve(token) } }
                override fun onServiceResolved(serviceInfo: NsdServiceInfo) { main.post { if (token == generation.get()) resolved(serviceInfo, token) } }
            }
            @Suppress("DEPRECATION")
            try { nsd.resolveService(info, listener) } catch (_: Exception) { finishResolve(token) }
        }
        main.postDelayed({ if (token == generation.get() && resolving) finishResolve(token) }, 5000)
    }

    private fun finishResolve(token: Long, successful: Boolean = false) {
        if (token != generation.get()) return
        resolution?.let { try { nsd.unregisterServiceInfoCallback(it) } catch (_: Exception) {} }
        resolution = null
        resolving = false
        if (pending.isNotEmpty()) resolveNext(token)
        else if (!successful && current == null && state == "resolving") failDiscovery("Server resolution timed out")
    }

    private fun resolved(info: NsdServiceInfo, token: Long) {
        val hosts = if (Build.VERSION.SDK_INT >= 34) info.hostAddresses else listOfNotNull(info.host)
        val host = hosts.filterIsInstance<Inet4Address>().firstOrNull()?.hostAddress
        val valid = host != null && ConnectionPolicy.port(info.port)
        finishResolve(token, valid)
        if (valid) verifyCandidate(host!!, info.port, "automatic", token, null)
    }

    private fun readLimited(connection: HttpURLConnection, max: Int): String {
        connection.inputStream.use { stream ->
            val buffer = ByteArray(512)
            val output = java.io.ByteArrayOutputStream()
            while (true) {
                val count = stream.read(buffer)
                if (count < 0) break
                if (output.size() + count > max) throw IllegalArgumentException("Oversized response")
                output.write(buffer, 0, count)
            }
            return output.toString(Charsets.UTF_8.name())
        }
    }

    private fun request(network: Network, host: String, port: Int, path: String, body: String? = null): String {
        val connection = network.openConnection(URL("http://$host:$port$path")) as HttpURLConnection
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 4000
        connection.readTimeout = 4000
        connection.setRequestProperty("Accept", "application/json")
        try {
            if (body != null) {
                connection.requestMethod = "POST"
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            if (connection.responseCode != 200) throw IllegalArgumentException("Backend returned HTTP ${connection.responseCode}")
            return readLimited(connection, 2048)
        } finally { connection.disconnect() }
    }

    private fun performVerification(host: String, port: Int, source: String): VerifiedServer {
        val link = currentWifi() ?: throw IllegalStateException("No accessible Wi-Fi")
        val address = ConnectionPolicy.ipv4(host) ?: throw IllegalArgumentException("Enter a numeric IPv4 address")
        require(ConnectionPolicy.port(port) && ConnectionPolicy.onLink(address, link.local, link.prefix)) { "Server must be on the current Wi-Fi subnet" }
        val health = JSONObject(request(link.network, host, port, "/health"))
        require(health.length() == 2 && health.optString("service") == "Gentlee-AI" && health.optString("status") == "online") { "Unexpected health response" }
        val nonceBytes = ByteArray(24).also { SecureRandom().nextBytes(it) }
        val nonce = Base64.getEncoder().encodeToString(nonceBytes)
        val json = JSONObject(request(link.network, host, port, "/v1/connection/identity", JSONObject().put("nonce", nonce).toString()))
        require(json.length() == 7) { "Unexpected identity response" }
        val reply = IdentityReply(json.getInt("protocol"), json.getString("server_id"), json.getString("public_key"), json.getString("host"), json.getInt("port"), json.getString("nonce"), json.getString("signature"))
        val fingerprint = IdentityVerifier.verify(reply, nonce, host, port)
        return VerifiedServer(host, port, reply.serverId, reply.publicKey, fingerprint, source)
    }

    private fun acceptVerified(verified: VerifiedServer, token: Long) {
        val pinnedId = preferences.getString("server_id", null)
        val pinnedKey = preferences.getString("public_key", null)
        if (pinnedId == null) {
            emit("pairing_required", "Compare the full fingerprint on Victus before pairing", verified)
        } else if (pinnedId != verified.serverId || pinnedKey != verified.key) {
            if (current != null) { Log.w(logTag, "Ignoring a candidate with a different pinned identity"); return }
            current = null
            candidate = null
            emit("identity_mismatch", "Server identity differs from the trusted server")
        } else {
            candidate = null
            current = verified
            retryCount = 0
            preferences.edit().putString("last_host", verified.host).putInt("last_port", verified.port).apply()
            emit("connected", "Verified trusted server on local Wi-Fi")
            scheduleHealth(token)
        }
    }

    private fun tryLastKnown(token: Long) {
        if (!preferences.contains("server_id")) return
        val host = preferences.getString("last_host", null) ?: return
        val port = preferences.getInt("last_port", 0)
        if (ConnectionPolicy.ipv4(host) == null || !ConnectionPolicy.port(port)) return
        worker.execute {
            val verified = runCatching { performVerification(host, port, "last_known") }.getOrNull()
            main.post {
                if (token == generation.get() && foreground && current == null && verified != null &&
                    verified.serverId == preferences.getString("server_id", null) &&
                    verified.key == preferences.getString("public_key", null)) acceptVerified(verified, token)
            }
        }
    }

    private fun tryRouterDns(token: Long) {
        val link = currentWifi() ?: return
        val hostname = context.getString(R.string.victus_dns_host)
        worker.execute {
            val addresses = runCatching { link.network.getAllByName(hostname).filterIsInstance<Inet4Address>() }.getOrDefault(emptyList())
            var matched: VerifiedServer? = null
            val pinnedId = preferences.getString("server_id", null)
            val pinnedKey = preferences.getString("public_key", null)
            for (address in addresses.distinctBy { it.hostAddress }) {
                if (!ConnectionPolicy.onLink(address, link.local, link.prefix)) continue
                val ip = address.hostAddress ?: continue
                val verified = runCatching { performVerification(ip, 8000, "dns") }.getOrNull() ?: continue
                if (pinnedId != null && (verified.serverId != pinnedId || verified.key != pinnedKey)) continue
                matched = verified
                break
            }
            main.post {
                val server = matched
                if (token == generation.get() && foreground && current == null && candidate == null && server != null) {
                    Log.i(logTag, "Router DNS fallback verified a server")
                    acceptVerified(server, token)
                }
            }
        }
    }

    private fun verifyCandidate(host: String, port: Int, source: String, token: Long, promise: Promise?, quiet: Boolean = false) {
        if (!quiet) emit("checking_health", "Checking backend and server identity")
        worker.execute {
            try {
                val verified = performVerification(host, port, source)
                main.post {
                    if (token != generation.get() || !foreground) { promise?.reject("STALE", "Connection changed"); return@post }
                    val pinnedId = preferences.getString("server_id", null)
                    val pinnedKey = preferences.getString("public_key", null)
                    if (source == "manual" && pinnedId != null &&
                        (verified.serverId != pinnedId || verified.key != pinnedKey)) {
                        if (current == null) acceptVerified(verified, token)
                        promise?.reject("IDENTITY_MISMATCH", "This address does not match the trusted server")
                        return@post
                    }
                    acceptVerified(verified, token)
                    promise?.resolve(snapshot())
                }
            } catch (error: Exception) {
                main.post {
                    if (token == generation.get()) {
                        current = null
                        candidate = null
                        emit(if (currentWifi() == null) "no_wifi" else "unreachable", error.message ?: "Backend is unreachable")
                        failDiscovery("Server health or identity check failed")
                    }
                    promise?.reject("VERIFY_FAILED", error.message ?: "Verification failed")
                }
            }
        }
    }

    private fun scheduleHealth(token: Long) {
        healthTimer?.let(main::removeCallbacks)
        val task = Runnable {
            healthTimer = null
            if (token == generation.get() && foreground && current != null) recheckCurrent(token)
        }
        healthTimer = task
        main.postDelayed(task, 12000)
    }

    private fun recheckCurrent(token: Long) {
        val server = current ?: return
        verifyCandidate(server.host, server.port, server.source, token, null, quiet = true)
    }

    @ReactMethod fun verifyEndpoint(host: String, port: Int, source: String, promise: Promise) {
        main.post {
            foreground = true
            val token = generation.get()
            if (source != "manual" && source != "automatic") { promise.reject("INVALID", "Invalid connection source"); return@post }
            verifyCandidate(host.trim(), port, source, token, promise)
        }
    }

    @ReactMethod fun confirmPairing(host: String, port: Int, serverId: String, fingerprint: String, source: String, promise: Promise) {
        main.post {
            foreground = true
            if (preferences.contains("server_id")) { promise.reject("ALREADY_PAIRED", "Forget the existing server first"); return@post }
            val token = generation.get()
            worker.execute {
                try {
                    val verified = performVerification(host.trim(), port, source)
                    require(verified.serverId == serverId && verified.fingerprint == fingerprint) { "Fingerprint changed; pairing cancelled" }
                    main.post {
                        if (token != generation.get()) { promise.reject("STALE", "Network changed"); return@post }
                        preferences.edit().putString("server_id", verified.serverId).putString("public_key", verified.key)
                            .putString("fingerprint", verified.fingerprint).putString("last_host", verified.host).putInt("last_port", verified.port).apply()
                        candidate = null
                        current = verified
                        emit("connected", "Verified trusted server on local Wi-Fi")
                        scheduleHealth(token)
                        promise.resolve(snapshot())
                    }
                } catch (error: Exception) { main.post { promise.reject("PAIR_FAILED", error.message ?: "Pairing failed") } }
            }
        }
    }

    @ReactMethod fun forgetServer(promise: Promise) { main.post {
        preferences.edit().clear().apply()
        current = null
        candidate = null
        emit("discovering", "Trusted server forgotten; searching again")
        if (foreground) restartDiscovery()
        promise.resolve(snapshot())
    } }

    override fun onHostResume() { main.post { foreground = true; restartDiscovery() } }
    override fun onHostPause() { main.post { foreground = false; stopDiscoveryInternal(); current = null; candidate = null; emit("reconnecting", "App paused; server will be checked on resume") } }
    override fun onHostDestroy() { shutdown() }

    private fun shutdown() { main.post {
        foreground = false
        stopDiscoveryInternal()
        networkCallback?.let { try { connectivity.unregisterNetworkCallback(it) } catch (_: Exception) {} }
        networkCallback = null
        worker.shutdownNow()
    } }

    override fun invalidate() { shutdown(); super.invalidate() }
}
