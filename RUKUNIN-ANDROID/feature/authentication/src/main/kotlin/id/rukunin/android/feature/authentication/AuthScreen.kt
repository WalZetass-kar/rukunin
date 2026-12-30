package id.rukunin.android.feature.authentication

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Login
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.designsystem.components.RukuninBrandMark
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.AuthSession

@Composable
fun AuthRoute(
    allowDemoLogin: Boolean,
    onAuthenticated: (AuthSession) -> Unit,
    isDarkTheme: Boolean = false,
    onToggleTheme: () -> Unit = {},
    viewModel: AuthViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) {
        viewModel.effects.collect { effect ->
            when (effect) {
                is AuthUiEffect.Authenticated -> onAuthenticated(effect.session)
            }
        }
    }

    AuthScreen(
        state = state,
        allowDemoLogin = allowDemoLogin,
        isDarkTheme = isDarkTheme,
        onToggleTheme = onToggleTheme,
        onAction = viewModel::onAction,
    )
}

@Composable
fun AuthScreen(
    state: AuthUiState,
    allowDemoLogin: Boolean,
    isDarkTheme: Boolean = false,
    onToggleTheme: () -> Unit = {},
    onAction: (AuthUiAction) -> Unit,
) {
    Scaffold(containerColor = RukuninColors.OffWhiteBg) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 28.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            // Top Brand Identity matching Home Figma
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    RukuninBrandMark(modifier = Modifier.size(40.dp))
                    Text(
                        text = "RuangRT",
                        style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                        color = RukuninColors.CharcoalText,
                    )
                }

                id.rukunin.android.core.designsystem.components.RukuninThemeToggleIconButton(
                    isDarkTheme = isDarkTheme,
                    onClick = onToggleTheme,
                )
            }

            // Crisp Editorial Heading
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "PORTAL WARGA & PENGURUS",
                    style = MaterialTheme.typography.labelSmall.copy(
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 0.7.sp,
                    ),
                    color = RukuninColors.SecondaryGreen,
                )
                Text(
                    text = if (state.mode == AuthMode.LOGIN) {
                        "Masuk ke lingkungan Anda."
                    } else {
                        "Buat akun RuangRT baru."
                    },
                    style = MaterialTheme.typography.headlineLarge.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.CharcoalText,
                )
                Text(
                    text = "Administrasi RT, pembayaran iuran, dan RuangRT Siaga dalam satu aplikasi.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RukuninColors.MutedSlate,
                )
            }

            // Main Clean White Card
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                color = RukuninColors.PureWhite,
                border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
                shadowElevation = 0.dp,
            ) {
                Column(modifier = Modifier.padding(18.dp)) {
                    if (state.mode == AuthMode.REGISTER) {
                        RukuninTextField(
                            value = state.fullName,
                            onValueChange = { onAction(AuthUiAction.UpdateFullName(it)) },
                            label = "Nama Lengkap",
                            placeholder = "Contoh: Budi Santoso",
                            required = true,
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        )
                        Spacer(Modifier.height(12.dp))
                        RukuninTextField(
                            value = state.phone,
                            onValueChange = { onAction(AuthUiAction.UpdatePhone(it)) },
                            label = "Nomor HP / WhatsApp (Opsional)",
                            placeholder = "0812xxxxxxxx",
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Phone,
                                imeAction = ImeAction.Next,
                            ),
                        )
                        Spacer(Modifier.height(12.dp))
                    }

                    RukuninTextField(
                        value = state.email,
                        onValueChange = { onAction(AuthUiAction.UpdateEmail(it)) },
                        label = "Alamat Email",
                        placeholder = "Contoh: nama@email.com",
                        required = true,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Email,
                            imeAction = ImeAction.Next,
                        ),
                    )

                    Spacer(Modifier.height(12.dp))

                    RukuninTextField(
                        value = state.password,
                        onValueChange = { onAction(AuthUiAction.UpdatePassword(it)) },
                        label = "Kata Sandi",
                        placeholder = "Minimal 6 karakter",
                        required = true,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = ImeAction.Done,
                        ),
                        visualTransformation = if (state.passwordVisible) {
                            VisualTransformation.None
                        } else {
                            PasswordVisualTransformation()
                        },
                        trailingIcon = {
                            IconButton(onClick = { onAction(AuthUiAction.TogglePasswordVisibility) }) {
                                Icon(
                                    imageVector = if (state.passwordVisible) {
                                        Icons.Rounded.VisibilityOff
                                    } else {
                                        Icons.Rounded.Visibility
                                    },
                                    contentDescription = "Tampilkan atau sembunyikan kata sandi",
                                    tint = RukuninColors.MutedSlate,
                                )
                            }
                        },
                    )

                    if (state.errorMessage != null) {
                        Spacer(Modifier.height(14.dp))
                        RukuninCard(
                            borderColor = RukuninColors.EmergencyRed,
                            containerColor = RukuninColors.EmergencyTint,
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.ErrorOutline,
                                    contentDescription = null,
                                    tint = RukuninColors.EmergencyRedDark,
                                    modifier = Modifier.size(18.dp),
                                )
                                Text(
                                    text = state.errorMessage,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = RukuninColors.EmergencyRedDark,
                                )
                            }
                        }
                    }

                    Spacer(Modifier.height(18.dp))

                    if (state.mode == AuthMode.REGISTER) {
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp),
                            color = RukuninColors.PrimaryTint,
                            border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
                        ) {
                            Text(
                                text = "Setelah akun terdaftar, Anda dapat langsung memilih Daftarkan RT Baru (Pengurus) atau Gabung Pakai Kode Undangan (Warga).",
                                style = MaterialTheme.typography.bodySmall,
                                color = RukuninColors.ForestGreen,
                                modifier = Modifier.padding(12.dp),
                            )
                        }
                        Spacer(Modifier.height(14.dp))
                    }

                    RukuninPrimaryButton(
                        text = if (state.mode == AuthMode.LOGIN) "Masuk Aplikasi" else "Buat Akun Sekarang",
                        leadingIcon = if (state.mode == AuthMode.LOGIN) Icons.AutoMirrored.Rounded.Login else Icons.Rounded.PersonAdd,
                        isLoading = state.isLoading,
                        modifier = Modifier.heightIn(min = 52.dp),
                        onClick = { onAction(AuthUiAction.Submit) },
                    )

                    Spacer(Modifier.height(14.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = if (state.mode == AuthMode.LOGIN) "Belum punya akun? " else "Sudah punya akun? ",
                            style = MaterialTheme.typography.bodySmall,
                            color = RukuninColors.MutedSlate,
                        )
                        Text(
                            text = if (state.mode == AuthMode.LOGIN) "Daftar" else "Masuk",
                            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold),
                            color = RukuninColors.ForestGreen,
                            modifier = Modifier
                                .clickable {
                                    onAction(
                                        AuthUiAction.SwitchMode(
                                            if (state.mode == AuthMode.LOGIN) AuthMode.REGISTER else AuthMode.LOGIN,
                                        ),
                                    )
                                }
                                .padding(vertical = 4.dp, horizontal = 2.dp),
                        )
                    }
                }
            }

            if (allowDemoLogin) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        HorizontalDivider(modifier = Modifier.weight(1f), color = RukuninColors.HairlineBorder)
                        Text(
                            text = "Akses Demo (Hanya Baca / Read-Only)",
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = RukuninColors.MutedSlate,
                        )
                        HorizontalDivider(modifier = Modifier.weight(1f), color = RukuninColors.HairlineBorder)
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        DemoRolePill(
                            title = "Ketua RT Demo",
                            subtitle = "Pengurus & Kas",
                            enabled = !state.isLoading,
                            onClick = { onAction(AuthUiAction.DemoLogin("rt_chair")) },
                            modifier = Modifier.weight(1f),
                        )
                        DemoRolePill(
                            title = "Warga Demo",
                            subtitle = "Portal & Bayar",
                            enabled = !state.isLoading,
                            onClick = { onAction(AuthUiAction.DemoLogin("resident")) },
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun DemoRolePill(
    title: String,
    subtitle: String,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 56.dp),
        shape = RoundedCornerShape(12.dp),
        color = RukuninColors.PureWhite,
        border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                color = RukuninColors.ForestGreen,
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.labelSmall,
                color = RukuninColors.MutedSlate,
            )
        }
    }
}
