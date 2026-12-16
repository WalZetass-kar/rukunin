package id.rukunin.android.feature.announcements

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
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.designsystem.components.FabMenuOption
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninCircularExpandableFab
import id.rukunin.android.core.designsystem.components.RukuninListSkeleton
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.components.RukuninSubScreenTopBar
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.Announcement
import id.rukunin.android.domain.model.UserRole

@Composable
fun AnnouncementsRoute(
    role: UserRole,
    showHeader: Boolean = true,
    viewModel: AnnouncementsViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var showCreate by remember { mutableStateOf(false) }
    var editingAnnouncement by remember { mutableStateOf<Announcement?>(null) }
    var deleteTarget by remember { mutableStateOf<Announcement?>(null) }

    LaunchedEffect(Unit) { viewModel.load() }

    val canPublish = role == UserRole.RT_CHAIR || role == UserRole.TREASURER
    val fabOptions = remember(canPublish) {
        if (canPublish) {
            listOf(
                FabMenuOption(
                    id = "create_announcement",
                    title = "Buat Pengumuman Baru",
                    icon = Icons.Rounded.Campaign,
                    onClick = { showCreate = true },
                ),
            )
        } else {
            emptyList()
        }
    }

    if (showCreate || editingAnnouncement != null) {
        val editing = editingAnnouncement
        var title by remember(editing) { mutableStateOf(editing?.title.orEmpty()) }
        var category by remember(editing) { mutableStateOf(editing?.category ?: "Umum") }
        var body by remember(editing) { mutableStateOf(editing?.body.orEmpty()) }
        Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = if (editing == null) "Buat Pengumuman Baru" else "Edit Pengumuman",
                onBackClick = {
                    showCreate = false
                    editingAnnouncement = null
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
                    RukuninTextField(value = title, onValueChange = { title = it }, label = "Judul Pengumuman *")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = category, onValueChange = { category = it }, label = "Kategori")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = body, onValueChange = { body = it }, label = "Isi Pengumuman *", singleLine = false)
                }
                RukuninPrimaryButton(
                    text = if (editing == null) "Terbitkan Pengumuman" else "Simpan Perubahan",
                    enabled = title.trim().length >= 3 && body.trim().length >= 5,
                    isLoading = state.isSubmitting,
                    onClick = {
                        if (editing == null) {
                            viewModel.publish(title, body, category)
                        } else {
                            viewModel.update(editing.id, title, body, category)
                        }
                        showCreate = false
                        editingAnnouncement = null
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
                .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = if (canPublish) 92.dp else 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (showHeader) {
                Text("Pengumuman Lingkungan", style = MaterialTheme.typography.headlineSmall)
            }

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
                RukuninListSkeleton(cardCount = 3)
            } else if (state.items.isEmpty()) {
                RukuninCard { Text("Belum ada pengumuman RT.", color = RukuninColors.MutedSlate) }
            } else {
                state.items.forEach { ann ->
                    RukuninCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RukuninStatusChip(
                                label = ann.category,
                                icon = Icons.Rounded.Campaign,
                                containerColor = RukuninColors.PrimaryTint,
                                contentColor = RukuninColors.ForestGreen,
                            )
                            if (canPublish) {
                                Row {
                                    IconButton(
                                        onClick = { editingAnnouncement = ann },
                                        modifier = Modifier.size(34.dp),
                                    ) {
                                        Icon(Icons.Rounded.Edit, contentDescription = "Edit Pengumuman", tint = RukuninColors.ForestGreen, modifier = Modifier.size(18.dp))
                                    }
                                    IconButton(
                                        onClick = { deleteTarget = ann },
                                        modifier = Modifier.size(34.dp),
                                    ) {
                                        Icon(Icons.Rounded.Delete, contentDescription = "Hapus Pengumuman", tint = RukuninColors.EmergencyRed, modifier = Modifier.size(18.dp))
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(ann.title, style = MaterialTheme.typography.titleMedium)
                        Spacer(Modifier.height(4.dp))
                        Text(ann.body, style = MaterialTheme.typography.bodyMedium)
                        Spacer(Modifier.height(6.dp))
                        Text(ann.publishedAt.take(10), style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                    }
                }
            }
        }

        if (canPublish && !state.isLoading) {
            RukuninCircularExpandableFab(
                options = fabOptions,
                singleActionDescription = "Buat pengumuman baru",
            )
        }
    }

    deleteTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Hapus Pengumuman?", color = RukuninColors.CharcoalText) },
            text = { Text("Pengumuman \"${target.title}\" akan dihapus permanen.", color = RukuninColors.MutedSlate) },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.delete(target.id)
                        deleteTarget = null
                    },
                ) { Text("Hapus", color = RukuninColors.EmergencyRed) }
            },
            dismissButton = { TextButton(onClick = { deleteTarget = null }) { Text("Batal") } },
        )
    }
}
