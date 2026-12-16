package id.rukunin.android.core.network

import id.rukunin.android.core.security.SessionVault
import okhttp3.Interceptor
import okhttp3.Response
import javax.inject.Inject

/**
 * Menyisipkan Bearer token dan X-Tenant-Id dari Vault terenkripsi pada setiap request terotentikasi.
 */
class AuthHeaderInterceptor @Inject constructor(
    private val sessionVault: SessionVault,
) : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val builder = original.newBuilder()

        val token = sessionVault.readAuthTokenBlocking()
        if (!token.isNullOrBlank() && original.header("Authorization") == null) {
            builder.header("Authorization", "Bearer $token")
        }

        val tenantId = sessionVault.readActiveTenantIdBlocking()
        if (!tenantId.isNullOrBlank() && original.header("X-Tenant-Id") == null) {
            builder.header("X-Tenant-Id", tenantId)
        }

        return chain.proceed(builder.build())
    }
}
