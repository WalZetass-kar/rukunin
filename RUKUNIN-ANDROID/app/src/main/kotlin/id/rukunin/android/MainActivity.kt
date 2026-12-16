package id.rukunin.android

import android.graphics.Color as AndroidColor
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dagger.hilt.android.AndroidEntryPoint
import id.rukunin.android.core.designsystem.theme.RukuninTheme
import id.rukunin.android.core.security.SessionVault
import id.rukunin.android.navigation.RukuninRootHost
import id.rukunin.android.navigation.SessionViewModel

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val sessionViewModel: SessionViewModel = hiltViewModel()
            val themeMode by sessionViewModel.themeModeFlow.collectAsStateWithLifecycle()
            val systemDark = isSystemInDarkTheme()
            val darkTheme = when (themeMode) {
                SessionVault.THEME_DARK -> true
                SessionVault.THEME_LIGHT -> false
                else -> systemDark
            }

            SideEffect {
                enableEdgeToEdge(
                    statusBarStyle = if (darkTheme) {
                        SystemBarStyle.dark(AndroidColor.TRANSPARENT)
                    } else {
                        SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT)
                    },
                    navigationBarStyle = if (darkTheme) {
                        SystemBarStyle.dark(AndroidColor.TRANSPARENT)
                    } else {
                        SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT)
                    },
                )
            }

            val baseOrigin = BuildConfig.API_BASE_URL.substringBefore("/api/v1").trimEnd('/')

            RukuninTheme(darkTheme = darkTheme, baseOrigin = baseOrigin) {
                RukuninRootHost(
                    viewModel = sessionViewModel,
                    isDarkTheme = darkTheme,
                    themeMode = themeMode,
                )
            }
        }
    }
}
