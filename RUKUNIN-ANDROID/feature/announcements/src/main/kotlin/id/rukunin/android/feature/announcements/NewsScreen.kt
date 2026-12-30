package id.rukunin.android.feature.announcements

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Newspaper
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.designsystem.components.DataUrlImage
import id.rukunin.android.core.designsystem.components.FabMenuOption
import id.rukunin.android.core.designsystem.components.ImageDataUrlCodec
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninCircularExpandableFab
import id.rukunin.android.core.designsystem.components.RukuninListSkeleton
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.components.RukuninSubScreenTopBar
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.CommunityNews
import id.rukunin.android.domain.model.UserRole

@Composable
fun NewsRoute(
    role: UserRole,
    showHeader: Boolean = true,
    viewModel: NewsViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val canManage = role.isManagement

    var showEditor by remember { mutableStateOf(false) }
    var editingNews by remember { mutableStateOf<CommunityNews?>(null) }
    var title by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("Kegiatan Warga") }
    var eventDate by remember { mutableStateOf("") }
    var location by remember { mutableStateOf("") }
    var summary by remember { mutableStateOf("") }
    var content by remember { mutableStateOf("") }
    var photos by remember { mutableStateOf<List<String>>(emptyList()) }

    var detailTarget by remember { mutableStateOf<CommunityNews?>(null) }
    var deleteTarget by remember { mutableStateOf<CommunityNews?>(null) }

    val multiPhotoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickMultipleVisualMedia(maxItems = 6),
    ) { uris ->
        if (uris.isNotEmpty()) {
            val encoded = uris.mapNotNull { uri -> ImageDataUrlCodec.encodeUriToDataUrl(context, uri) }
            photos = (photos + encoded).distinct().take(6)
        }
    }

    LaunchedEffect(role) { viewModel.load(role) }

    val openCreateEditor = {
        editingNews = null
        title = ""
        category = "Kegiatan Warga"
        eventDate = ""
        location = ""
        summary = ""
        content = ""
        photos = emptyList()
        showEditor = true
    }

    val openEditEditor: (CommunityNews) -> Unit = { item ->
        val merged = buildList {
            item.coverImageUrl?.takeIf { it.isNotBlank() }?.let(::add)
            item.galleryImageUrls.forEach { url ->
                if (url.isNotBlank() && !contains(url)) add(url)
            }
        }
        editingNews = item
        title = item.title
        category = item.category
        eventDate = item.eventDate.orEmpty()
        location = item.location.orEmpty()
        summary = item.summary
        content = item.content
        photos = merged
        showEditor = true
    }

    val fabOptions = remember(canManage) {
        if (canManage) {
            listOf(
                FabMenuOption(
                    id = "create_news",
                    title = "Tulis Berita Warga",
                    icon = Icons.Rounded.Newspaper,
                    onClick = openCreateEditor,
                ),
            )
        } else {
            emptyList()
        }
    }

    if (showEditor) {
        Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = if (editingNews == null) "Tulis Berita Warga" else "Edit Berita Warga",
                onBackClick = { showEditor = false },
            )
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                RukuninCard {
                    RukuninTextField(value = title, onValueChange = { title = it }, label = "Judul Berita", placeholder = "Contoh: Kerja Bakti Pembersihan Saluran Air", required = true)
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = category, onValueChange = { category = it }, label = "Kategori", placeholder = "Contoh: Kegiatan Warga")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = eventDate, onValueChange = { eventDate = it }, label = "Tanggal / Waktu Kegiatan", placeholder = "Contoh: Minggu, 5 Jan 2027 · 07.30 WIB")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = location, onValueChange = { location = it }, label = "Lokasi", placeholder = "Contoh: Lapangan Blok B")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = summary, onValueChange = { summary = it }, label = "Ringkasan Singkat", placeholder = "Contoh: Warga bersama pengurus membersihkan drainase dan taman.", required = true, singleLine = false)
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = content, onValueChange = { content = it }, label = "Isi Berita Lengkap", placeholder = "Tulis detail kegiatan warga di sini...", required = true, singleLine = false)
                }

                RukuninCard {
                    Text("Dokumentasi Foto", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = {
                            multiPhotoPicker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                            )
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Unggah Foto (${photos.size}/6)")
                    }

                    if (photos.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "Preview Foto (${photos.size} dipilih • foto ke-1 jadi sampul)",
                            style = MaterialTheme.typography.labelSmall,
                            color = RukuninColors.MutedSlate,
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            photos.forEachIndexed { idx, dataUrl ->
                                Box(modifier = Modifier.width(108.dp).height(82.dp)) {
                                    DataUrlImage(dataUrl = dataUrl, contentDescription = "Preview ${idx + 1}", height = 82.dp)
                                    if (idx == 0) {
                                        Surface(
                                            color = RukuninColors.BrandForestGreen,
                                            shape = RoundedCornerShape(4.dp),
                                            modifier = Modifier.align(Alignment.BottomStart).padding(4.dp),
                                        ) {
                                            Text(
                                                "Sampul",
                                                color = RukuninColors.BrandWhite,
                                                style = MaterialTheme.typography.labelSmall,
                                                modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp),
                                            )
                                        }
                                    }
                                    Box(
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .padding(3.dp)
                                            .size(20.dp)
                                            .clip(CircleShape)
                                            .background(RukuninColors.BrandEmergencyRed)
                                            .clickable { photos = photos.filterIndexed { i, _ -> i != idx } },
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Icon(Icons.Rounded.Close, contentDescription = "Hapus foto", tint = RukuninColors.BrandWhite, modifier = Modifier.size(12.dp))
                                    }
                                }
                            }
                        }
                    }
                }

                RukuninPrimaryButton(
                    text = if (editingNews == null) "Terbitkan Berita" else "Simpan Perubahan",
                    enabled = title.isNotBlank() && summary.isNotBlank() && content.isNotBlank(),
                    isLoading = state.isSubmitting,
                    onClick = {
                        viewModel.saveNews(
                            role = role,
                            editingId = editingNews?.id,
                            title = title,
                            category = category,
                            summary = summary,
                            content = content,
                            photos = photos,
                            location = location,
                            eventDate = eventDate,
                        )
                        showEditor = false
                    },
                )
                Spacer(Modifier.height(24.dp))
            }
        }
        return
    }

    Box(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = if (canManage) 92.dp else 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (showHeader) {
                Text("Berita Kegiatan Warga", style = MaterialTheme.typography.headlineSmall)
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
                RukuninCard {
                    Text("Belum ada berita kegiatan warga yang diterbitkan.", color = RukuninColors.MutedSlate)
                }
            } else {
                state.items.forEach { item ->
                    val allPhotos = remember(item) {
                        buildList {
                            item.coverImageUrl?.takeIf { it.isNotBlank() }?.let(::add)
                            item.galleryImageUrls.forEach { if (it.isNotBlank() && !contains(it)) add(it) }
                        }
                    }
                    RukuninCard(
                        modifier = Modifier.clickable { detailTarget = item },
                    ) {
                        if (allPhotos.isNotEmpty()) {
                            DataUrlImage(
                                dataUrl = allPhotos.first(),
                                contentDescription = item.title,
                                height = 160.dp,
                            )
                            Spacer(Modifier.height(10.dp))
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RukuninStatusChip(
                                label = if (allPhotos.size > 1) "${item.category} • ${allPhotos.size} foto" else item.category,
                                icon = Icons.Rounded.Newspaper,
                                containerColor = RukuninColors.PrimaryTint,
                                contentColor = RukuninColors.ForestGreen,
                            )
                            if (canManage) {
                                Row {
                                    IconButton(onClick = { openEditEditor(item) }, modifier = Modifier.size(32.dp)) {
                                        Icon(Icons.Rounded.Edit, contentDescription = "Edit Berita", tint = RukuninColors.ForestGreen, modifier = Modifier.size(18.dp))
                                    }
                                    IconButton(onClick = { deleteTarget = item }, modifier = Modifier.size(32.dp)) {
                                        Icon(Icons.Rounded.Delete, contentDescription = "Hapus Berita", tint = RukuninColors.EmergencyRed, modifier = Modifier.size(18.dp))
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(item.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(4.dp))
                        Text(item.summary, style = MaterialTheme.typography.bodyMedium, color = RukuninColors.CharcoalText)
                        val meta = listOfNotNull(
                            item.eventDate?.takeIf { it.isNotBlank() },
                            item.location?.takeIf { it.isNotBlank() },
                        ).joinToString(" · ")
                        if (meta.isNotEmpty()) {
                            Spacer(Modifier.height(6.dp))
                            Text(meta, style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                        }
                    }
                }
            }
        }

        if (canManage && !state.isLoading) {
            RukuninCircularExpandableFab(
                options = fabOptions,
                singleActionDescription = "Tulis berita warga",
            )
        }
    }

    detailTarget?.let { article ->
        val gallery = remember(article) {
            buildList {
                article.coverImageUrl?.takeIf { it.isNotBlank() }?.let(::add)
                article.galleryImageUrls.forEach { if (it.isNotBlank() && !contains(it)) add(it) }
            }
        }
        var selectedPhotoIdx by remember(article.id) { mutableIntStateOf(0) }
        AlertDialog(
            onDismissRequest = { detailTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text(article.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = RukuninColors.CharcoalText) },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (gallery.isNotEmpty()) {
                        DataUrlImage(
                            dataUrl = gallery.getOrElse(selectedPhotoIdx) { gallery.first() },
                            contentDescription = article.title,
                            height = 190.dp,
                        )
                        if (gallery.size > 1) {
                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                gallery.forEachIndexed { index, url ->
                                    Box(
                                        modifier = Modifier
                                            .size(54.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .clickable { selectedPhotoIdx = index },
                                    ) {
                                        DataUrlImage(dataUrl = url, contentDescription = "Foto ${index + 1}", height = 54.dp)
                                    }
                                }
                            }
                        }
                    }
                    article.location?.takeIf { it.isNotBlank() }?.let { loc ->
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(Icons.Rounded.LocationOn, contentDescription = null, modifier = Modifier.size(16.dp), tint = RukuninColors.SecondaryGreen)
                            Text(
                                text = listOfNotNull(article.eventDate?.takeIf { it.isNotBlank() }, loc).joinToString(" • "),
                                style = MaterialTheme.typography.labelSmall,
                                color = RukuninColors.MutedSlate,
                            )
                        }
                    }
                    Text(article.summary, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                    Text(article.content, style = MaterialTheme.typography.bodyMedium)
                }
            },
            confirmButton = {
                TextButton(onClick = { detailTarget = null }) { Text("Tutup") }
            },
        )
    }

    deleteTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Hapus Berita Warga?", color = RukuninColors.CharcoalText) },
            text = { Text("Berita \"${target.title}\" akan dihapus permanen.", color = RukuninColors.MutedSlate) },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.deleteNews(role, target.id)
                        deleteTarget = null
                    },
                ) {
                    Text("Hapus", color = RukuninColors.EmergencyRed)
                }
            },
            dismissButton = {
                TextButton(onClick = { deleteTarget = null }) { Text("Batal") }
            },
        )
    }
}
