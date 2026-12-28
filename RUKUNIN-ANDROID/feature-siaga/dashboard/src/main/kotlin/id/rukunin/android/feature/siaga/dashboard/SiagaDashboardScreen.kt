package id.rukunin.android.feature.siaga.dashboard

import android.Manifest
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Chat
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.VolumeOff
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.designsystem.components.BotanicalForestBackdrop
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.domain.model.SiagaChannel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.Locale
import id.rukunin.android.core.designsystem.components.RukuninCompactQuickTile
import id.rukunin.android.core.designsystem.components.RukuninListSkeleton
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.PttFloorUiState

@Composable
fun SiagaDashboardRoute(
    session: AuthSession,
    onBackClick: () -> Unit,
    onSyncForegroundService: (pttActive: Boolean, locationActive: Boolean) -> Unit,
    onFullScreenSubRouteChange: (Boolean) -> Unit = {},
    viewModel: SiagaViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    val notificationLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { _ -> viewModel.refreshPermissions() }

    val micLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { _ -> viewModel.refreshPermissions() }

    val locationLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions(),
    ) { _ -> viewModel.refreshPermissions() }

    val nearbyLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { _ -> viewModel.refreshPermissions() }

    var wibTimeTick by remember { mutableStateOf(ZonedDateTime.now(ZoneId.of("Asia/Jakarta"))) }
    LaunchedEffect(Unit) {
        while (isActive) {
            wibTimeTick = ZonedDateTime.now(ZoneId.of("Asia/Jakarta"))
            delay(30_000L)
        }
    }
    val isSosWindowOpen = (wibTimeTick.hour * 60 + wibTimeTick.minute) in (8 * 60) until (17 * 60)
    val currentTimeWib = String.format(Locale.US, "%02d:%02d", wibTimeTick.hour, wibTimeTick.minute)

    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    val isPttActive = state.floorState is PttFloorUiState.Transmitting
    val isLocationActive = !state.activeLocationShareId.isNullOrBlank()
    LaunchedEffect(isPttActive, isLocationActive) {
        onSyncForegroundService(isPttActive, isLocationActive)
    }

    LaunchedEffect(state.subRoute) {
        onFullScreenSubRouteChange(state.subRoute != SiagaSubRoute.MAIN)
        if (state.subRoute != SiagaSubRoute.MAIN) {
            viewModel.stopPtt()
        }
    }

    // Stop PTT immediately on screen leave, app backgrounding, lock screen, or focus loss
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_PAUSE || event == Lifecycle.Event.ON_STOP) {
                viewModel.stopPtt()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            viewModel.stopPtt()
        }
    }

    if (state.subRoute != SiagaSubRoute.MAIN) {
        BackHandler {
            viewModel.navigateTo(SiagaSubRoute.MAIN)
        }
    }

    when (state.subRoute) {
        SiagaSubRoute.MAIN -> SiagaMainDashboardContent(
            state = state,
            isSosWindowOpen = isSosWindowOpen,
            currentTimeWib = currentTimeWib,
            onBackClick = onBackClick,
            onSelectGroup = viewModel::selectGroup,
            onSelectChannel = viewModel::selectChannel,
            onToggleChannelAdminOnly = viewModel::toggleChannelAdminOnly,
            onRefresh = { viewModel.loadBootstrap(showSpinner = true) },
            onRequestMicPermission = { micLauncher.launch(Manifest.permission.RECORD_AUDIO) },
            onRequestNearbyPermission = {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    nearbyLauncher.launch(Manifest.permission.NEARBY_WIFI_DEVICES)
                } else {
                    nearbyLauncher.launch(Manifest.permission.ACCESS_FINE_LOCATION)
                }
            },
            onStartP2pDiscovery = viewModel::startP2pDiscovery,
            onConnectP2pPeer = viewModel::connectP2pPeer,
            onStartPtt = viewModel::startPtt,
            onStopPtt = viewModel::stopPtt,
            onToggleMute = viewModel::toggleSpeakerMute,
            onNavigateSub = viewModel::navigateTo,
            onDismissFeedback = viewModel::clearFeedback,
            onDismissError = viewModel::clearError,
        )

        SiagaSubRoute.CHAT -> SiagaChatView(
            groupName = state.selectedGroup?.name ?: "Grup Siaga",
            currentUserId = state.currentUserId,
            messages = state.messages,
            isSubmitting = state.isSubmitting,
            error = state.error,
            feedback = state.feedbackMessage,
            onSendMessage = viewModel::sendChatMessage,
            onShareLocationChat = viewModel::sendQuickLocationInChat,
            onRefreshChat = viewModel::refreshCurrentGroupChat,
            onBackClick = { viewModel.navigateTo(SiagaSubRoute.MAIN) },
        )

        SiagaSubRoute.SOS -> SiagaSosView(
            groupName = state.selectedGroup?.name ?: "Grup Siaga",
            alerts = state.sosAlerts,
            hasLocationPermission = state.hasLocationPermission,
            isSosWindowOpen = isSosWindowOpen,
            currentTimeWib = currentTimeWib,
            isSubmitting = state.isSubmitting,
            error = state.error,
            feedback = state.feedbackMessage,
            onRequestLocationPermission = {
                locationLauncher.launch(
                    arrayOf(
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION,
                    ),
                )
            },
            onTriggerSos = viewModel::triggerSos,
            onRespondSos = { id, resp -> viewModel.respondToSos(id, resp) },
            onResolveSos = viewModel::resolveSos,
            onOpenChat = { viewModel.navigateTo(SiagaSubRoute.CHAT) },
            onBackClick = { viewModel.navigateTo(SiagaSubRoute.MAIN) },
        )

        SiagaSubRoute.LOCATION -> SiagaLocationView(
            groupName = state.selectedGroup?.name ?: "Grup Siaga",
            locations = state.locations,
            activeShareId = state.activeLocationShareId,
            hasLocationPermission = state.hasLocationPermission,
            isSubmitting = state.isSubmitting,
            error = state.error,
            feedback = state.feedbackMessage,
            onRequestLocationPermission = {
                locationLauncher.launch(
                    arrayOf(
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION,
                    ),
                )
            },
            onStartShare = { durationMin -> viewModel.startLocationSharing(durationMin) },
            onStopShare = viewModel::stopLocationSharing,
            onBackClick = { viewModel.navigateTo(SiagaSubRoute.MAIN) },
        )

        SiagaSubRoute.STATUS -> SiagaStatusView(
            myStatus = state.myStatus,
            memberStatuses = state.memberStatuses,
            isSubmitting = state.isSubmitting,
            feedback = state.feedbackMessage,
            error = state.error,
            onUpdateStatus = viewModel::updateMyStatus,
            onBackClick = { viewModel.navigateTo(SiagaSubRoute.MAIN) },
        )

        SiagaSubRoute.MEMBERS -> SiagaMembersView(
            groupName = state.selectedGroup?.name ?: "Grup Siaga",
            members = state.members,
            onBackClick = { viewModel.navigateTo(SiagaSubRoute.MAIN) },
        )

        SiagaSubRoute.RONDA -> SiagaRondaView(
            rondaSchedule = state.rondaSchedule,
            isMutating = state.isRondaMutating,
            feedback = state.feedbackMessage,
            error = state.error,
            onRefresh = viewModel::reloadRonda,
            onAssignResident = viewModel::assignRonda,
            onRemoveAssignment = viewModel::removeRondaAssignment,
            onAutoGenerate = viewModel::autoGenerateRonda,
            onRemind = viewModel::remindRonda,
            onBackClick = { viewModel.navigateTo(SiagaSubRoute.MAIN) },
        )
    }
}

@Composable
private fun SiagaMainDashboardContent(
    state: SiagaUiState,
    isSosWindowOpen: Boolean,
    currentTimeWib: String,
    onBackClick: () -> Unit,
    onSelectGroup: (String) -> Unit,
    onSelectChannel: (String) -> Unit,
    onToggleChannelAdminOnly: (SiagaChannel) -> Unit,
    onRefresh: () -> Unit,
    onRequestMicPermission: () -> Unit,
    onRequestNearbyPermission: () -> Unit,
    onStartP2pDiscovery: () -> Unit,
    onConnectP2pPeer: (String) -> Unit,
    onStartPtt: () -> Unit,
    onStopPtt: () -> Unit,
    onToggleMute: () -> Unit,
    onNavigateSub: (SiagaSubRoute) -> Unit,
    onDismissFeedback: () -> Unit,
    onDismissError: () -> Unit,
) {
    var groupMenuExpanded by remember { mutableStateOf(false) }
    val selectedGroup = state.selectedGroup
    val activeChannel = state.selectedChannel

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Header Row (Persis Figma Frame 2)
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                IconButton(
                    onClick = onBackClick,
                    modifier = Modifier.size(44.dp),
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                        contentDescription = "Kembali ke Beranda",
                        tint = RukuninColors.CharcoalText,
                    )
                }
                Spacer(Modifier.width(4.dp))
                Column {
                    Text(
                        text = "RuangRT Siaga",
                        style = MaterialTheme.typography.titleLarge,
                    )
                    Text(
                        text = "Komunikasi & keamanan warga",
                        style = MaterialTheme.typography.labelSmall,
                        color = RukuninColors.MutedSlate,
                    )
                }
            }

            // Live Connectivity Pill
            val statusColor = when {
                state.wsConnected -> RukuninColors.SecondaryGreen
                state.connectivity.hasValidatedInternet -> RukuninColors.WarningAmber
                else -> RukuninColors.EmergencyRed
            }
            val statusLabel = when {
                state.wsConnected -> if (state.onlineUserCount > 0) "Online (${state.onlineUserCount})" else "Online"
                state.connectivity.hasValidatedInternet -> "Menyambung..."
                state.pendingOutboxCount > 0 -> "Antre ${state.pendingOutboxCount}"
                else -> "Offline"
            }
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = statusColor.copy(alpha = 0.12f),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .background(statusColor, CircleShape),
                    )
                    Text(
                        text = statusLabel,
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = statusColor,
                    )
                }
            }
        }

        if (state.isLoading && state.groups.isEmpty()) {
            RukuninListSkeleton(cardCount = 4)
            return@Column
        }

        if (!state.error.isNullOrBlank()) {
            RukuninCard(
                containerColor = RukuninColors.EmergencyTint,
                borderColor = RukuninColors.EmergencyRed.copy(alpha = 0.3f),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = state.error,
                        style = MaterialTheme.typography.bodySmall,
                        color = RukuninColors.EmergencyRedDark,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(onClick = onRefresh) {
                        Icon(Icons.Rounded.Refresh, contentDescription = "Muat ulang", tint = RukuninColors.EmergencyRedDark)
                    }
                    TextButton(onClick = onDismissError) {
                        Text("Tutup")
                    }
                }
            }
        }

        if (!state.feedbackMessage.isNullOrBlank()) {
            RukuninCard(
                containerColor = RukuninColors.PrimaryTint,
                borderColor = RukuninColors.SecondaryGreen.copy(alpha = 0.35f),
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = state.feedbackMessage,
                        style = MaterialTheme.typography.bodySmall,
                        color = RukuninColors.ForestGreen,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = onDismissFeedback) {
                        Text("Oke", color = RukuninColors.ForestGreen)
                    }
                }
            }
        }

        // Group Selector Card with Dropdown
        Box {
            Surface(
                onClick = { if (state.groups.size > 1) groupMenuExpanded = true },
                shape = RoundedCornerShape(14.dp),
                color = RukuninColors.PureWhite,
                border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .background(RukuninColors.PrimaryTint, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = (selectedGroup?.name?.firstOrNull() ?: 'R').toString(),
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = RukuninColors.ForestGreen,
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        Column {
                            Text(
                                text = selectedGroup?.name ?: "Belum ada grup Siaga",
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = RukuninColors.CharcoalText,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = "${state.members.size} anggota grup • ${state.onlineUserCount} online",
                                style = MaterialTheme.typography.labelSmall,
                                color = RukuninColors.MutedSlate,
                            )
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = onToggleMute, modifier = Modifier.size(36.dp)) {
                            Icon(
                                imageVector = if (state.speakerMuted) Icons.AutoMirrored.Rounded.VolumeOff else Icons.AutoMirrored.Rounded.VolumeUp,
                                contentDescription = if (state.speakerMuted) "Bunyikan speaker" else "Bisukan speaker",
                                tint = if (state.speakerMuted) RukuninColors.EmergencyRed else RukuninColors.ForestGreen,
                            )
                        }
                        if (state.groups.size > 1) {
                            Icon(
                                imageVector = Icons.Rounded.KeyboardArrowDown,
                                contentDescription = "Pilih grup",
                                tint = RukuninColors.MutedSlate,
                            )
                        }
                    }
                }
            }

            DropdownMenu(
                expanded = groupMenuExpanded,
                onDismissRequest = { groupMenuExpanded = false },
            ) {
                state.groups.forEach { group ->
                    DropdownMenuItem(
                        text = { Text(group.name) },
                        onClick = {
                            groupMenuExpanded = false
                            onSelectGroup(group.id)
                        },
                    )
                }
            }
        }

        // PUSH-TO-TALK Dark Hero Card (Figma Frame 2 + Live Hold-to-Talk Gesture)
        val floor = state.floorState
        val isTransmitting = floor is PttFloorUiState.Transmitting
        val isReceiving = floor is PttFloorUiState.Receiving
        val outerRingColor = when {
            isTransmitting -> RukuninColors.EmergencyRed.copy(alpha = 0.45f)
            isReceiving -> RukuninColors.SecondaryGreen.copy(alpha = 0.65f)
            else -> RukuninColors.SecondaryGreen.copy(alpha = 0.28f)
        }
        val innerRingColor = when {
            isTransmitting -> RukuninColors.EmergencyRed.copy(alpha = 0.72f)
            else -> RukuninColors.SecondaryGreen.copy(alpha = 0.45f)
        }

        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            color = RukuninColors.BrandForestGreen,
        ) {
            Box(modifier = Modifier.fillMaxWidth()) {
                BotanicalForestBackdrop(modifier = Modifier.matchParentSize())
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 18.dp),
                ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (activeChannel?.pttAdminOnly != false) {
                            "CHANNEL SIARAN PENGURUS"
                        } else {
                            "CHANNEL WALKIE TERBUKA"
                        },
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                        color = Color(0xFF9AC6B7),
                    )
                    if (state.isBroadcastSpeaker && activeChannel != null) {
                        Surface(
                            onClick = { onToggleChannelAdminOnly(activeChannel) },
                            shape = RoundedCornerShape(999.dp),
                            color = Color.White.copy(alpha = 0.14f),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    imageVector = if (activeChannel.pttAdminOnly) Icons.Rounded.Lock else Icons.Rounded.LockOpen,
                                    contentDescription = null,
                                    tint = RukuninColors.BrandWhite,
                                    modifier = Modifier.size(13.dp),
                                )
                                Text(
                                    text = if (activeChannel.pttAdminOnly) "Buka Warga" else "Kunci Pengurus",
                                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = RukuninColors.BrandWhite,
                                )
                            }
                        }
                    }
                }
                val channels = selectedGroup?.channels.orEmpty()
                if (channels.size > 1) {
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        channels.forEach { ch ->
                            val isSelectedCh = ch.id == activeChannel?.id
                            FilterChip(
                                selected = isSelectedCh,
                                onClick = { onSelectChannel(ch.id) },
                                label = {
                                    Text(
                                        text = "${ch.channelCode} · ${if (ch.pttAdminOnly) "Pengurus" else "Terbuka"}",
                                        style = MaterialTheme.typography.labelSmall,
                                    )
                                },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = Color.White.copy(alpha = 0.22f),
                                    selectedLabelColor = RukuninColors.BrandWhite,
                                    labelColor = Color(0xFFB7DDD0),
                                ),
                            )
                        }
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    text = if (state.canTransmitPtt) "Siarkan suara ke warga" else "Dengarkan siaran Pengurus RT",
                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.BrandWhite,
                )
                Spacer(Modifier.height(2.dp))
                val isChannelRestricted = !state.canTransmitPtt
                val pttInstruction = when {
                    isChannelRestricted && (activeChannel?.pttAdminOnly != false) && !state.isBroadcastSpeaker ->
                        "Mode Channel aktif — hanya Admin/Pengurus RT yang dapat berbicara di Walkie-Talkie"
                    isChannelRestricted ->
                        "Hak suara PTT di grup ini sedang dibatasi pengurus"
                    !state.hasMicPermission -> "Ketuk lingkaran untuk izinkan mikrofon"
                    floor is PttFloorUiState.Transmitting ->
                        "Sedang menyiarkan (${floor.remainingSec} detik tersisa) — lepas untuk berhenti"
                    floor is PttFloorUiState.Requesting -> "Meminta giliran bicara ke server..."
                    floor is PttFloorUiState.Receiving -> "${floor.speakerName} sedang berbicara..."
                    floor is PttFloorUiState.Denied -> floor.message
                    !state.wsConnected -> "Menunggu koneksi realtime Siaga..."
                    else -> "Tekan dan tahan tombol untuk berbicara"
                }
                Text(
                    text = pttInstruction,
                    style = MaterialTheme.typography.bodySmall,
                    color = if (floor is PttFloorUiState.Denied) Color(0xFFFCA5A5) else Color(0xFFB7DDD0),
                )

                Spacer(Modifier.height(20.dp))

                // Concentric Hold-to-Talk Button (strict try/finally so ACTION_CANCEL, scroll, or focus loss ALWAYS stops mic)
                val latestCanTransmit by rememberUpdatedState(state.canTransmitPtt)
                val latestHasMicPerm by rememberUpdatedState(state.hasMicPermission)
                val latestOnStartPtt by rememberUpdatedState(onStartPtt)
                val latestOnStopPtt by rememberUpdatedState(onStopPtt)
                val latestOnRequestMic by rememberUpdatedState(onRequestMicPermission)

                Box(
                    modifier = Modifier.fillMaxWidth(),
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        modifier = Modifier
                            .size(152.dp)
                            .background(outerRingColor, CircleShape)
                            .pointerInput(selectedGroup?.id, activeChannel?.id) {
                                detectTapGestures(
                                    onPress = {
                                        if (!latestCanTransmit) {
                                            latestOnStartPtt()
                                            return@detectTapGestures
                                        }
                                        if (!latestHasMicPerm) {
                                            latestOnRequestMic()
                                            return@detectTapGestures
                                        }
                                        latestOnStartPtt()
                                        try {
                                            tryAwaitRelease()
                                        } finally {
                                            // Always runs on finger lift, ACTION_CANCEL, scroll intercept, or cancellation
                                            latestOnStopPtt()
                                        }
                                    },
                                )
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(124.dp)
                                .background(innerRingColor, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(94.dp)
                                    .background(
                                        if (state.canTransmitPtt) RukuninColors.BrandWhite else Color(0xFFE2E8F0),
                                        CircleShape,
                                    ),
                                contentAlignment = Alignment.Center,
                            ) {
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Icon(
                                        imageVector = if (state.canTransmitPtt) Icons.Rounded.Mic else Icons.Rounded.MicOff,
                                        contentDescription = "Tombol Push To Talk",
                                        tint = when {
                                            !state.canTransmitPtt -> Color(0xFF475569)
                                            isTransmitting -> RukuninColors.BrandEmergencyRed
                                            else -> RukuninColors.BrandForestGreen
                                        },
                                        modifier = Modifier.size(30.dp),
                                    )
                                    Spacer(Modifier.height(2.dp))
                                    Text(
                                        text = when {
                                            !state.canTransmitPtt -> "DENGAR"
                                            !state.hasMicPermission -> "IZIN MIC"
                                            isTransmitting -> "${floor.remainingSec}s LIVE"
                                            floor is PttFloorUiState.Requesting -> "TUNGGU..."
                                            isReceiving -> "TERIMA"
                                            else -> "TAHAN"
                                        },
                                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                        color = when {
                                            !state.canTransmitPtt -> Color(0xFF475569)
                                            isTransmitting -> RukuninColors.BrandEmergencyRed
                                            else -> RukuninColors.BrandForestGreen
                                        },
                                    )
                                }
                            }
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))
                val channelLabel = activeChannel?.name ?: "Kanal umum"
                val channelStateLabel = when {
                    isTransmitting -> "Mengudara"
                    isReceiving -> "Menerima suara"
                    state.wsConnected -> "Siap digunakan"
                    else -> "Terputus"
                }
                Text(
                    text = "$channelLabel • $channelStateLabel",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFFB7DDD0),
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                )
                }
            }
        }

        // Red SOS Darurat Card
        Surface(
            onClick = { onNavigateSub(SiagaSubRoute.SOS) },
            shape = RoundedCornerShape(14.dp),
            color = RukuninColors.BrandEmergencyRed,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .background(RukuninColors.BrandWhite, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.ErrorOutline,
                            contentDescription = null,
                            tint = RukuninColors.BrandEmergencyRed,
                            modifier = Modifier.size(22.dp),
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text(
                            text = if (state.activeSosCount > 0) {
                                "${state.activeSosCount} SOS Darurat Aktif"
                            } else {
                                "Kirim SOS Darurat"
                            },
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = RukuninColors.BrandWhite,
                        )
                        Text(
                            text = if (state.activeSosCount > 0) {
                                "Ketuk untuk melihat & merespon kejadian"
                            } else if (isSosWindowOpen) {
                                "Aktif 08:00–17:00 WIB ($currentTimeWib WIB)"
                            } else {
                                "Tutup ($currentTimeWib WIB) • Aktif 08:00–17:00 WIB, gunakan Chat"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = RukuninColors.BrandWhite.copy(alpha = 0.9f),
                        )
                    }
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                    contentDescription = null,
                    tint = RukuninColors.BrandWhite,
                )
            }
        }

        // Akses cepat (4 compact tiles)
        Text(
            text = "Akses cepat",
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            color = RukuninColors.CharcoalText,
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            RukuninCompactQuickTile(
                label = "Chat",
                icon = Icons.AutoMirrored.Rounded.Chat,
                onClick = { onNavigateSub(SiagaSubRoute.CHAT) },
                modifier = Modifier.weight(1f),
            )
            RukuninCompactQuickTile(
                label = "Lokasi",
                icon = Icons.Rounded.LocationOn,
                onClick = { onNavigateSub(SiagaSubRoute.LOCATION) },
                modifier = Modifier.weight(1f),
            )
            RukuninCompactQuickTile(
                label = "Status",
                icon = Icons.Rounded.FavoriteBorder,
                onClick = { onNavigateSub(SiagaSubRoute.STATUS) },
                modifier = Modifier.weight(1f),
            )
            RukuninCompactQuickTile(
                label = "Anggota",
                icon = Icons.Rounded.Groups,
                onClick = { onNavigateSub(SiagaSubRoute.MEMBERS) },
                modifier = Modifier.weight(1f),
            )
        }

        // Jadwal Ronda shortcut & personal shift highlight
        val myNextRonda = state.rondaSchedule?.mySchedules?.firstOrNull { it.isToday }
            ?: state.rondaSchedule?.mySchedules?.firstOrNull()
        Surface(
            onClick = { onNavigateSub(SiagaSubRoute.RONDA) },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(
                1.dp,
                if (myNextRonda?.isToday == true) RukuninColors.SecondaryGreen.copy(alpha = 0.5f) else MaterialTheme.colorScheme.outlineVariant,
            ),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f),
                ) {
                    Surface(
                        shape = CircleShape,
                        color = if (myNextRonda?.isToday == true) {
                            RukuninColors.SecondaryGreen.copy(alpha = 0.16f)
                        } else {
                            MaterialTheme.colorScheme.primaryContainer
                        },
                        modifier = Modifier.size(38.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Rounded.Shield,
                                contentDescription = null,
                                tint = if (myNextRonda?.isToday == true) RukuninColors.SecondaryGreen else MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text(
                            text = if (myNextRonda?.isToday == true) {
                                "Giliran Ronda Malam Ini (${myNextRonda.dayLabel})"
                            } else {
                                "Jadwal Ronda Mingguan"
                            },
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Text(
                            text = when {
                                myNextRonda != null ->
                                    "Piket Anda: ${myNextRonda.dayLabel}, ${myNextRonda.startTime}–${myNextRonda.endTime} (${myNextRonda.postLocation})"
                                else -> "Lihat piket ronda 7 hari & posisi jaga RT"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        // Offline Wi-Fi Direct P2P Panel (muncul saat offline atau ada peer lokal)
        if (!state.wsConnected || state.p2pConnectedCount > 0 || state.p2pPeers.isNotEmpty()) {
            RukuninCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Mode Offline (Wi-Fi Direct)",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                        )
                        Text(
                            text = state.p2pStatusMessage
                                ?: "${state.p2pConnectedCount} perangkat terdekat terhubung",
                            style = MaterialTheme.typography.bodySmall,
                            color = RukuninColors.MutedSlate,
                        )
                    }
                    TextButton(
                        onClick = {
                            if (!state.hasNearbyPermission) onRequestNearbyPermission()
                            else onStartP2pDiscovery()
                        },
                    ) {
                        Text(if (!state.hasNearbyPermission) "Izinkan" else "Cari")
                    }
                }
                if (state.p2pPeers.isNotEmpty()) {
                    Spacer(Modifier.height(8.dp))
                    state.p2pPeers.forEach { peer ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(peer.deviceName, style = MaterialTheme.typography.bodyMedium)
                            TextButton(
                                onClick = { if (!peer.isConnected) onConnectP2pPeer(peer.deviceAddress) },
                                enabled = !peer.isConnected,
                            ) {
                                Text(if (peer.isConnected) "Terhubung" else "Hubungkan")
                            }
                        }
                    }
                }
            }
        }

        // Aktivitas grup
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Aktivitas grup",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                color = RukuninColors.CharcoalText,
            )
            TextButton(
                onClick = { onNavigateSub(SiagaSubRoute.CHAT) },
                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp),
            ) {
                Text(
                    text = "Lihat semua",
                    style = MaterialTheme.typography.labelLarge,
                    color = RukuninColors.SecondaryGreen,
                )
            }
        }

        val latestMessage = state.messages.lastOrNull()
        val latestStatus = state.memberStatuses.firstOrNull()
        RukuninCard(contentPadding = PaddingValues(14.dp)) {
            when {
                latestMessage != null -> {
                    ActivityPreviewRow(
                        initial = (latestMessage.senderName.firstOrNull() ?: 'W').toString(),
                        title = "${latestMessage.senderName}: ${latestMessage.content}",
                        subtitle = if (latestMessage.deliveryStatus == "queued_local") "Menunggu sinkronisasi lokal" else "Pesan grup terbaru",
                    )
                }
                latestStatus != null -> {
                    ActivityPreviewRow(
                        initial = (latestStatus.fullName.firstOrNull() ?: 'W').toString(),
                        title = "${latestStatus.fullName} berstatus ${latestStatus.status.labelId}",
                        subtitle = latestStatus.statusNote ?: "Pembaruan status warga",
                    )
                }
                else -> {
                    ActivityPreviewRow(
                        initial = "R",
                        title = "Belum ada aktivitas terbaru di grup ini",
                        subtitle = "Gunakan PTT atau Chat untuk mulai berkoordinasi",
                    )
                }
            }
        }

        Spacer(Modifier.height(10.dp))
    }
}

@Composable
private fun ActivityPreviewRow(
    initial: String,
    title: String,
    subtitle: String,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .background(RukuninColors.PrimaryTint, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = initial,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = RukuninColors.ForestGreen,
            )
        }
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                color = RukuninColors.CharcoalText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.labelSmall,
                color = RukuninColors.MutedSlate,
            )
        }
    }
}
