package id.rukunin.android.domain.usecase

import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.UserProfile
import id.rukunin.android.domain.repository.AuthRepository
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.mockk
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertTrue
import org.junit.Test

class LoginUseCaseTest {
    private val authRepository: AuthRepository = mockk()
    private val useCase = LoginUseCase(authRepository)

    @Test
    fun `rejects invalid email before calling repository`() = runTest {
        val result = useCase("bukan-email", "secret123")
        assertTrue(result is AppResult.Failure && result.error is AppError.Validation)
        coVerify(exactly = 0) { authRepository.login(any(), any()) }
    }

    @Test
    fun `normalizes email and forwards valid credentials`() = runTest {
        val dummySession = AuthSession(
            user = UserProfile("1", "local:1", "warga@rukunin.local", "Warga", null),
            memberships = emptyList(),
            activeMembership = null,
            linkedResident = null,
            pendingJoinRequests = emptyList(),
        )
        coEvery { authRepository.login("warga@rukunin.local", "pass123") } returns AppResult.Success(dummySession)

        val result = useCase("  Warga@Rukunin.Local ", "pass123")
        assertTrue(result is AppResult.Success)
        coVerify(exactly = 1) { authRepository.login("warga@rukunin.local", "pass123") }
    }
}
