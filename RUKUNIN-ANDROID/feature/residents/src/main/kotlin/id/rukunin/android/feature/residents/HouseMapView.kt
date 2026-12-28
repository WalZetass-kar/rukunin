package id.rukunin.android.feature.residents

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.LocationOff
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.Household
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

private enum class MapPinFilter { ALL, PINNED, UNPINNED }

@Composable
internal fun HouseMapSection(
    tenantLabel: String,
    households: List<Household>,
    allHouseholdsCount: Int,
    canEditPin: Boolean,
    isSubmitting: Boolean,
    isLocating: Boolean,
    onRequestGpsPin: (householdId: String) -> Unit,
    onSaveLocation: (householdId: String, lat: Double?, lng: Double?) -> Unit,
) {
    val context = LocalContext.current
    var pinFilter by remember { mutableStateOf(MapPinFilter.ALL) }
    var selectedHouseholdId by remember(households) {
        mutableStateOf<String?>(null)
    }
    var pickTargetHouseholdId by remember { mutableStateOf<String?>(null) }
    var pickDraftLat by remember { mutableStateOf<Double?>(null) }
    var pickDraftLng by remember { mutableStateOf<Double?>(null) }

    val pinnedCount = remember(households) {
        households.count { it.latitude != null && it.longitude != null }
    }
    val unpinnedCount = households.size - pinnedCount

    val displayedHouseholds = remember(households, pinFilter) {
        when (pinFilter) {
            MapPinFilter.ALL -> households
            MapPinFilter.PINNED -> households.filter { it.latitude != null && it.longitude != null }
            MapPinFilter.UNPINNED -> households.filter { it.latitude == null || it.longitude == null }
        }
    }

    LaunchedEffect(households, selectedHouseholdId) {
        if (selectedHouseholdId != null && households.none { it.id == selectedHouseholdId }) {
            selectedHouseholdId = households.firstOrNull { it.latitude != null && it.longitude != null }?.id
                ?: households.firstOrNull()?.id
        } else if (selectedHouseholdId == null && households.isNotEmpty()) {
            selectedHouseholdId = households.firstOrNull { it.latitude != null && it.longitude != null }?.id
                ?: households.firstOrNull()?.id
        }
    }

    val selectedHousehold = remember(households, selectedHouseholdId) {
        households.firstOrNull { it.id == selectedHouseholdId }
    }
    val pickTargetHousehold = remember(households, pickTargetHouseholdId) {
        households.firstOrNull { it.id == pickTargetHouseholdId }
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Banner isolasi per RT
        RukuninCard(
            containerColor = RukuninColors.PrimaryTint,
            borderColor = RukuninColors.ForestGreen.copy(alpha = 0.25f),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (tenantLabel.isNotBlank()) "Peta Rumah • $tenantLabel" else "Peta Rumah RT Aktif",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                        color = RukuninColors.ForestGreen,
                    )
                    Text(
                        text = "$pinnedCount dari $allHouseholdsCount rumah memiliki titik pin lokasi (khusus RT aktif).",
                        style = MaterialTheme.typography.labelSmall,
                        color = RukuninColors.ForestGreen.copy(alpha = 0.85f),
                    )
                }
                Icon(
                    imageVector = Icons.Rounded.Map,
                    contentDescription = null,
                    tint = RukuninColors.ForestGreen,
                    modifier = Modifier.size(26.dp),
                )
            }
        }

        // Mode pilih titik langsung di peta
        if (pickTargetHousehold != null) {
            RukuninCard(
                containerColor = RukuninColors.WarningAmber.copy(alpha = 0.14f),
                borderColor = RukuninColors.WarningAmber,
            ) {
                Text(
                    text = "Mode Pilih Pin Peta — Rumah ${pickTargetHousehold.houseCode}",
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.CharcoalText,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = if (pickDraftLat != null && pickDraftLng != null) {
                        String.format(Locale.US, "Titik dipilih: %.6f, %.6f. Ketuk 'Simpan Pin' atau ketuk peta lagi untuk menggeser.", pickDraftLat, pickDraftLng)
                    } else {
                        "Ketuk langsung area pada peta di bawah untuk meletakkan pin rumah."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = RukuninColors.MutedSlate,
                )
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    RukuninPrimaryButton(
                        text = "Simpan Pin",
                        isLoading = isSubmitting,
                        enabled = pickDraftLat != null && pickDraftLng != null && !isSubmitting,
                        onClick = {
                            val lat = pickDraftLat
                            val lng = pickDraftLng
                            if (lat != null && lng != null) {
                                onSaveLocation(pickTargetHousehold.id, lat, lng)
                                pickTargetHouseholdId = null
                                pickDraftLat = null
                                pickDraftLng = null
                            }
                        },
                        modifier = Modifier.weight(1f),
                    )
                    RukuninSecondaryButton(
                        text = "Batal",
                        enabled = !isSubmitting,
                        onClick = {
                            pickTargetHouseholdId = null
                            pickDraftLat = null
                            pickDraftLng = null
                        },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        // 1 Map Besar Interaktif (Leaflet OSM via HTTPS WebView)
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .height(350.dp)
                .clip(RoundedCornerShape(16.dp)),
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
        ) {
            HouseLeafletWebView(
                households = displayedHouseholds,
                selectedHouseholdId = selectedHouseholdId,
                isPickMode = pickTargetHouseholdId != null,
                pickDraftLat = pickDraftLat,
                pickDraftLng = pickDraftLng,
                onSelectHousehold = { hhId -> selectedHouseholdId = hhId },
                onPickLocation = { lat, lng ->
                    pickDraftLat = lat
                    pickDraftLng = lng
                },
            )
        }

        // Filter pin
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            FilterChip(
                selected = pinFilter == MapPinFilter.ALL,
                onClick = { pinFilter = MapPinFilter.ALL },
                label = { Text("Semua (${households.size})") },
            )
            FilterChip(
                selected = pinFilter == MapPinFilter.PINNED,
                onClick = { pinFilter = MapPinFilter.PINNED },
                label = { Text("Ada Pin ($pinnedCount)") },
            )
            FilterChip(
                selected = pinFilter == MapPinFilter.UNPINNED,
                onClick = { pinFilter = MapPinFilter.UNPINNED },
                label = { Text("Belum Pin ($unpinnedCount)") },
            )
        }

        // Detail Rumah Terpilih
        if (selectedHousehold != null) {
            val hh = selectedHousehold
            val hasPin = hh.latitude != null && hh.longitude != null
            RukuninCard(
                borderColor = RukuninColors.ForestGreen.copy(alpha = 0.4f),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    RukuninStatusChip(
                        label = "Rumah ${hh.houseCode}",
                        icon = Icons.Rounded.Home,
                        containerColor = RukuninColors.PrimaryTint,
                        contentColor = RukuninColors.ForestGreen,
                    )
                    RukuninStatusChip(
                        label = if (hasPin) "Pin Aktif" else "Belum Dipin",
                        icon = if (hasPin) Icons.Rounded.LocationOn else Icons.Rounded.LocationOff,
                        containerColor = if (hasPin) RukuninColors.PrimaryTint else MaterialTheme.colorScheme.surfaceVariant,
                        contentColor = if (hasPin) RukuninColors.SecondaryGreen else RukuninColors.MutedSlate,
                    )
                }
                hh.addressDetail?.takeIf { it.isNotBlank() }?.let { addr ->
                    Spacer(Modifier.height(8.dp))
                    Text(addr, style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                }
                if (hasPin) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = String.format(Locale.US, "Koordinat: %.6f, %.6f", hh.latitude, hh.longitude),
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RukuninColors.SecondaryGreen,
                    )
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Penghuni (${hh.residents.size}):",
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                )
                Spacer(Modifier.height(4.dp))
                if (hh.residents.isEmpty()) {
                    Text("Belum ada data warga terdaftar.", style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                } else {
                    hh.residents.forEach { r ->
                        val meta = listOfNotNull(
                            r.nik?.let { "NIK $it" },
                            r.noKk?.let { "KK $it" },
                            r.phone,
                        ).joinToString(" • ")
                        Text(
                            text = "• ${r.fullName}${if (meta.isNotBlank()) " ($meta)" else ""}",
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }

                Spacer(Modifier.height(10.dp))
                if (hasPin) {
                    RukuninSecondaryButton(
                        text = "Buka Navigasi Google Maps",
                        onClick = {
                            val lat = hh.latitude!!
                            val lng = hh.longitude!!
                            val label = Uri.encode("Rumah ${hh.houseCode}")
                            val geoIntent = Intent(Intent.ACTION_VIEW, Uri.parse("geo:$lat,$lng?q=$lat,$lng($label)"))
                            runCatching { context.startActivity(geoIntent) }.onFailure {
                                val webIntent = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps?q=$lat,$lng"))
                                context.startActivity(webIntent)
                            }
                        },
                    )
                }

                if (canEditPin) {
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        RukuninSecondaryButton(
                            text = "Pilih di Peta",
                            enabled = !isSubmitting,
                            onClick = {
                                pickTargetHouseholdId = hh.id
                                pickDraftLat = hh.latitude
                                pickDraftLng = hh.longitude
                            },
                            modifier = Modifier.weight(1f),
                        )
                        RukuninSecondaryButton(
                            text = if (isLocating) "GPS..." else "Ambil GPS",
                            enabled = !isLocating && !isSubmitting,
                            onClick = { onRequestGpsPin(hh.id) },
                            modifier = Modifier.weight(1f),
                        )
                    }
                    if (hasPin) {
                        Spacer(Modifier.height(6.dp))
                        RukuninSecondaryButton(
                            text = "Hapus Pin Rumah",
                            enabled = !isSubmitting,
                            onClick = { onSaveLocation(hh.id, null, null) },
                        )
                    }
                }
            }
        }

        // Daftar Rumah Hasil Filter (klik untuk fokuskan peta)
        Text(
            text = "Daftar Lokasi Rumah (${displayedHouseholds.size})",
            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
        )
        if (displayedHouseholds.isEmpty()) {
            RukuninCard {
                Text(
                    text = "Tidak ada rumah pada filter atau pencarian saat ini.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RukuninColors.MutedSlate,
                )
            }
        } else {
            RukuninCard(contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp)) {
                displayedHouseholds.forEachIndexed { idx, hh ->
                    if (idx > 0) {
                        HorizontalDivider(thickness = 1.dp, color = RukuninColors.HairlineBorder)
                    }
                    val hasPin = hh.latitude != null && hh.longitude != null
                    val isSelected = hh.id == selectedHouseholdId
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { selectedHouseholdId = hh.id }
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "${hh.houseCode}${if (isSelected) " (Dipilih)" else ""}",
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    fontWeight = if (isSelected) FontWeight.Bold else FontWeight.SemiBold,
                                ),
                                color = if (isSelected) RukuninColors.ForestGreen else MaterialTheme.colorScheme.onSurface,
                            )
                            val primaryNames = hh.residents.joinToString(", ") { it.fullName }.ifBlank { "Belum ada penghuni" }
                            Text(
                                text = primaryNames,
                                style = MaterialTheme.typography.labelSmall,
                                color = RukuninColors.MutedSlate,
                            )
                            val niks = hh.residents.mapNotNull { it.nik }.joinToString(", ")
                            if (niks.isNotBlank()) {
                                Text(
                                    text = "NIK: $niks",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = RukuninColors.MutedSlate,
                                )
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                        Icon(
                            imageVector = if (hasPin) Icons.Rounded.LocationOn else Icons.Rounded.LocationOff,
                            contentDescription = if (hasPin) "Ada pin lokasi" else "Belum dipin",
                            tint = if (hasPin) RukuninColors.SecondaryGreen else RukuninColors.MutedSlate,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
            }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility")
@Composable
private fun HouseLeafletWebView(
    households: List<Household>,
    selectedHouseholdId: String?,
    isPickMode: Boolean,
    pickDraftLat: Double?,
    pickDraftLng: Double?,
    onSelectHousehold: (String) -> Unit,
    onPickLocation: (Double, Double) -> Unit,
) {
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var isPageReady by remember { mutableStateOf(false) }

    val payloadJson = remember(households, selectedHouseholdId, isPickMode, pickDraftLat, pickDraftLng) {
        val arr = JSONArray()
        households.forEach { hh ->
            val lat = hh.latitude
            val lng = hh.longitude
            if (lat != null && lng != null) {
                val residentsText = hh.residents.joinToString(", ") { r ->
                    if (!r.nik.isNullOrBlank()) "${r.fullName} (NIK ${r.nik})" else r.fullName
                }
                arr.put(
                    JSONObject().apply {
                        put("id", hh.id)
                        put("houseCode", hh.houseCode)
                        put("address", hh.addressDetail ?: "")
                        put("residents", residentsText)
                        put("lat", lat)
                        put("lng", lng)
                    },
                )
            }
        }
        JSONObject().apply {
            put("houses", arr)
            put("selectedId", selectedHouseholdId ?: JSONObject.NULL)
            put("isPickMode", isPickMode)
            put("pickLat", pickDraftLat ?: JSONObject.NULL)
            put("pickLng", pickDraftLng ?: JSONObject.NULL)
        }.toString()
    }

    val bridge = remember {
        val mainHandler = Handler(Looper.getMainLooper())
        object {
            @JavascriptInterface
            fun onSelectHousehold(id: String) {
                mainHandler.post { onSelectHousehold(id) }
            }

            @JavascriptInterface
            fun onPickLocation(lat: Double, lng: Double) {
                mainHandler.post { onPickLocation(lat, lng) }
            }
        }
    }

    LaunchedEffect(isPageReady, payloadJson) {
        if (isPageReady) {
            val encoded = JSONObject.quote(payloadJson)
            webViewRef?.evaluateJavascript("window.renderHouseholds(JSON.parse($encoded));", null)
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            webViewRef?.destroy()
            webViewRef = null
        }
    }

    AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = { ctx ->
            WebView(ctx).apply {
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    loadsImagesAutomatically = true
                    mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    builtInZoomControls = false
                    displayZoomControls = false
                }
                setOnTouchListener { v, event ->
                    when (event.actionMasked) {
                        MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE ->
                            v.parent?.requestDisallowInterceptTouchEvent(true)
                        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL ->
                            v.parent?.requestDisallowInterceptTouchEvent(false)
                    }
                    false
                }
                addJavascriptInterface(bridge, "AndroidMapBridge")
                webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        isPageReady = true
                        val encoded = JSONObject.quote(payloadJson)
                        view?.evaluateJavascript("window.renderHouseholds(JSON.parse($encoded));", null)
                    }
                }
                loadDataWithBaseURL(
                    "https://ruangrt.walworks.my.id/",
                    LEAFLET_MAP_HTML,
                    "text/html",
                    "UTF-8",
                    null,
                )
                webViewRef = this
            }
        },
    )
}

private val LEAFLET_MAP_HTML = """
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
  html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: #e8eef5; font-family: system-ui, -apple-system, sans-serif; }
  .pin-wrap { position: relative; width: 32px; height: 40px; }
  .pin-label {
    position: absolute; left: 50%; top: 40px; transform: translateX(-50%);
    background: rgba(15, 23, 42, 0.88); color: #ffffff;
    font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 6px;
    white-space: nowrap; box-shadow: 0 1px 4px rgba(0,0,0,0.25);
  }
  .pin-label.selected { background: #0f766e; border: 1px solid #fff; }
  #empty-banner {
    display: none; position: absolute; left: 12px; right: 12px; bottom: 12px; z-index: 900;
    background: rgba(255,255,255,0.94); color: #0f172a; padding: 8px 12px; border-radius: 10px;
    font-size: 12px; box-shadow: 0 2px 8px rgba(0,0,0,0.15); border: 1px solid #cbd5e1;
  }
</style>
</head>
<body>
<div id="map"></div>
<div id="empty-banner">Belum ada rumah dengan pin lokasi pada filter ini.</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
  var map = L.map('map', { zoomControl: true }).setView([-6.2, 106.816666], 15);
  var primaryTiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  });
  var fallbackLoaded = false;
  primaryTiles.on('tileerror', function () {
    if (fallbackLoaded) return;
    fallbackLoaded = true;
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19
    }).addTo(map);
  });
  primaryTiles.addTo(map);

  var markersLayer = L.layerGroup().addTo(map);
  var pickLayer = L.layerGroup().addTo(map);
  var isPickMode = false;
  var hasFitInitial = false;
  var lastSelectedId = null;

  function makePinIcon(label, selected, isDraft) {
    var fill = isDraft ? '#d97706' : (selected ? '#0f766e' : '#059669');
    var ring = selected ? '#fde047' : '#ffffff';
    var svg = '<svg width="32" height="40" viewBox="0 0 32 40" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M16 1C8.268 1 2 7.268 2 15c0 9.6 12.1 22.8 13.35 24.14a.88.88 0 0 0 1.3 0C17.9 37.8 30 24.6 30 15 30 7.268 23.732 1 16 1Z" fill="' + fill + '" stroke="' + ring + '" stroke-width="2.5"/>' +
      '<circle cx="16" cy="15" r="5" fill="#ffffff"/>' +
      '</svg>';
    var safeLabel = String(label || '').replace(/[<>&"]/g, '');
    return L.divIcon({
      className: '',
      iconSize: [32, 40],
      iconAnchor: [16, 40],
      popupAnchor: [0, -38],
      html: '<div class="pin-wrap">' + svg + '<div class="pin-label' + (selected ? ' selected' : '') + '">' + safeLabel + '</div></div>'
    });
  }

  map.on('click', function (e) {
    if (!isPickMode) return;
    if (window.AndroidMapBridge && window.AndroidMapBridge.onPickLocation) {
      window.AndroidMapBridge.onPickLocation(e.latlng.lat, e.latlng.lng);
    }
  });

  window.renderHouseholds = function (payload) {
    if (!payload) return;
    isPickMode = !!payload.isPickMode;
    markersLayer.clearLayers();
    pickLayer.clearLayers();

    var houses = Array.isArray(payload.houses) ? payload.houses : [];
    var banner = document.getElementById('empty-banner');
    banner.style.display = (houses.length === 0 && !isPickMode) ? 'block' : 'none';

    var bounds = [];
    var selectedMarker = null;

    houses.forEach(function (hh) {
      var selected = payload.selectedId === hh.id;
      var marker = L.marker([hh.lat, hh.lng], {
        icon: makePinIcon(hh.houseCode, selected, false)
      });
      var safeTitle = String(hh.houseCode || '').replace(/[<>&]/g, '');
      var safeRes = String(hh.residents || 'Belum ada penghuni').replace(/[<>&]/g, '');
      var safeAddr = String(hh.address || '').replace(/[<>&]/g, '');
      marker.bindPopup('<b>Rumah ' + safeTitle + '</b><br/>' + safeRes + (safeAddr ? '<br/><small>' + safeAddr + '</small>' : ''));
      marker.on('click', function () {
        if (!isPickMode && window.AndroidMapBridge && window.AndroidMapBridge.onSelectHousehold) {
          window.AndroidMapBridge.onSelectHousehold(hh.id);
        }
      });
      marker.addTo(markersLayer);
      bounds.push([hh.lat, hh.lng]);
      if (selected) selectedMarker = marker;
    });

    if (isPickMode && payload.pickLat != null && payload.pickLng != null) {
      L.marker([payload.pickLat, payload.pickLng], {
        icon: makePinIcon('Pin Baru', true, true)
      }).addTo(pickLayer);
    }

    if (selectedMarker && payload.selectedId !== lastSelectedId) {
      lastSelectedId = payload.selectedId;
      map.setView(selectedMarker.getLatLng(), Math.max(map.getZoom(), 17), { animate: true });
      selectedMarker.openPopup();
    } else if (!hasFitInitial && bounds.length > 0) {
      hasFitInitial = true;
      if (bounds.length === 1) {
        map.setView(bounds[0], 17);
      } else {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 17 });
      }
    }
  };
</script>
</body>
</html>
""".trimIndent()
