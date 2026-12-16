package id.rukunin.android.feature.dashboard

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.common.MoneyFormatter
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninListSkeleton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.PaymentStatus
import id.rukunin.android.domain.model.UserRole

@Composable
fun ResidentHistoryRoute(
    viewModel: DashboardViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) {
        viewModel.load(UserRole.RESIDENT)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Riwayat & Transparansi Kas", style = MaterialTheme.typography.headlineSmall)

        if (state.isLoading) {
            RukuninListSkeleton(cardCount = 4)
            return@Column
        }

        state.errorMessage?.let { err ->
            RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
                Text(err, color = RukuninColors.EmergencyRedDark)
                Spacer(Modifier.height(8.dp))
                RukuninSecondaryButton(text = "Muat Ulang", onClick = { viewModel.load(UserRole.RESIDENT) })
            }
            return@Column
        }

        state.residentPortal?.let { portal ->
            RukuninCard {
                RukuninStatusChip(
                    label = "Transparansi Keuangan RT",
                    icon = Icons.Rounded.AccountBalanceWallet,
                    containerColor = RukuninColors.PrimaryTint,
                    contentColor = RukuninColors.ForestGreen,
                )
                Spacer(Modifier.height(10.dp))
                Text(MoneyFormatter.formatIdr(portal.totalBalance), style = MaterialTheme.typography.headlineSmall, color = RukuninColors.ForestGreen)
                Text(
                    "Masuk ${MoneyFormatter.formatIdr(portal.totalIncome)} • Keluar ${MoneyFormatter.formatIdr(portal.totalExpense)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = RukuninColors.MutedSlate,
                )
                Spacer(Modifier.height(10.dp))
                portal.cashAccounts.forEach { acc ->
                    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(acc.name, style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
                        Text(MoneyFormatter.formatIdr(acc.currentBalance), style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold))
                    }
                }
            }

            Text("Riwayat Pembayaran Rumah", style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))

            if (portal.payments.isEmpty()) {
                RukuninCard {
                    Text("Belum ada riwayat pembayaran tercatat.", color = RukuninColors.MutedSlate)
                }
            } else {
                portal.payments.forEach { pmt ->
                    val statusBg = when (pmt.status) {
                        PaymentStatus.VERIFIED -> RukuninColors.PrimaryTint
                        PaymentStatus.PENDING -> RukuninColors.WarningTint
                        else -> RukuninColors.EmergencyTint
                    }
                    val statusFg = when (pmt.status) {
                        PaymentStatus.VERIFIED -> RukuninColors.ForestGreen
                        PaymentStatus.PENDING -> RukuninColors.WarningAmber
                        else -> RukuninColors.EmergencyRedDark
                    }
                    RukuninCard {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(MoneyFormatter.formatIdr(pmt.amount), style = MaterialTheme.typography.titleMedium)
                            RukuninStatusChip(
                                label = pmt.status.labelId,
                                icon = if (pmt.status == PaymentStatus.VERIFIED) Icons.Rounded.CheckCircle else Icons.Rounded.Schedule,
                                containerColor = statusBg,
                                contentColor = statusFg,
                            )
                        }
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "${pmt.paidAt.take(10)} • Kanal ${pmt.channel}${pmt.referenceNumber?.let { " • Ref $it" }.orEmpty()}",
                            style = MaterialTheme.typography.labelSmall,
                            color = RukuninColors.MutedSlate,
                        )
                        pmt.rejectionReason?.let { r ->
                            Spacer(Modifier.height(4.dp))
                            Text("Alasan ditolak: $r", style = MaterialTheme.typography.labelSmall, color = RukuninColors.EmergencyRed)
                        }
                    }
                }
            }
        }
    }
}
