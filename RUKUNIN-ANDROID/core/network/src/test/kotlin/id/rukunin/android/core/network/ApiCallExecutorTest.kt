package id.rukunin.android.core.network

import retrofit2.converter.kotlinx.serialization.asConverterFactory
import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.network.api.RukuninAuthApi
import id.rukunin.android.core.network.dto.LoginRequestDto
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Retrofit

class ApiCallExecutorTest {
    private lateinit var server: MockWebServer
    private lateinit var api: RukuninAuthApi
    private val json = Json { ignoreUnknownKeys = true }
    private val executor = ApiCallExecutor(json)

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        api = Retrofit.Builder()
            .baseUrl(server.url("/api/v1/"))
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
            .create(RukuninAuthApi::class.java)
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun `parses Express 401 DomainError envelope as UnauthorizedSession`() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(401)
                .setBody("""{"error":{"code":"INVALID_CREDENTIALS","message":"Email atau kata sandi salah."}}"""),
        )

        val res = executor.execute { api.login(LoginRequestDto("a@b.com", "wrong")) }
        assertTrue(res is AppResult.Failure)
        val err = (res as AppResult.Failure).error
        assertTrue(err is AppError.UnauthorizedSession)
        assertEquals("Email atau kata sandi salah.", err.message)
    }

    @Test
    fun `parses camelCase AuthMeResponseDto from Express`() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """
                    {
                      "user": {"id":"u1","uid":"local:u1","email":"warga@rukunin.local","fullName":"Agus"},
                      "memberships": [{"membershipId":"m1","tenantId":"t1","role":"resident","status":"active","tenantName":"RT 04"}],
                      "activeMembership": {"membershipId":"m1","tenantId":"t1","role":"resident","status":"active","tenantName":"RT 04"},
                      "linkedResident": null,
                      "pendingJoinRequests": []
                    }
                    """.trimIndent(),
                ),
        )

        val res = executor.execute { api.getMe() }
        assertTrue(res is AppResult.Success)
        val body = (res as AppResult.Success).data
        assertEquals("Agus", body.user.fullName)
        assertEquals("resident", body.activeMembership?.role)
    }
}
