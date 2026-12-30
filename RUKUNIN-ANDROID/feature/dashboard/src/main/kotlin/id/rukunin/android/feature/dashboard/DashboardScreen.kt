package id.rukunin.android.feature.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Draw
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.HowToVote
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.Newspaper
import androidx.compose.material.icons.rounded.NorthEast
import androidx.compose.material.icons.rounded.NotificationsNone
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.RadioButtonChecked
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.ReportProblem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.common.MoneyFormatter
import id.rukunin.android.core.designsystem.components.BotanicalForestBackdrop
import id.rukunin.android.core.designsystem.components.DataUrlImage
import id.rukunin.android.core.designsystem.components.RukuninBrandMark
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninCompactQuickTile
import id.rukunin.android.core.designsystem.components.RukuninDashboardSkeleton
import id.rukunin.android.core.designsystem.components.RukuninResidentActionCard
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.InvoiceStatus
import id.rukunin.android.domain.model.UserRole
import java.util.Calendar

@Composable
fun DashboardRoute(
    session: AuthSession,
    onNavigateToBilling: () -> Unit,
    onNavigateToResidents: () -> Unit,
    onNavigateToFinanceAdd: () -> Unit,
    onNavigateToFinance: () -> Unit,
    onNavigateToSiaga: () -> Unit,
    onNavigateToAnnouncements: () -> Unit,
    onNavigateToNews: () -> Unit = {},
    onNavigateToNotifications: () -> Unit = onNavigateToAnnouncements,
    onNavigateToLetters: () -> Unit = {},
    onNavigateToReports: () -> Unit = {},
    onNavigateToGuests: () -> Unit = {},
    onNavigateToPolls: () -> Unit = {},
    onNavigateToInventory: () -> Unit = {},
    onNavigateToSignature: () -> Unit = {},
    onNavigateToProfile: () -> Unit,
    isDarkTheme: Boolean = false,
    onToggleTheme: () -> Unit = {},
    viewModel: DashboardViewModel = hiltViewModel(),
) {
    val active = session.activeMembership!!
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(active.tenantId, active.role) {
        viewModel.load(active.role)
    }

    val firstName = session.user.fullName
        .trim()
        .split(Regex("\\s+"))
        .firstOrNull()
        .orEmpty()
        .ifEmpty { "Warga" }

    val hasNotifications = if (active.role == UserRole.RESIDENT) {
        (state.residentPortal?.announcements?.isNotEmpty() == true)
    } else {
        state.pendingVerificationCount > 0
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // 1. Top Brand Header (Persis Frame 1 Figma)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (!active.logoUrl.isNullOrBlank()) {
                    DataUrlImage(
                        dataUrl = active.logoUrl,
                        contentDescription = "Logo ${active.tenantName}",
                        height = 38.dp,
                        modifier = Modifier.size(38.dp),
                    )
                } else {
                    RukuninBrandMark(modifier = Modifier.size(38.dp))
                }
                Text(
                    text = "RuangRT",
                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.CharcoalText,
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                id.rukunin.android.core.designsystem.components.RukuninThemeToggleIconButton(
                    isDarkTheme = isDarkTheme,
                    onClick = onToggleTheme,
                )

                Surface(
                    onClick = onNavigateToNotifications,
                    shape = CircleShape,
                    color = RukuninColors.PureWhite,
                    border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
                    modifier = Modifier.size(40.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Rounded.NotificationsNone,
                            contentDescription = "Pengumuman dan Notifikasi",
                            tint = RukuninColors.CharcoalText,
                            modifier = Modifier.size(20.dp),
                        )
                        if (hasNotifications) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(top = 8.dp, end = 9.dp)
                                    .size(7.dp)
                                    .background(RukuninColors.EmergencyRed, CircleShape),
                            )
                        }
                    }
                }
            }
        }

        // 1b. Demo Read-Only Banner (Selaras dengan Web)
        if (session.isDemoReadOnly) {
            RukuninCard(
                borderColor = RukuninColors.WarningAmber,
                containerColor = RukuninColors.WarningTint,
            ) {
                Text(
                    text = "Mode Demo (Hanya Baca / Read-Only): Data pratinjau tidak dapat ditambah, diubah, atau dihapus. Daftar akun asli untuk mengelola RT Anda.",
                    style = MaterialTheme.typography.labelSmall,
                    color = RukuninColors.WarningAmber,
                )
            }
        }

        // 2. Clean Green Welcome Card (Khusus menyambut user siapapun, tanpa tombol di dalamnya, corak pohon asri)
        WelcomeHeroCard(
            tenantName = active.tenantName,
            rolePill = active.role.labelId,
            greetingTitle = "${timeGreeting()}, $firstName",
            subtitle = "Selamat datang di lingkungan hijau ${active.tenantName}. Semua urusan warga dalam satu tempat.",
        )

        if (state.isLoading) {
            RukuninDashboardSkeleton()
            return@Column
        }

        state.errorMessage?.let { err ->
            RukuninCard(
                borderColor = RukuninColors.EmergencyRed,
                containerColor = RukuninColors.EmergencyTint,
            ) {
                Text(err, color = RukuninColors.EmergencyRedDark)
                Spacer(Modifier.height(10.dp))
                RukuninSecondaryButton(text = "Muat Ulang", onClick = { viewModel.load(active.role) })
            }
            return@Column
        }

        if (active.role == UserRole.RESIDENT) {
            state.residentPortal?.let { portal ->
                val openInvoices = portal.invoices.filter {
                    it.status != InvoiceStatus.PAID && it.status != InvoiceStatus.CANCELLED
                }
                val totalOutstandingSen = openInvoices.sumOf {
                    maxOf(0L, MoneyFormatter.toSen(it.amount) - MoneyFormatter.toSen(it.paidAmount))
                }

                // 3. Hero Card Warga (#173C35)
                HeroSummaryCard(
                    titleLeft = "TAGIHAN BELUM LUNAS",
                    pillText = portal.houseCode ?: "WARGA",
                    mainAmount = MoneyFormatter.formatIdr(MoneyFormatter.fromSenToDecimalString(totalOutstandingSen)),
                    leftMetricLabel = "Kas Lingkungan RT",
                    leftMetricValue = MoneyFormatter.formatIdr(portal.totalBalance),
                    rightMetricLabel = "Pemasukan RT",
                    rightMetricValue = "+ ${MoneyFormatter.formatIdr(portal.totalIncome)}",
                )

                // 4. Rukunin Siaga Soft Card
                SiagaHomeCard(
                    badgeText = "Walkie • SOS • Ronda",
                    onClick = onNavigateToSiaga,
                )

                // 5. Menu Cepat Warga (Grid 2x2 terstruktur)
                Text(
                    text = "Menu cepat warga",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.CharcoalText,
                )
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        RukuninResidentActionCard(
                            title = "Bayar Iuran",
                            subtitle = if (openInvoices.isNotEmpty()) "${openInvoices.size} tagihan aktif" else "Semua iuran lunas",
                            icon = Icons.AutoMirrored.Rounded.ReceiptLong,
                            badgeCount = openInvoices.size,
                            highlighted = openInvoices.isNotEmpty(),
                            onClick = onNavigateToBilling,
                            modifier = Modifier.weight(1f),
                        )
                        RukuninResidentActionCard(
                            title = "Pengumuman RT",
                            subtitle = if (portal.announcements.isNotEmpty()) "${portal.announcements.size} info terbaru" else "Info resmi pengurus",
                            icon = Icons.Rounded.Campaign,
                            accentColor = RukuninColors.InfoBlue,
                            accentBg = RukuninColors.InfoTint,
                            onClick = onNavigateToAnnouncements,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        RukuninResidentActionCard(
                            title = "Berita Warga",
                            subtitle = "Kegiatan & galeri RT",
                            icon = Icons.Rounded.Newspaper,
                            onClick = onNavigateToNews,
                            modifier = Modifier.weight(1f),
                        )
                        RukuninResidentActionCard(
                            title = "Riwayat & Kas",
                            subtitle = "Bukti bayar & kas RT",
                            icon = Icons.Rounded.History,
                            onClick = onNavigateToFinance,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }

                // 5b. Layanan Warga & Komunitas (Selaras dengan Web)
                CommunityQuickGrid(
                    onLetters = onNavigateToLetters,
                    onReports = onNavigateToReports,
                    onGuests = onNavigateToGuests,
                    onPolls = onNavigateToPolls,
                    onInventory = onNavigateToInventory,
                    onSignature = onNavigateToSignature,
                )

                // 6. Aktivitas Terbaru (Pembayaran Saya)
                SectionHeaderRow(
                    title = "Aktivitas terbaru",
                    actionText = "Lihat semua",
                    onActionClick = onNavigateToFinance,
                )
                RukuninCard(contentPadding = PaddingValues(0.dp)) {
                    if (portal.payments.isEmpty()) {
                        Text(
                            text = "Belum ada riwayat pembayaran iuran rumah Anda.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = RukuninColors.MutedSlate,
                            modifier = Modifier.padding(16.dp),
                        )
                    } else {
                        portal.payments.take(4).forEachIndexed { idx, pmt ->
                            ActivityLedgerRow(
                                isIncome = true,
                                title = "Pembayaran Iuran (${pmt.status.labelId})",
                                subtitle = "${pmt.paidAt.take(10)} • ${pmt.channel}",
                                formattedAmount = MoneyFormatter.formatIdr(pmt.amount),
                                showDivider = idx < minOf(4, portal.payments.size) - 1,
                            )
                        }
                    }
                }
            }
        } else {
            state.staffSummary?.let { sum ->
                // 3. Hero Card Pengurus (#173C35 persis Figma)
                HeroSummaryCard(
                    titleLeft = "TOTAL KAS LINGKUNGAN",
                    pillText = "BULAN INI",
                    mainAmount = MoneyFormatter.formatIdr(sum.totalBalance),
                    leftMetricLabel = "Pemasukan",
                    leftMetricValue = "+ ${MoneyFormatter.formatIdr(sum.totalIncome)}",
                    rightMetricLabel = "Pengeluaran",
                    rightMetricValue = "- ${MoneyFormatter.formatIdr(sum.totalExpense)}",
                )

                // 4. Rukunin Siaga Soft Card
                SiagaHomeCard(
                    badgeText = if (state.householdCount > 0) "${state.householdCount} rumah • Siaga" else "Walkie • SOS • Ronda",
                    onClick = onNavigateToSiaga,
                )

                // 5. Akses Cepat 4 Kotak Sejajar
                Text(
                    text = "Akses cepat",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    RukuninCompactQuickTile(
                        label = "Catat Kas",
                        icon = Icons.Rounded.Add,
                        onClick = onNavigateToFinanceAdd,
                        modifier = Modifier.weight(1f),
                    )
                    RukuninCompactQuickTile(
                        label = "Tagihan",
                        icon = Icons.AutoMirrored.Rounded.ReceiptLong,
                        badgeCount = state.pendingVerificationCount,
                        onClick = onNavigateToBilling,
                        modifier = Modifier.weight(1f),
                    )
                    RukuninCompactQuickTile(
                        label = "Laporan",
                        icon = Icons.Rounded.NorthEast,
                        onClick = onNavigateToFinance,
                        modifier = Modifier.weight(1f),
                    )
                    RukuninCompactQuickTile(
                        label = "Data warga",
                        icon = Icons.Rounded.Home,
                        onClick = onNavigateToResidents,
                        modifier = Modifier.weight(1f),
                    )
                }

                // 5b. Layanan Warga & Komunitas (Selaras dengan Web)
                CommunityQuickGrid(
                    onLetters = onNavigateToLetters,
                    onReports = onNavigateToReports,
                    onGuests = onNavigateToGuests,
                    onPolls = onNavigateToPolls,
                    onInventory = onNavigateToInventory,
                    onSignature = onNavigateToSignature,
                )

                // 6. Aktivitas Terbaru (Data Nyata Ledger PostgreSQL)
                SectionHeaderRow(
                    title = "Aktivitas terbaru",
                    actionText = "Lihat semua",
                    onActionClick = onNavigateToFinance,
                )
                RukuninCard(contentPadding = PaddingValues(0.dp)) {
                    if (state.recentLedger.isEmpty()) {
                        Text(
                            text = "Belum ada mutasi kas tercatat.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = RukuninColors.MutedSlate,
                            modifier = Modifier.padding(16.dp),
                        )
                    } else {
                        state.recentLedger.forEachIndexed { idx, entry ->
                            val isIn = entry.direction >= 0
                            ActivityLedgerRow(
                                isIncome = isIn,
                                title = entry.description,
                                subtitle = "${entry.postedAt.take(10)} • ${entry.cashAccountName}",
                                formattedAmount = "${if (isIn) "+" else "-"} ${MoneyFormatter.formatIdr(entry.amount)}",
                                showDivider = idx < state.recentLedger.lastIndex,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CommunityQuickGrid(
    onLetters: () -> Unit,
    onReports: () -> Unit,
    onGuests: () -> Unit,
    onPolls: () -> Unit,
    onInventory: () -> Unit,
    onSignature: () -> Unit,
) {
    Text(
        text = "Layanan warga & komunitas",
        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
        color = RukuninColors.CharcoalText,
    )
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            RukuninCompactQuickTile(label = "Surat RT", icon = Icons.Rounded.Description, onClick = onLetters, modifier = Modifier.weight(1f))
            RukuninCompactQuickTile(label = "Pengaduan", icon = Icons.Rounded.ReportProblem, onClick = onReports, modifier = Modifier.weight(1f))
            RukuninCompactQuickTile(label = "Buku Tamu", icon = Icons.Rounded.PersonAdd, onClick = onGuests, modifier = Modifier.weight(1f))
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            RukuninCompactQuickTile(label = "Musyawarah", icon = Icons.Rounded.HowToVote, onClick = onPolls, modifier = Modifier.weight(1f))
            RukuninCompactQuickTile(label = "Inventaris", icon = Icons.Rounded.Inventory2, onClick = onInventory, modifier = Modifier.weight(1f))
            RukuninCompactQuickTile(label = "Tanda Tangan", icon = Icons.Rounded.Draw, onClick = onSignature, modifier = Modifier.weight(1f))
        }
    }
}

@Composable
private fun WelcomeHeroCard(
    tenantName: String,
    rolePill: String,
    greetingTitle: String,
    subtitle: String,
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        color = RukuninColors.BrandForestGreen,
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            BotanicalForestBackdrop(modifier = Modifier.matchParentSize())
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 20.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = tenantName.uppercase(),
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 0.6.sp,
                        ),
                        color = Color(0xFFA7F3D0),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    Spacer(Modifier.width(8.dp))
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = Color.White.copy(alpha = 0.14f),
                    ) {
                        Text(
                            text = rolePill,
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = Color.White.copy(alpha = 0.94f),
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        )
                    }
                }
                Text(
                    text = greetingTitle,
                    style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                    color = Color.White,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = Color.White.copy(alpha = 0.84f),
                )
            }
        }
    }
}

@Composable
private fun HeroSummaryCard(
    titleLeft: String,
    pillText: String,
    mainAmount: String,
    leftMetricLabel: String,
    leftMetricValue: String,
    rightMetricLabel: String,
    rightMetricValue: String,
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = RukuninColors.BrandForestGreen,
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            BotanicalForestBackdrop(modifier = Modifier.matchParentSize())
            Column(modifier = Modifier.padding(18.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = titleLeft,
                    style = MaterialTheme.typography.labelSmall.copy(
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 0.5.sp,
                    ),
                    color = Color.White.copy(alpha = 0.78f),
                )
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = Color.White.copy(alpha = 0.14f),
                ) {
                    Text(
                        text = pillText,
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = Color.White.copy(alpha = 0.92f),
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }
            }

            Spacer(Modifier.height(6.dp))
            Text(
                text = mainAmount,
                style = MaterialTheme.typography.headlineLarge.copy(
                    fontSize = 28.sp,
                    fontWeight = FontWeight.Bold,
                ),
                color = Color.White,
            )

            Spacer(Modifier.height(14.dp))
            HorizontalDivider(thickness = 1.dp, color = Color.White.copy(alpha = 0.14f))
            Spacer(Modifier.height(12.dp))

            Row(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = leftMetricLabel,
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.72f),
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = leftMetricValue,
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                        color = Color.White,
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = rightMetricLabel,
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.72f),
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = rightMetricValue,
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                        color = Color.White,
                    )
                }
            }
            }
        }
    }
}

@Composable
private fun SiagaHomeCard(
    badgeText: String,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = RukuninColors.PrimaryTint,
        border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = RukuninColors.BrandSecondaryGreen,
                modifier = Modifier.size(62.dp),
            ) {
                Column(
                    modifier = Modifier.fillMaxSize(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.RadioButtonChecked,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(24.dp),
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = "SIAGA",
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 0.6.sp,
                        ),
                        color = Color.White,
                    )
                }
            }

            Spacer(Modifier.width(14.dp))

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "RuangRT Siaga",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.CharcoalText,
                )
                Text(
                    text = "Komunikasi cepat dengan warga",
                    style = MaterialTheme.typography.labelSmall,
                    color = RukuninColors.MutedSlate,
                )
                Spacer(Modifier.height(6.dp))
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = RukuninColors.BrandForestGreen.copy(alpha = 0.14f),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(6.dp)
                                .background(RukuninColors.SecondaryGreen, CircleShape),
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = badgeText,
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = RukuninColors.ForestGreen,
                        )
                    }
                }
            }

            Icon(
                imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                contentDescription = "Buka RuangRT Siaga",
                tint = RukuninColors.SecondaryGreen,
            )
        }
    }
}

@Composable
private fun SectionHeaderRow(
    title: String,
    actionText: String,
    onActionClick: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            color = RukuninColors.CharcoalText,
        )
        Text(
            text = actionText,
            style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
            color = RukuninColors.SecondaryGreen,
            modifier = Modifier
                .clickable(onClick = onActionClick)
                .padding(vertical = 4.dp),
        )
    }
}

@Composable
private fun ActivityLedgerRow(
    isIncome: Boolean,
    title: String,
    subtitle: String,
    formattedAmount: String,
    showDivider: Boolean,
) {
    val circleBg = if (isIncome) RukuninColors.PrimaryTint else RukuninColors.EmergencyTint
    val iconColor = if (isIncome) RukuninColors.SecondaryGreen else RukuninColors.EmergencyRed
    val amountColor = if (isIncome) RukuninColors.SecondaryGreen else RukuninColors.EmergencyRed

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Surface(
                shape = CircleShape,
                color = circleBg,
                modifier = Modifier.size(36.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = if (isIncome) Icons.Rounded.Add else Icons.Rounded.Remove,
                        contentDescription = null,
                        tint = iconColor,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }

            Spacer(Modifier.width(12.dp))

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = RukuninColors.CharcoalText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = RukuninColors.MutedSlate,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Spacer(Modifier.width(8.dp))

            Text(
                text = formattedAmount,
                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                color = amountColor,
            )
        }
        if (showDivider) {
            HorizontalDivider(
                thickness = 1.dp,
                color = RukuninColors.HairlineBorder,
                modifier = Modifier.padding(start = 62.dp),
            )
        }
    }
}

private fun timeGreeting(): String {
    val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    return when (hour) {
        in 4..10 -> "Selamat pagi"
        in 11..14 -> "Selamat siang"
        in 15..17 -> "Selamat sore"
        else -> "Selamat malam"
    }
}
