package id.rukunin.android.feature.authentication

import app.cash.turbine.test
import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.UserProfile
import id.rukunin.android.domain.repository.AuthRepository
import id.rukunin.android.domain.usecase.DemoLoginUseCase
import id.rukunin.android.domain.usecase.LoginUseCase
import id.rukunin.android.domain.usecase.RegisterUseCase
import io.mockk.coEvery
import io.mockk.mockk
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AuthViewModelTest {
    private val testDispatcher = StandardTestDispatcher()
    private val loginUseCase: LoginUseCase = mockk()
    private val registerUseCase: RegisterUseCase = mockk()
    private val demoLoginUseCase: DemoLoginUseCase = mockk()
    private val authRepository: AuthRepository = mockk(relaxed = true)

    @Before
    fun setup() {
        Dispatchers.setMain(testDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun `demoLogin emits Authenticated effect on success`() = runTest {
        val session = AuthSession(
            user = UserProfile("1", "local:demo", "demo@rukunin.local", "Bapak Hendra", null),
            memberships = emptyList(),
            activeMembership = null,
            linkedResident = null,
            pendingJoinRequests = emptyList(),
        )
        coEvery { demoLoginUseCase("rt_chair") } returns AppResult.Success(session)
        val vm = AuthViewModel(loginUseCase, registerUseCase, demoLoginUseCase, authRepository)

        vm.effects.test {
            vm.onAction(AuthUiAction.DemoLogin("rt_chair"))
            advanceUntilIdle()
            val effect = awaitItem()
            assertEquals(session, (effect as AuthUiEffect.Authenticated).session)
            assertFalse(vm.uiState.value.isLoading)
        }
    }

    @Test
    fun `login failure exposes server error message in uiState`() = runTest {
        coEvery { loginUseCase("a@b.com", "bad") } returns AppResult.Failure(
            AppError.UnauthorizedSession("Email atau kata sandi salah."),
        )
        val vm = AuthViewModel(loginUseCase, registerUseCase, demoLoginUseCase, authRepository)
        vm.onAction(AuthUiAction.SwitchLoginMethod(LoginMethod.EMAIL))
        vm.onAction(AuthUiAction.UpdateEmail("a@b.com"))
        vm.onAction(AuthUiAction.UpdatePassword("bad"))
        vm.onAction(AuthUiAction.Submit)
        advanceUntilIdle()

        assertEquals("Email atau kata sandi salah.", vm.uiState.value.errorMessage)
        assertFalse(vm.uiState.value.isLoading)
    }
}
