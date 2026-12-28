package id.rukunin.android.domain.usecase

import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.InvitationPreview
import id.rukunin.android.domain.repository.AuthRepository
import javax.inject.Inject

class LoginUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    private val emailRegex = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

    suspend operator fun invoke(email: String, password: String): AppResult<AuthSession> {
        val cleanEmail = email.trim().lowercase()
        if (!emailRegex.matches(cleanEmail)) {
            return AppResult.Failure(AppError.Validation("Format alamat email tidak valid."))
        }
        if (password.isBlank()) {
            return AppResult.Failure(AppError.Validation("Kata sandi wajib diisi."))
        }
        return authRepository.login(cleanEmail, password)
    }
}

class RegisterUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    private val emailRegex = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

    suspend operator fun invoke(
        fullName: String,
        email: String,
        phone: String?,
        password: String,
    ): AppResult<AuthSession> {
        val cleanName = fullName.trim()
        val cleanEmail = email.trim().lowercase()
        if (cleanName.length < 2) {
            return AppResult.Failure(AppError.Validation("Nama lengkap minimal 2 karakter."))
        }
        if (!emailRegex.matches(cleanEmail)) {
            return AppResult.Failure(AppError.Validation("Format alamat email tidak valid."))
        }
        if (password.length < 6) {
            return AppResult.Failure(AppError.Validation("Kata sandi minimal 6 karakter."))
        }
        return authRepository.register(cleanEmail, password, cleanName, phone?.trim()?.takeIf { it.isNotEmpty() })
    }
}

class DemoLoginUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    suspend operator fun invoke(role: String): AppResult<AuthSession> {
        val safeRole = if (role == "resident") "resident" else "rt_chair"
        return authRepository.demoLogin(safeRole)
    }
}

class RestoreSessionUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    suspend operator fun invoke(): AppResult<AuthSession?> {
        if (!authRepository.hasStoredSession()) {
            return AppResult.Success(null)
        }
        return when (val result = authRepository.fetchCurrentSession()) {
            is AppResult.Success -> AppResult.Success(result.data)
            is AppResult.Failure -> {
                if (result.error is AppError.UnauthorizedSession) {
                    authRepository.logout()
                    AppResult.Success(null)
                } else {
                    result
                }
            }
        }
    }
}

class ValidateInvitationUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    suspend operator fun invoke(code: String): AppResult<InvitationPreview> {
        val clean = code.trim()
        if (clean.length < 4) {
            return AppResult.Failure(AppError.Validation("Masukkan kode undangan yang valid."))
        }
        return authRepository.validateInvitation(clean)
    }
}

class SubmitJoinRequestUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    suspend operator fun invoke(
        code: String,
        fullName: String,
        phone: String?,
        houseCode: String?,
        note: String?,
        latitude: Double? = null,
        longitude: Double? = null,
    ): AppResult<AuthSession> {
        if (fullName.trim().length < 2) {
            return AppResult.Failure(AppError.Validation("Nama lengkap minimal 2 karakter."))
        }
        return authRepository.submitJoinRequest(
            code = code.trim(),
            fullName = fullName.trim(),
            phone = phone?.trim()?.takeIf { it.isNotEmpty() },
            requestedHouseCode = houseCode?.trim()?.takeIf { it.isNotEmpty() },
            note = note?.trim()?.takeIf { it.isNotEmpty() },
            latitude = latitude,
            longitude = longitude,
        )
    }
}

class CreateTenantUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    suspend operator fun invoke(
        name: String,
        address: String?,
        district: String?,
        city: String?,
        creatorPhone: String?,
        setupDefaults: Boolean = true,
    ): AppResult<AuthSession> {
        if (name.trim().length < 3) {
            return AppResult.Failure(AppError.Validation("Nama lingkungan RT/RW minimal 3 karakter."))
        }
        return authRepository.createTenant(
            name = name.trim(),
            address = address?.trim()?.takeIf { it.isNotEmpty() },
            district = district?.trim()?.takeIf { it.isNotEmpty() },
            city = city?.trim()?.takeIf { it.isNotEmpty() },
            creatorPhone = creatorPhone?.trim()?.takeIf { it.isNotEmpty() },
            setupDefaults = setupDefaults,
        )
    }
}

class CreateDemoWorkspaceUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    suspend operator fun invoke(): AppResult<AuthSession> = authRepository.createDemoWorkspace()
}

class SwitchTenantUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    suspend operator fun invoke(tenantId: String): AppResult<AuthSession> = authRepository.switchTenant(tenantId)
}

class LogoutUseCase @Inject constructor(
    private val authRepository: AuthRepository,
) {
    suspend operator fun invoke() = authRepository.logout()
}
