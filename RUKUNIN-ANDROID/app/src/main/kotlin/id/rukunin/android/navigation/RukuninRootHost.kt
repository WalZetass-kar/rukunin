package id.rukunin.android.navigation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.ManageAccounts
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.Newspaper
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.RadioButtonChecked
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.BuildConfig
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninMenuListItem
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninSessionRestoreSkeleton
import id.rukunin.android.core.designsystem.components.RukuninSubScreenTopBar
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.ConnectivitySnapshot
import id.rukunin.android.domain.model.UserRole
import id.rukunin.android.feature.announcements.AnnouncementsRoute
import id.rukunin.android.feature.announcements.NewsRoute
import id.rukunin.android.feature.authentication.AuthRoute
import id.rukunin.android.feature.dashboard.DashboardRoute
import id.rukunin.android.feature.dashboard.ResidentHistoryRoute
import id.rukunin.android.feature.finance.FinanceRoute
import id.rukunin.android.feature.onboarding.OnboardingRoute
import id.rukunin.android.feature.payment.BillingPaymentRoute
import id.rukunin.android.feature.profile.AccountSummaryHeaderCard
import id.rukunin.android.feature.profile.LogoutConfirmationDialog
import id.rukunin.android.feature.profile.ProfileEditContent
import id.rukunin.android.feature.profile.QrisSettingsContent
import id.rukunin.android.feature.profile.RtManagementContent
import id.rukunin.android.feature.profile.TenantSwitchContent
import id.rukunin.android.feature.residents.ResidentsRoute
import id.rukunin.android.feature.siaga.dashboard.SiagaDashboardRoute
import id.rukunin.android.service.SiagaForegroundService

private enum class FigmaTab(val label: String, val icon: ImageVector) {
    HOME("Beranda", Icons.Rounded.Home),
    BILLING("Tagihan", Icons.AutoMirrored.Rounded.ReceiptLong),
    HISTORY("Riwayat", Icons.Rounded.History),
    SIAGA("Siaga", Icons.Rounded.RadioButtonChecked),
    PROFILE("Profil", Icons.Rounded.Person),
}

private enum class ProfileHubRoute {
    MENU_HUB,
    RESIDENTS,
    HOUSE_MAP,
    RT_MANAGEMENT,
    ANNOUNCEMENTS,
    NEWS,
    EDIT_PROFILE,
    QRIS_SETTINGS,
    SWITCH_TENANT,
}

@Composable
fun RukuninRootHost(
    viewModel: SessionViewModel = hiltViewModel(),
    isDarkTheme: Boolean = false,
    themeMode: String = "system",
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val connectivity by viewModel.connectivityFlow.collectAsStateWithLifecycle()

    when (val s = state) {
        RootDestinationState.Restoring -> {
            Scaffold(containerColor = RukuninColors.OffWhiteBg) { inner ->
                RukuninSessionRestoreSkeleton(modifier = Modifier.padding(inner))
            }
        }

        is RootDestinationState.RestoreError -> {
            Scaffold(containerColor = RukuninColors.OffWhiteBg) { inner ->
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(inner)
                        .padding(20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    RukuninCard {
                        Text("Gagal Memuat Sesi", style = MaterialTheme.typography.titleLarge)
                        Spacer(Modifier.height(8.dp))
                        Text(s.message, color = RukuninColors.MutedSlate)
                        Spacer(Modifier.height(16.dp))
                        RukuninPrimaryButton(text = "Coba Lagi", onClick = viewModel::restore)
                        Spacer(Modifier.height(8.dp))
                        RukuninSecondaryButton(text = "Masuk Akun Lain", onClick = viewModel::logout)
                    }
                }
            }
        }

        RootDestinationState.Unauthenticated -> {
            AuthRoute(
                allowDemoLogin = BuildConfig.ALLOW_DEMO_LOGIN,
                isDarkTheme = isDarkTheme,
                onToggleTheme = { viewModel.toggleDarkLight(isDarkTheme) },
                onAuthenticated = viewModel::onSessionAuthenticated,
            )
        }

        is RootDestinationState.NeedsOnboarding -> {
            OnboardingRoute(
                session = s.session,
                allowDemoWorkspace = BuildConfig.ALLOW_DEMO_LOGIN,
                isDarkTheme = isDarkTheme,
                onToggleTheme = { viewModel.toggleDarkLight(isDarkTheme) },
                onSessionUpdated = viewModel::onSessionAuthenticated,
                onLoggedOut = viewModel::logout,
            )
        }

        is RootDestinationState.ActiveSession -> {
            RukuninMainShell(
                session = s.session,
                connectivity = connectivity,
                isDarkTheme = isDarkTheme,
                themeMode = themeMode,
                onSelectThemeMode = viewModel::setThemeMode,
                onToggleTheme = { viewModel.toggleDarkLight(isDarkTheme) },
                onRefreshSession = viewModel::restore,
                onSwitchTenant = viewModel::switchTenant,
                onLogout = viewModel::logout,
            )
        }
    }
}

@Composable
private fun RukuninMainShell(
    session: AuthSession,
    connectivity: ConnectivitySnapshot,
    isDarkTheme: Boolean,
    themeMode: String,
    onSelectThemeMode: (String) -> Unit,
    onToggleTheme: () -> Unit,
    onRefreshSession: () -> Unit,
    onSwitchTenant: (String) -> Unit,
    onLogout: () -> Unit,
) {
    val active = session.activeMembership!!
    val isManagement = active.role.isManagement

    var selectedTab by rememberSaveable(active.tenantId, active.role) { mutableStateOf(FigmaTab.HOME) }
    var profileSubRoute by rememberSaveable(active.tenantId, active.role) { mutableStateOf(ProfileHubRoute.MENU_HUB) }
    var isSiagaFullScreen by rememberSaveable(active.tenantId, active.role) { mutableStateOf(false) }
    var quickAddFinanceNonce by rememberSaveable { mutableIntStateOf(0) }

    Scaffold(
        containerColor = RukuninColors.OffWhiteBg,
        bottomBar = {
            if (!(selectedTab == FigmaTab.SIAGA && isSiagaFullScreen)) {
                NavigationBar(containerColor = RukuninColors.PureWhite) {
                    FigmaTab.entries.forEach { tab ->
                        NavigationBarItem(
                            selected = selectedTab == tab,
                            onClick = {
                                if (tab == FigmaTab.PROFILE && selectedTab == FigmaTab.PROFILE) {
                                    profileSubRoute = ProfileHubRoute.MENU_HUB
                                }
                                if (tab != FigmaTab.SIAGA) {
                                    isSiagaFullScreen = false
                                }
                                selectedTab = tab
                            },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = RukuninColors.SecondaryGreen,
                                selectedTextColor = RukuninColors.SecondaryGreen,
                                indicatorColor = RukuninColors.PrimaryTint,
                                unselectedIconColor = RukuninColors.MutedSlate,
                                unselectedTextColor = RukuninColors.MutedSlate,
                            ),
                        )
                    }
                }
            }
        },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            if (!connectivity.hasValidatedInternet) {
                Surface(
                    color = RukuninColors.WarningTint,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.CloudOff,
                            contentDescription = null,
                            tint = RukuninColors.WarningAmber,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "${connectivity.mode.labelId} • Mode baca-saja (mutasi kas/bayar butuh internet).",
                            style = MaterialTheme.typography.labelSmall,
                            color = RukuninColors.WarningAmber,
                        )
                    }
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
            ) {
                when (selectedTab) {
                    FigmaTab.HOME -> DashboardRoute(
                        session = session,
                        isDarkTheme = isDarkTheme,
                        onToggleTheme = onToggleTheme,
                        onNavigateToBilling = { selectedTab = FigmaTab.BILLING },
                        onNavigateToResidents = {
                            profileSubRoute = ProfileHubRoute.RESIDENTS
                            selectedTab = FigmaTab.PROFILE
                        },
                        onNavigateToFinanceAdd = {
                            quickAddFinanceNonce += 1
                            selectedTab = FigmaTab.HISTORY
                        },
                        onNavigateToFinance = { selectedTab = FigmaTab.HISTORY },
                        onNavigateToSiaga = { selectedTab = FigmaTab.SIAGA },
                        onNavigateToAnnouncements = {
                            profileSubRoute = ProfileHubRoute.ANNOUNCEMENTS
                            selectedTab = FigmaTab.PROFILE
                        },
                        onNavigateToNews = {
                            profileSubRoute = ProfileHubRoute.NEWS
                            selectedTab = FigmaTab.PROFILE
                        },
                        onNavigateToProfile = {
                            profileSubRoute = if (isManagement) ProfileHubRoute.MENU_HUB else ProfileHubRoute.EDIT_PROFILE
                            selectedTab = FigmaTab.PROFILE
                        },
                    )

                    FigmaTab.BILLING -> BillingPaymentRoute(role = active.role)

                    FigmaTab.HISTORY -> if (isManagement) {
                        FinanceRoute(
                            role = active.role,
                            quickAddNonce = quickAddFinanceNonce,
                            onQuickAddConsumed = { quickAddFinanceNonce = 0 },
                        )
                    } else {
                        ResidentHistoryRoute()
                    }

                    FigmaTab.SIAGA -> {
                        val context = LocalContext.current
                        SiagaDashboardRoute(
                            session = session,
                            onBackClick = {
                                isSiagaFullScreen = false
                                selectedTab = FigmaTab.HOME
                            },
                            onSyncForegroundService = { pttActive, locationActive ->
                                SiagaForegroundService.syncState(context, pttActive, locationActive)
                            },
                            onFullScreenSubRouteChange = { isSiagaFullScreen = it },
                        )
                    }

                    FigmaTab.PROFILE -> ProfileAndMenuHost(
                        session = session,
                        route = profileSubRoute,
                        isDarkTheme = isDarkTheme,
                        themeMode = themeMode,
                        onSelectThemeMode = onSelectThemeMode,
                        onToggleTheme = onToggleTheme,
                        onOpenBilling = { selectedTab = FigmaTab.BILLING },
                        onOpenSiaga = { selectedTab = FigmaTab.SIAGA },
                        onNavigate = { profileSubRoute = it },
                        onRefreshSession = onRefreshSession,
                        onSwitchTenant = {
                            onSwitchTenant(it)
                            profileSubRoute = ProfileHubRoute.MENU_HUB
                        },
                        onLogout = onLogout,
                    )
                }
            }
        }
    }
}

@Composable
private fun ProfileAndMenuHost(
    session: AuthSession,
    route: ProfileHubRoute,
    isDarkTheme: Boolean,
    themeMode: String,
    onSelectThemeMode: (String) -> Unit,
    onToggleTheme: () -> Unit,
    onOpenBilling: () -> Unit = {},
    onOpenSiaga: () -> Unit = {},
    onNavigate: (ProfileHubRoute) -> Unit,
    onRefreshSession: () -> Unit,
    onSwitchTenant: (String) -> Unit,
    onLogout: () -> Unit,
) {
    val active = session.activeMembership!!
    val isManagement = active.role.isManagement
    val canManagePaymentSettings = active.role == UserRole.RT_CHAIR || active.role == UserRole.TREASURER
    var showLogoutDialog by androidx.compose.runtime.remember { mutableStateOf(false) }

    when (route) {
        ProfileHubRoute.MENU_HUB -> {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Text("Profil & Menu", style = MaterialTheme.typography.headlineSmall)

                AccountSummaryHeaderCard(session = session)

                if (!isManagement) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        id.rukunin.android.core.designsystem.components.RukuninResidentActionCard(
                            title = "Tagihan Iuran",
                            subtitle = "Cek & bayar iuran",
                            icon = Icons.AutoMirrored.Rounded.ReceiptLong,
                            onClick = onOpenBilling,
                            modifier = Modifier.weight(1f),
                        )
                        id.rukunin.android.core.designsystem.components.RukuninResidentActionCard(
                            title = "RuangRT Siaga",
                            subtitle = "Walkie & SOS warga",
                            icon = Icons.Rounded.RadioButtonChecked,
                            onClick = onOpenSiaga,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }

                Text(
                    text = if (isManagement) "Data & Lingkungan" else "Lingkungan & Profil",
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.MutedSlate,
                )
                RukuninCard(contentPadding = PaddingValues(0.dp)) {
                    if (isManagement) {
                        RukuninMenuListItem(
                            title = "Data Warga & Rumah",
                            subtitle = "Kelola daftar blok rumah, anggota KK & tunggakan",
                            icon = Icons.Rounded.Groups,
                            onClick = { onNavigate(ProfileHubRoute.RESIDENTS) },
                            showDivider = true,
                        )
                        RukuninMenuListItem(
                            title = "Peta Rumah Warga",
                            subtitle = "Lihat pin peta lokasi & cari rumah warga per RT",
                            icon = Icons.Rounded.Map,
                            onClick = { onNavigate(ProfileHubRoute.HOUSE_MAP) },
                            showDivider = true,
                        )
                    }
                    RukuninMenuListItem(
                        title = "Pengumuman Lingkungan",
                        subtitle = if (isManagement) "Lihat daftar dan terbitkan info RT" else "Baca pengumuman resmi dari pengurus RT",
                        icon = Icons.Rounded.Campaign,
                        onClick = { onNavigate(ProfileHubRoute.ANNOUNCEMENTS) },
                        showDivider = true,
                    )
                    RukuninMenuListItem(
                        title = "Berita Kegiatan Warga",
                        subtitle = if (isManagement) "Kelola berita kegiatan dan galeri foto RT" else "Baca liputan dan dokumentasi kegiatan RT",
                        icon = Icons.Rounded.Newspaper,
                        onClick = { onNavigate(ProfileHubRoute.NEWS) },
                        showDivider = true,
                    )
                    RukuninMenuListItem(
                        title = "Profil & Nomor HP",
                        subtitle = if (isManagement) "Ubah nama tampilan dan kontak akun" else "Ubah profil, kontak & titik lokasi rumah",
                        icon = Icons.Rounded.Person,
                        onClick = { onNavigate(ProfileHubRoute.EDIT_PROFILE) },
                        showDivider = false,
                    )
                }

                if (canManagePaymentSettings) {
                    Text(
                        text = "Administrasi Pembayaran RT",
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                        color = RukuninColors.MutedSlate,
                    )
                    RukuninCard(contentPadding = PaddingValues(0.dp)) {
                        RukuninMenuListItem(
                            title = "Persetujuan Warga, Undangan & Iuran",
                            subtitle = "ACC warga baru, buat kode undangan & kelola tarif iuran RT",
                            icon = Icons.Rounded.ManageAccounts,
                            onClick = { onNavigate(ProfileHubRoute.RT_MANAGEMENT) },
                            showDivider = true,
                        )
                        RukuninMenuListItem(
                            title = "QRIS & Rekening Bank RT",
                            subtitle = "Upload gambar QRIS DANA/Bisnis dan info transfer",
                            icon = Icons.Rounded.QrCode2,
                            onClick = { onNavigate(ProfileHubRoute.QRIS_SETTINGS) },
                            showDivider = false,
                        )
                    }
                }

                Text(
                    text = "Tampilan Aplikasi",
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.MutedSlate,
                )
                id.rukunin.android.core.designsystem.components.RukuninAppearanceCard(
                    isDarkTheme = isDarkTheme,
                    themeMode = themeMode,
                    onSelectThemeMode = onSelectThemeMode,
                    onToggleDarkLight = onToggleTheme,
                )

                Text(
                    text = "Akses & Sesi",
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.MutedSlate,
                )
                RukuninCard(contentPadding = PaddingValues(0.dp)) {
                    if (session.memberships.size > 1) {
                        RukuninMenuListItem(
                            title = "Pindah Lingkungan RT",
                            subtitle = "${session.memberships.size} RT terdaftar di akun Anda",
                            icon = Icons.Rounded.SwapHoriz,
                            onClick = { onNavigate(ProfileHubRoute.SWITCH_TENANT) },
                            showDivider = true,
                        )
                    }
                    RukuninMenuListItem(
                        title = "Keluar Akun",
                        subtitle = "Akhiri sesi login pada perangkat ini",
                        icon = Icons.AutoMirrored.Rounded.Logout,
                        isDestructive = true,
                        onClick = { showLogoutDialog = true },
                        showDivider = false,
                    )
                }
            }
        }

        ProfileHubRoute.RESIDENTS -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Data Warga & Rumah",
                onBackClick = { onNavigate(ProfileHubRoute.MENU_HUB) },
            )
            Box(modifier = Modifier.weight(1f)) {
                ResidentsRoute(
                    showHeader = false,
                    initialShowMap = false,
                    tenantId = active.tenantId,
                    tenantLabel = active.tenantName,
                    canEditPin = canManagePaymentSettings,
                )
            }
        }

        ProfileHubRoute.HOUSE_MAP -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Peta Rumah Warga",
                onBackClick = { onNavigate(ProfileHubRoute.MENU_HUB) },
            )
            Box(modifier = Modifier.weight(1f)) {
                ResidentsRoute(
                    showHeader = false,
                    initialShowMap = true,
                    tenantId = active.tenantId,
                    tenantLabel = active.tenantName,
                    canEditPin = canManagePaymentSettings,
                )
            }
        }

        ProfileHubRoute.RT_MANAGEMENT -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Kelola RT, Undangan & Iuran",
                onBackClick = { onNavigate(ProfileHubRoute.MENU_HUB) },
            )
            RtManagementContent(session = session)
        }

        ProfileHubRoute.ANNOUNCEMENTS -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Pengumuman Lingkungan",
                onBackClick = { onNavigate(ProfileHubRoute.MENU_HUB) },
            )
            Box(modifier = Modifier.weight(1f)) {
                AnnouncementsRoute(role = active.role, showHeader = false)
            }
        }

        ProfileHubRoute.NEWS -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Berita Kegiatan Warga",
                onBackClick = { onNavigate(ProfileHubRoute.MENU_HUB) },
            )
            Box(modifier = Modifier.weight(1f)) {
                NewsRoute(role = active.role, showHeader = false)
            }
        }

        ProfileHubRoute.EDIT_PROFILE -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Profil & Nomor HP",
                onBackClick = { onNavigate(ProfileHubRoute.MENU_HUB) },
            )
            ProfileEditContent(session = session, onRefreshSession = onRefreshSession)
        }

        ProfileHubRoute.QRIS_SETTINGS -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "QRIS & Rekening Bank RT",
                onBackClick = { onNavigate(ProfileHubRoute.MENU_HUB) },
            )
            QrisSettingsContent(session = session)
        }

        ProfileHubRoute.SWITCH_TENANT -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Pindah Lingkungan RT",
                onBackClick = { onNavigate(ProfileHubRoute.MENU_HUB) },
            )
            TenantSwitchContent(session = session, onSwitchTenant = onSwitchTenant)
        }
    }

    if (showLogoutDialog) {
        LogoutConfirmationDialog(
            onConfirm = {
                showLogoutDialog = false
                onLogout()
            },
            onDismiss = { showLogoutDialog = false },
        )
    }
}
