package id.rukunin.android.core.security

import android.util.Log

/**
 * Logger aman: mencegah token Bearer, sandi, atau PII tampil pada Logcat produksi.
 */
object SafeLogger {
    fun d(tag: String, message: String) {
        if (BuildConfig.DEBUG) {
            Log.d(tag, sanitize(message))
        }
    }

    fun w(tag: String, message: String, throwable: Throwable? = null) {
        if (BuildConfig.DEBUG) {
            Log.w(tag, sanitize(message), throwable)
        }
    }

    private fun sanitize(raw: String): String =
        raw.replace(Regex("Bearer\\s+[A-Za-z0-9._-]+", RegexOption.IGNORE_CASE), "Bearer [REDACTED]")
            .replace(Regex("local\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+"), "local.[REDACTED]")
}
