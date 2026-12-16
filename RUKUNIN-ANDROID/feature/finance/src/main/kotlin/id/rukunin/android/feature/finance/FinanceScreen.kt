package id.rukunin.android.feature.finance

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.common.MoneyFormatter
import id.rukunin.android.core.designsystem.components.FabMenuOption
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninCircularExpandableFab
import id.rukunin.android.core.designsystem.components.RukuninListSkeleton
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninSubScreenTopBar
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.CashAccount
import id.rukunin.android.domain.model.Expense
import id.rukunin.android.domain.model.UserRole

@Composable
fun FinanceRoute(
    role: UserRole,
    quickAddNonce: Int = 0,
    onQuickAddConsumed: () -> Unit = {},
    viewModel: FinanceViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var activeTab by remember { mutableIntStateOf(0) }
    var showExpenseDialog by remember { mutableStateOf(false) }
    var showIncomeDialog by remember { mutableStateOf(false) }
    var showCreateAccountDialog by remember { mutableStateOf(false) }
    var editingAccount by remember { mutableStateOf<CashAccount?>(null) }
    var deleteAccountTarget by remember { mutableStateOf<CashAccount?>(null) }
    var editingExpense by remember { mutableStateOf<Expense?>(null) }
    var deleteExpenseTarget by remember { mutableStateOf<Expense?>(null) }
    val canManageAccounts = role == UserRole.RT_CHAIR || role == UserRole.TREASURER

    LaunchedEffect(Unit) {
        viewModel.load()
    }

    LaunchedEffect(quickAddNonce) {
        if (quickAddNonce > 0) {
            showExpenseDialog = true
            onQuickAddConsumed()
        }
    }

    val fabOptions = remember(role, state.cashAccounts) {
        buildList {
            add(
                FabMenuOption(
                    id = "add_expense",
                    title = "Catat Pengeluaran",
                    subtitle = "Dari akun kas atau sumber non-kas",
                    icon = Icons.Rounded.ReceiptLong,
                    onClick = { showExpenseDialog = true },
                ),
            )
            if (role == UserRole.RT_CHAIR || role == UserRole.TREASURER) {
                if (state.cashAccounts.isNotEmpty()) {
                    add(
                        FabMenuOption(
                            id = "add_manual_income",
                            title = "Catat Pemasukan Lain",
                            subtitle = "Donasi, iuran insidental, atau saldo kas",
                            icon = Icons.Rounded.AccountBalanceWallet,
                            onClick = { showIncomeDialog = true },
                        ),
                    )
                }
                add(
                    FabMenuOption(
                        id = "add_cash_account",
                        title = "Tambah Akun Kas",
                        subtitle = "Buat pos kas baru (Sosial/Keamanan/Umum)",
                        icon = Icons.Rounded.Add,
                        onClick = { showCreateAccountDialog = true },
                    ),
                )
            }
        }
    }

    if (showExpenseDialog || editingExpense != null) {
        val editing = editingExpense
        var useCashAccount by remember(editing) { mutableStateOf(if (editing != null) !editing.cashAccountId.isNullOrBlank() else state.cashAccounts.isNotEmpty()) }
        var selectedAccId by remember(editing, state.cashAccounts) { mutableStateOf(editing?.cashAccountId ?: state.cashAccounts.firstOrNull()?.id.orEmpty()) }
        var fundingSourceLabel by remember(editing) { mutableStateOf(editing?.fundingSourceLabel.orEmpty()) }
        var category by remember(editing) { mutableStateOf(editing?.category ?: "Operasional RT") }
        var desc by remember(editing) { mutableStateOf(editing?.description.orEmpty()) }
        var amount by remember(editing) { mutableStateOf(editing?.amount.orEmpty()) }
        var date by remember(editing) { mutableStateOf(editing?.expenseDate ?: "2026-12-12") }
        Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = if (editing == null) "Catat Pengeluaran" else "Edit Pengeluaran",
                onBackClick = {
                    showExpenseDialog = false
                    editingExpense = null
                },
            )
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (editing == null) {
                    RukuninCard {
                        Text("Sumber Dana:", style = MaterialTheme.typography.labelLarge, color = RukuninColors.CharcoalText)
                        Spacer(Modifier.height(6.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = useCashAccount && state.cashAccounts.isNotEmpty(),
                                onClick = { if (state.cashAccounts.isNotEmpty()) useCashAccount = true },
                                label = { Text("Akun Kas") },
                                enabled = state.cashAccounts.isNotEmpty(),
                            )
                            FilterChip(
                                selected = !useCashAccount || state.cashAccounts.isEmpty(),
                                onClick = { useCashAccount = false },
                                label = { Text("Di Luar Kas") },
                            )
                        }
                        if (useCashAccount && state.cashAccounts.isNotEmpty()) {
                            Spacer(Modifier.height(6.dp))
                            state.cashAccounts.forEach { acc ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { selectedAccId = acc.id },
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    RadioButton(selected = selectedAccId == acc.id, onClick = { selectedAccId = acc.id })
                                    Text(acc.name, style = MaterialTheme.typography.bodyMedium, color = RukuninColors.CharcoalText)
                                }
                            }
                        } else {
                            Spacer(Modifier.height(8.dp))
                            RukuninTextField(
                                value = fundingSourceLabel,
                                onValueChange = { fundingSourceLabel = it },
                                label = "Sumber Dana Non-Kas",
                                placeholder = "Misal: Swadaya Warga / Donatur",
                            )
                        }
                    }
                } else if (editing.cashAccountId.isNullOrBlank()) {
                    RukuninCard {
                        RukuninTextField(value = fundingSourceLabel, onValueChange = { fundingSourceLabel = it }, label = "Sumber Dana Non-Kas")
                    }
                }

                RukuninCard {
                    RukuninTextField(value = category, onValueChange = { category = it }, label = "Kategori")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = desc, onValueChange = { desc = it }, label = "Deskripsi", singleLine = false)
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = amount, onValueChange = { amount = it }, label = "Nominal (misal 75000)")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = date, onValueChange = { date = it }, label = "Tanggal (YYYY-MM-DD)")
                }

                RukuninPrimaryButton(
                    text = if (editing == null) "Simpan Pengeluaran" else "Simpan Perubahan",
                    isLoading = state.isSubmitting,
                    onClick = {
                        if (editing == null) {
                            viewModel.createExpense(
                                cashAccountId = if (useCashAccount) selectedAccId else null,
                                fundingSourceLabel = if (!useCashAccount) fundingSourceLabel else null,
                                category = category,
                                description = desc,
                                amount = amount,
                                expenseDate = date,
                                proofLabel = null,
                            )
                            showExpenseDialog = false
                        } else {
                            viewModel.updateExpense(editing.id, category, desc, amount, date, editing.proofLabel, fundingSourceLabel)
                            editingExpense = null
                        }
                    },
                )
            }
        }
        return
    }

    if (showCreateAccountDialog || editingAccount != null) {
        val editing = editingAccount
        var name by remember(editing) { mutableStateOf(editing?.name.orEmpty()) }
        var accType by remember(editing) { mutableStateOf(editing?.accountType ?: "general") }
        var opening by remember { mutableStateOf("0") }
        Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = if (editing == null) "Tambah Akun Kas" else "Edit Akun Kas",
                onBackClick = {
                    showCreateAccountDialog = false
                    editingAccount = null
                },
            )
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                RukuninCard {
                    RukuninTextField(value = name, onValueChange = { name = it }, label = "Nama Akun Kas *")
                    Spacer(Modifier.height(8.dp))
                    Text("Jenis Akun Kas", style = MaterialTheme.typography.labelLarge)
                    Spacer(Modifier.height(4.dp))
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("general" to "Umum", "security" to "Keamanan", "waste" to "Kebersihan", "social" to "Sosial").forEach { (w, l) ->
                            FilterChip(selected = accType == w, onClick = { accType = w }, label = { Text(l) })
                        }
                    }
                    if (editing == null) {
                        Spacer(Modifier.height(8.dp))
                        RukuninTextField(value = opening, onValueChange = { opening = it }, label = "Saldo Awal (misal 0)")
                    }
                }
                RukuninPrimaryButton(
                    text = if (editing == null) "Buat Akun Kas" else "Simpan Perubahan",
                    isLoading = state.isSubmitting,
                    onClick = {
                        if (editing == null) {
                            viewModel.createCashAccount(name, accType, opening)
                            showCreateAccountDialog = false
                        } else {
                            viewModel.updateCashAccount(editing.id, name, accType)
                            editingAccount = null
                        }
                    },
                )
            }
        }
        return
    }

    if (showIncomeDialog && state.cashAccounts.isNotEmpty()) {
        var selectedAcc by remember(state.cashAccounts) { mutableStateOf(state.cashAccounts.first()) }
        var amount by remember { mutableStateOf("") }
        var desc by remember { mutableStateOf("") }
        Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Catat Pemasukan Lain",
                onBackClick = { showIncomeDialog = false },
            )
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                RukuninCard {
                    Text("Masuk ke Akun Kas:", style = MaterialTheme.typography.labelLarge)
                    state.cashAccounts.forEach { acc ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { selectedAcc = acc },
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(selected = selectedAcc.id == acc.id, onClick = { selectedAcc = acc })
                            Text(acc.name, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = amount, onValueChange = { amount = it }, label = "Nominal (misal 100000)")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = desc, onValueChange = { desc = it }, label = "Keterangan")
                }
                RukuninPrimaryButton(
                    text = "Posting Pemasukan",
                    isLoading = state.isSubmitting,
                    onClick = {
                        viewModel.recordManualIncome(selectedAcc.id, amount, desc)
                        showIncomeDialog = false
                    },
                )
            }
        }
        return
    }

    Box(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 92.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("Kas & Buku Besar", style = MaterialTheme.typography.headlineSmall)

            state.errorMessage?.let {
                RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
                    Text(it, color = RukuninColors.EmergencyRedDark)
                }
            }
            state.successMessage?.let {
                RukuninCard(borderColor = RukuninColors.SecondaryGreen, containerColor = RukuninColors.PrimaryTint) {
                    Text(it, color = RukuninColors.ForestGreen)
                }
            }

            if (state.isLoading) {
                RukuninListSkeleton(cardCount = 4)
            } else {
                SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                    SegmentedButton(
                        selected = activeTab == 0,
                        onClick = { activeTab = 0 },
                        shape = SegmentedButtonDefaults.itemShape(0, 3),
                    ) { Text("Akun Kas") }
                    SegmentedButton(
                        selected = activeTab == 1,
                        onClick = { activeTab = 1 },
                        shape = SegmentedButtonDefaults.itemShape(1, 3),
                    ) { Text("Pengeluaran") }
                    SegmentedButton(
                        selected = activeTab == 2,
                        onClick = { activeTab = 2 },
                        shape = SegmentedButtonDefaults.itemShape(2, 3),
                    ) { Text("Buku Kas") }
                }

                when (activeTab) {
                    0 -> if (state.cashAccounts.isEmpty()) {
                        RukuninCard { Text("Belum ada akun kas.", color = RukuninColors.MutedSlate) }
                    } else {
                        state.cashAccounts.forEach { acc ->
                            RukuninCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(acc.name, style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            MoneyFormatter.formatIdr(acc.currentBalance),
                                            style = MaterialTheme.typography.headlineSmall,
                                            color = RukuninColors.ForestGreen,
                                        )
                                    }
                                    if (canManageAccounts) {
                                        Row {
                                            IconButton(
                                                onClick = { editingAccount = acc },
                                                modifier = Modifier.size(34.dp),
                                            ) {
                                                Icon(Icons.Rounded.Edit, contentDescription = "Edit Akun Kas", tint = RukuninColors.ForestGreen, modifier = Modifier.size(18.dp))
                                            }
                                            IconButton(
                                                onClick = { deleteAccountTarget = acc },
                                                modifier = Modifier.size(34.dp),
                                            ) {
                                                Icon(Icons.Rounded.Delete, contentDescription = "Hapus Akun Kas", tint = RukuninColors.EmergencyRed, modifier = Modifier.size(18.dp))
                                            }
                                        }
                                    }
                                }
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    "Masuk ${MoneyFormatter.formatIdr(acc.totalIncome)} • Keluar ${MoneyFormatter.formatIdr(acc.totalExpense)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = RukuninColors.MutedSlate,
                                )
                            }
                        }
                    }

                    1 -> if (state.expenses.isEmpty()) {
                        RukuninCard {
                            Text("Belum ada pengeluaran tercatat. Tekan tombol '+' di kanan bawah untuk mencatat.", color = RukuninColors.MutedSlate)
                        }
                    } else {
                        state.expenses.forEach { exp ->
                            val isNonCash = exp.cashAccountId.isNullOrBlank()
                            val canEditDelete = !(exp.status == "posted" && !isNonCash)
                            RukuninCard {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(exp.category, style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
                                    Text(MoneyFormatter.formatIdr(exp.amount), style = MaterialTheme.typography.labelLarge, color = RukuninColors.EmergencyRed)
                                }
                                Text(exp.description, style = MaterialTheme.typography.bodyMedium)
                                val sourceLabel = exp.cashAccountName?.takeIf { it.isNotBlank() }
                                    ?: exp.fundingSourceLabel?.takeIf { it.isNotBlank() }?.let { "Non-Kas ($it)" }
                                    ?: "Non-Kas"
                                Text("$sourceLabel • ${exp.expenseDate} • Status: ${exp.status}", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                                if (exp.status == "pending_approval" && role == UserRole.RT_CHAIR) {
                                    Spacer(Modifier.height(8.dp))
                                    RukuninPrimaryButton(
                                        text = "Setujui & Posting",
                                        isLoading = state.isSubmitting,
                                        onClick = { viewModel.approveExpense(exp.id) },
                                    )
                                }
                                if (canEditDelete && (canManageAccounts || role == UserRole.STAFF)) {
                                    Spacer(Modifier.height(8.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        RukuninSecondaryButton(
                                            text = "Edit",
                                            onClick = { editingExpense = exp },
                                            modifier = Modifier.weight(1f),
                                        )
                                        if (canManageAccounts) {
                                            RukuninSecondaryButton(
                                                text = "Hapus",
                                                onClick = { deleteExpenseTarget = exp },
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    else -> if (state.ledgerEntries.isEmpty()) {
                        RukuninCard { Text("Belum ada mutasi buku kas.", color = RukuninColors.MutedSlate) }
                    } else {
                        state.ledgerEntries.forEach { entry ->
                            val isIn = entry.direction >= 0
                            RukuninCard {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(entry.cashAccountName, style = MaterialTheme.typography.labelLarge)
                                    Text(
                                        text = "${if (isIn) "+" else "-"}${MoneyFormatter.formatIdr(entry.amount)}",
                                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                        color = if (isIn) RukuninColors.SecondaryGreen else RukuninColors.EmergencyRed,
                                    )
                                }
                                Text(entry.description, style = MaterialTheme.typography.bodyMedium)
                                Text("${entry.entryType} • ${entry.postedAt.take(10)}", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                            }
                        }
                    }
                }
            }
        }

        if (!state.isLoading && fabOptions.isNotEmpty()) {
            RukuninCircularExpandableFab(
                options = fabOptions,
                singleActionDescription = "Menu catat transaksi kas",
            )
        }
    }

    deleteExpenseTarget?.let { exp ->
        AlertDialog(
            onDismissRequest = { deleteExpenseTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Hapus Catatan Pengeluaran?", color = RukuninColors.CharcoalText) },
            text = { Text("${exp.category}: ${exp.description} (${MoneyFormatter.formatIdr(exp.amount)}) akan dihapus.", color = RukuninColors.MutedSlate) },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.deleteExpense(exp.id)
                        deleteExpenseTarget = null
                    },
                ) { Text("Hapus", color = RukuninColors.EmergencyRed) }
            },
            dismissButton = { TextButton(onClick = { deleteExpenseTarget = null }) { Text("Batal") } },
        )
    }

    deleteAccountTarget?.let { acc ->
        AlertDialog(
            onDismissRequest = { deleteAccountTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Hapus Akun Kas ${acc.name}?", color = RukuninColors.CharcoalText) },
            text = { Text("Akun kas hanya dapat dihapus jika belum terhubung ke iuran, pengeluaran, atau mutasi buku kas.", color = RukuninColors.MutedSlate) },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.deleteCashAccount(acc.id)
                        deleteAccountTarget = null
                    },
                ) { Text("Hapus", color = RukuninColors.EmergencyRed) }
            },
            dismissButton = { TextButton(onClick = { deleteAccountTarget = null }) { Text("Batal") } },
        )
    }
}
