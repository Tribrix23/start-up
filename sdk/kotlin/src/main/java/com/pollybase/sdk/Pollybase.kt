package com.pollybase.sdk

import java.io.IOException
import java.net.URI
import java.net.URLEncoder
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject
import org.json.JSONTokener

class PollybaseException(val status: Int) : IOException("Application API request failed ($status)")

/** Blocking Android client. Run calls on Dispatchers.IO or another background thread. */
class Pollybase(appOrigin: String, private val token: () -> String) {
    private val origin = URI(appOrigin).also {
        require(it.scheme == "https" && it.host != null && it.userInfo == null &&
            it.path in listOf("", "/") && it.query == null && it.fragment == null)
    }

    fun get(resource: String, query: Map<String, String> = emptyMap()) = request("GET", resource, query)
    fun post(resource: String, body: JSONObject) = request("POST", resource, body = body)
    fun put(resource: String, body: JSONObject) = request("PUT", resource, body = body)
    fun delete(resource: String) = request("DELETE", resource)

    private fun request(method: String, resource: String, query: Map<String,String> = emptyMap(),
                        body: JSONObject? = null): Any? {
        require(resource.split('/').all { it.matches(Regex("[A-Za-z0-9_-]+")) })
        val session = token()
        require(session.matches(Regex("[!-~]+")) && !Regex("^pb_(dev|prod|pat)_").containsMatchIn(session))
        val params = query.entries.joinToString("&") {
            URLEncoder.encode(it.key, "UTF-8") + "=" + URLEncoder.encode(it.value, "UTF-8")
        }
        val path = "/api/" + resource + if (params.isEmpty()) "" else "?" + params
        val conn = origin.resolve(path).toURL().openConnection() as HttpsURLConnection
        try {
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 5000
            conn.readTimeout = 22000
            conn.useCaches = false
            conn.requestMethod = method
            conn.setRequestProperty("Authorization", "Bearer $session")
            conn.setRequestProperty("Accept", "application/json")
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val status = conn.responseCode
            if (status !in 200..299) throw PollybaseException(status)
            if (status == 204) return null
            return JSONTokener(conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }).nextValue()
        } finally { conn.disconnect() }
    }
}
