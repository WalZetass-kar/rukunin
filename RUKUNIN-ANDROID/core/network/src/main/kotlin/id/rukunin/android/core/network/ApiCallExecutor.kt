package id.rukunin.android.core.network

import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.network.dto.ApiErrorEnvelopeDto
import kotlinx.serialization.json.Json
import retrofit2.Response
import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class ApiCallExecutor @Inject constructor(
    private val json: Json,
) {
    suspend fun <T> execute(call: suspend () -> Response<T>): AppResult<T> {
        return try {
            val response = call()
            if (response.isSuccessful) {
                val body = response.body()
                if (body != null) {
                    AppResult.Success(body)
                } else {
                    AppResult.Failure(AppError.Unknown("Respons server kosong."))
                }
            } else {
                AppResult.Failure(parseHttpError(response.code(), response.errorBody()?.string()))
            }
        } catch (ex: UnknownHostException) {
            AppResult.Failure(AppError.NetworkUnavailable("Server RuangRT tidak terjangkau (${ex.message ?: "DNS gagal"}). Cek internet atau URL tunnel server."))
        } catch (_: ConnectException) {
            AppResult.Failure(AppError.NetworkUnavailable("Gagal terhubung ke server RuangRT. Pastikan server/tunnel sedang aktif."))
        } catch (_: SocketTimeoutException) {
            AppResult.Failure(AppError.NetworkUnavailable("Koneksi ke server RuangRT habis waktu. Coba beberapa saat lagi."))
        } catch (_: IOException) {
            AppResult.Failure(AppError.NetworkUnavailable())
        } catch (ex: Exception) {
            AppResult.Failure(AppError.Unknown(ex.message ?: "Kendala memproses respons server."))
        }
    }

    internal fun parseHttpError(httpCode: Int, rawErrorBody: String?): AppError {
        val parsed = rawErrorBody?.let { raw ->
            runCatching { json.decodeFromString<ApiErrorEnvelopeDto>(raw) }.getOrNull()
        }
        val code = parsed?.error?.code ?: "HTTP_$httpCode"
        val msg = parsed?.error?.message ?: when (httpCode) {
            401 -> "Sesi tidak valid atau telah berakhir."
            403 -> "Anda tidak memiliki izin akses."
            404 -> "Data tidak ditemukan."
            429 -> "Terlalu banyak permintaan. Coba beberapa saat lagi."
            in 500..599 -> "Server RuangRT sedang mengalami gangguan."
            else -> "Permintaan gagal ($httpCode)."
        }

        return when (httpCode) {
            401 -> AppError.UnauthorizedSession(msg)
            403 -> AppError.ForbiddenRole(msg)
            else -> AppError.ServerDomain(code = code, message = msg, httpStatus = httpCode)
        }
    }
}
