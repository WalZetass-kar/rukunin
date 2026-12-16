package id.rukunin.android.core.common

/**
 * Taksonomi error standar di seluruh modul domain, data, dan UI Rukunin.
 */
sealed interface AppError {
    val message: String

    data class NetworkUnavailable(
        override val message: String = "Tidak ada koneksi internet. Periksa jaringan Anda."
    ) : AppError

    data class ServerDomain(
        val code: String,
        override val message: String,
        val httpStatus: Int = 400
    ) : AppError

    data class UnauthorizedSession(
        override val message: String = "Sesi Anda telah berakhir. Silakan masuk kembali."
    ) : AppError

    data class ForbiddenRole(
        override val message: String = "Anda tidak memiliki izin untuk tindakan ini."
    ) : AppError

    data class Validation(
        override val message: String,
        val fieldErrors: Map<String, String> = emptyMap()
    ) : AppError

    data class Unknown(
        override val message: String = "Terjadi kendala tak terduga."
    ) : AppError
}

sealed interface AppResult<out T> {
    data class Success<T>(val data: T) : AppResult<T>
    data class Failure(val error: AppError) : AppResult<Nothing>
}

inline fun <T, R> AppResult<T>.map(transform: (T) -> R): AppResult<R> = when (this) {
    is AppResult.Success -> AppResult.Success(transform(data))
    is AppResult.Failure -> this
}
