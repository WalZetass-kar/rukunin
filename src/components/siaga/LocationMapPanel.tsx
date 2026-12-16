import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Compass,
  ExternalLink,
  Map as MapIcon,
  MapPin,
  Navigation,
  Radar,
  Radio,
  ShieldCheck,
  Siren,
  Square,
} from 'lucide-react';
import { apiJson } from '../../lib/firebase.ts';
import { ListRowsSkeleton } from '../Skeletons.tsx';
import { ConfirmDialog, EmptyState } from '../UIPrimitives.tsx';
import {
  buildSafeOsmUrl,
  EMERGENCY_TYPE_META,
  formatRelativeTimeId,
  type SiagaGroup,
  type SiagaLocationPin,
  type SiagaSosAlert,
  type SiagaWsEnvelope,
} from './types.ts';

interface ActiveShareInfo {
  shareId: string;
  userId: string;
  shareMode: string;
  precisionLevel: string;
  expiresAt: string;
}

interface LocationMapPanelProps {
  groups: SiagaGroup[];
  selectedGroupId: string;
  onSelectGroup: (groupId: string) => void;
  currentUserId: string;
  activeSos: SiagaSosAlert[];
  subscribe: (handler: (envelope: SiagaWsEnvelope) => void) => () => void;
  onActiveShareChange?: (share: ActiveShareInfo | null) => void;
}

const FRESHNESS_LABELS: Record<string, { label: string; color: string }> = {
  realtime: { label: 'Real-time (≤ 2 mnt)', color: 'text-[#2E765D]' },
  last_known: { label: 'Terakhir Diketahui', color: 'text-[#D97706]' },
  expired: { label: 'Kedaluwarsa', color: 'text-[#64748B]' },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const LocationMapPanel: React.FC<LocationMapPanelProps> = ({
  groups,
  selectedGroupId,
  onSelectGroup,
  currentUserId,
  activeSos,
  subscribe,
  onActiveShareChange,
}) => {
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;

  const [locations, setLocations] = useState<SiagaLocationPin[]>([]);
  const [myActiveShare, setMyActiveShare] = useState<ActiveShareInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Share form options
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [precisionLevel, setPrecisionLevel] = useState<'exact' | 'approximate_100m'>('exact');
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [confirmStopOpen, setConfirmStopOpen] = useState(false);
  const [selectedPinKey, setSelectedPinKey] = useState<string | null>(null);
  const [mapViewMode, setMapViewMode] = useState<'osm' | 'radar'>(() =>
    typeof navigator !== 'undefined' && navigator.onLine ? 'osm' : 'radar',
  );

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const lastFittedGroupRef = useRef<string | null>(null);
  const lastFittedCountRef = useRef<number>(0);

  const loadLocations = useCallback(async () => {
    if (!activeGroup) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson<{
        locations: SiagaLocationPin[];
        myActiveShare: ActiveShareInfo | null;
      }>(`/api/v1/siaga/groups/${activeGroup.id}/locations`);
      setLocations(data.locations ?? []);
      setMyActiveShare(data.myActiveShare ?? null);
      onActiveShareChange?.(data.myActiveShare ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat peta lokasi anggota.');
    } finally {
      setLoading(false);
    }
  }, [activeGroup, onActiveShareChange]);

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  useEffect(() => {
    return subscribe((env) => {
      if (env.event === 'location.updated') {
        const gid = String(env.data.group_id ?? '');
        if (!activeGroup || gid !== activeGroup.id) return;
        void loadLocations();
      }
    });
  }, [activeGroup, loadLocations, subscribe]);

  const handleStartSharing = () => {
    if (!activeGroup) return;
    if (!navigator.geolocation) {
      setError('Perangkat/browser ini tidak mendukung fitur GPS.');
      return;
    }
    setStarting(true);
    setError(null);
    setNotice(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await apiJson('/api/v1/siaga/location/share', {
            method: 'POST',
            body: JSON.stringify({
              groupId: activeGroup.id,
              shareMode: durationMinutes >= 240 ? 'patrol_shift' : 'timed_live',
              precisionLevel,
              durationMinutes,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracyMeters: Number.isFinite(pos.coords.accuracy)
                ? Math.round(pos.coords.accuracy)
                : null,
            }),
          });
          setNotice(
            `Berbagi lokasi aktif selama ${durationMinutes} menit (${
              precisionLevel === 'exact' ? 'Koordinat Tepat' : 'Perkiraan ~100m'
            }).`,
          );
          await loadLocations();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal memulai berbagi lokasi.');
        } finally {
          setStarting(false);
        }
      },
      () => {
        setStarting(false);
        setError('Izin GPS ditolak oleh browser. Aktifkan izin lokasi untuk membagikan posisi.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleConfirmStopSharing = async () => {
    if (!myActiveShare) return;
    setStopping(true);
    setError(null);
    try {
      await apiJson(`/api/v1/siaga/location/share/${myActiveShare.shareId}`, {
        method: 'DELETE',
      });
      setMyActiveShare(null);
      onActiveShareChange?.(null);
      setConfirmStopOpen(false);
      setNotice('Berbagi lokasi telah dihentikan. Posisi Anda tidak lagi ditampilkan.');
      await loadLocations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghentikan berbagi lokasi.');
    } finally {
      setStopping(false);
    }
  };

  // Combine member pins + SOS pins with valid coordinates for radar map plotting
  const plottedPoints = useMemo(() => {
    const items: Array<{
      key: string;
      kind: 'member' | 'sos';
      label: string;
      sublabel: string;
      lat: number;
      lng: number;
      freshness: string;
      recordedAt: string;
      isMe?: boolean;
    }> = [];

    for (const loc of locations) {
      if (Number.isFinite(loc.latitude) && Number.isFinite(loc.longitude)) {
        items.push({
          key: `loc-${loc.shareId}`,
          kind: 'member',
          label: loc.fullName,
          sublabel:
            loc.precisionLevel === 'approximate_100m'
              ? 'Perkiraan ~100m'
              : `Akurasi ±${loc.accuracyMeters ?? 15}m`,
          lat: loc.latitude,
          lng: loc.longitude,
          freshness: loc.freshnessState,
          recordedAt: loc.recordedAt,
          isMe: loc.userId === currentUserId,
        });
      }
    }

    for (const sos of activeSos) {
      if (activeGroup && sos.groupId !== activeGroup.id) continue;
      const lat = sos.latitude ? Number(sos.latitude) : NaN;
      const lng = sos.longitude ? Number(sos.longitude) : NaN;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        items.push({
          key: `sos-${sos.id}`,
          kind: 'sos',
          label: `SOS: ${EMERGENCY_TYPE_META[sos.emergencyType]?.shortLabel ?? sos.emergencyType}`,
          sublabel: `Pelapor: ${sos.senderName}`,
          lat,
          lng,
          freshness: 'realtime',
          recordedAt: sos.triggeredAt,
        });
      }
    }

    return items;
  }, [activeGroup, activeSos, currentUserId, locations]);

  // Normalize lat/lng coordinates to 12%..88% SVG viewport coordinates
  const projectedPoints = useMemo(() => {
    if (plottedPoints.length === 0) return [];
    const lats = plottedPoints.map((p) => p.lat);
    const lngs = plottedPoints.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = Math.max(0.002, maxLat - minLat);
    const lngSpan = Math.max(0.002, maxLng - minLng);

    return plottedPoints.map((p, idx) => {
      const x =
        plottedPoints.length === 1
          ? 50
          : 15 + ((p.lng - minLng) / lngSpan) * 70;
      const y =
        plottedPoints.length === 1
          ? 50
          : 82 - ((p.lat - minLat) / latSpan) * 64;
      // Small deterministic offset if two pins share exact same coords
      const jitterX = plottedPoints.length > 1 && maxLng === minLng ? (idx % 3 - 1) * 8 : 0;
      const jitterY = plottedPoints.length > 1 && maxLat === minLat ? (Math.floor(idx / 3) - 0.5) * 8 : 0;
      return {
        ...p,
        x: Math.min(88, Math.max(12, x + jitterX)),
        y: Math.min(86, Math.max(14, y + jitterY)),
      };
    });
  }, [plottedPoints]);

  const selectedPoint =
    projectedPoints.find((p) => p.key === selectedPinKey) ?? projectedPoints[0] ?? null;

  // Initialize and tear down Leaflet instance ONLY when mapViewMode switches
  useEffect(() => {
    if (mapViewMode !== 'osm' || !mapContainerRef.current) {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        markerLayerRef.current = null;
      }
      return;
    }

    if (!leafletMapRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [-6.2, 106.816666],
        zoom: 15,
        zoomControl: true,
        zoomAnimation: false,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(map);
      leafletMapRef.current = map;
      markerLayerRef.current = L.layerGroup().addTo(map);
      lastFittedGroupRef.current = null;
      lastFittedCountRef.current = 0;

      const observer = new ResizeObserver(() => {
        leafletMapRef.current?.invalidateSize({ animate: false });
      });
      observer.observe(mapContainerRef.current);

      return () => {
        observer.disconnect();
        if (leafletMapRef.current) {
          leafletMapRef.current.remove();
          leafletMapRef.current = null;
          markerLayerRef.current = null;
        }
      };
    }
  }, [mapViewMode]);

  const recenterMapToPoints = useCallback(() => {
    const map = leafletMapRef.current;
    if (!map || plottedPoints.length === 0) return;
    if (plottedPoints.length === 1) {
      map.setView([plottedPoints[0].lat, plottedPoints[0].lng], 17, { animate: false });
    } else {
      const bounds = L.latLngBounds(plottedPoints.map((pt) => [pt.lat, pt.lng] as [number, number]));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 17, animate: false });
    }
  }, [plottedPoints]);

  // Update markers without snapping camera on pin click or repeated polls
  useEffect(() => {
    if (mapViewMode !== 'osm' || !leafletMapRef.current || !markerLayerRef.current) return;
    const map = leafletMapRef.current;
    const layer = markerLayerRef.current;
    layer.clearLayers();

    if (plottedPoints.length > 0) {
      for (const pt of plottedPoints) {
        const isSos = pt.kind === 'sos';
        const isSelected = selectedPinKey === pt.key;
        const bgColor = isSos ? '#DC2626' : pt.isMe ? '#2E765D' : '#173C35';
        const ring = isSelected ? 'box-shadow:0 0 0 4px rgba(23,60,53,0.32);' : '';
        const icon = L.divIcon({
          className: 'rukunin-siaga-pin',
          html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-85%);">
            <div style="width:28px;height:28px;border-radius:9999px;background:${bgColor};border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:11px;${ring}">${isSos ? '!' : '●'}</div>
            <div style="margin-top:2px;padding:1px 6px;border-radius:4px;background:rgba(255,255,255,0.95);border:1px solid #E2E8F0;font-size:10px;font-weight:600;color:#173C35;white-space:nowrap;">${escapeHtml(pt.label)}</div>
          </div>`,
          iconSize: [0, 0],
        });

        const marker = L.marker([pt.lat, pt.lng], { icon });
        marker.on('click', () => setSelectedPinKey(pt.key));
        marker.addTo(layer);
      }

      const groupChanged = lastFittedGroupRef.current !== (activeGroup?.id ?? null);
      const firstPointsLoaded = lastFittedCountRef.current === 0 && plottedPoints.length > 0;
      if (groupChanged || firstPointsLoaded) {
        lastFittedGroupRef.current = activeGroup?.id ?? null;
        lastFittedCountRef.current = plottedPoints.length;
        if (plottedPoints.length === 1) {
          map.setView([plottedPoints[0].lat, plottedPoints[0].lng], 17, { animate: false });
        } else {
          const bounds = L.latLngBounds(plottedPoints.map((pt) => [pt.lat, pt.lng] as [number, number]));
          map.fitBounds(bounds, { padding: [40, 40], maxZoom: 17, animate: false });
        }
      } else {
        lastFittedCountRef.current = plottedPoints.length;
      }
    } else {
      lastFittedCountRef.current = 0;
    }
  }, [mapViewMode, plottedPoints, selectedPinKey, activeGroup?.id]);

  return (
    <div className="space-y-6">
      {/* Privacy-First Location Sharing Controls */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
          <div>
            <h2 className="text-sm font-bold text-[#173C35]">Berbagi Lokasi Selektif (Opt-In)</h2>
            <p className="text-xs text-[#64748B]">
              Lokasi Anda tidak pernah dibagikan otomatis. Pilih durasi & presisi, atau hentikan kapan saja dengan satu klik.
            </p>
          </div>
          <select
            value={activeGroup?.id ?? ''}
            onChange={(e) => onSelectGroup(e.target.value)}
            className="min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-xs font-medium text-[#173C35] bg-white"
          >
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-3.5 py-2.5 text-xs text-[#DC2626]">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-[#2E765D]/30 bg-[#ECFDF5] px-3.5 py-2.5 text-xs text-[#173C35]">
            {notice}
          </div>
        )}

        {myActiveShare ? (
          <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Radio className="w-5 h-5 text-[#2E765D] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#173C35]">
                  Berbagi Lokasi Anda Sedang Aktif
                </p>
                <p className="text-xs text-[#2E765D] mt-0.5">
                  Presisi:{' '}
                  {myActiveShare.precisionLevel === 'approximate_100m'
                    ? 'Perkiraan ~100 meter'
                    : 'Koordinat Tepat'}{' '}
                  · Berakhir otomatis {formatRelativeTimeId(myActiveShare.expiresAt)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmStopOpen(true)}
              className="min-h-[42px] px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Hentikan Berbagi Lokasi</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Durasi Berbagi</label>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
              >
                <option value={15}>15 Menit (Singkat)</option>
                <option value={60}>1 Jam (Koordinasi)</option>
                <option value={240}>4 Jam (Shift Ronda)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Tingkat Privasi Lokasi</label>
              <select
                value={precisionLevel}
                onChange={(e) => setPrecisionLevel(e.target.value as 'exact' | 'approximate_100m')}
                className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
              >
                <option value="exact">Koordinat Tepat (Ronda / Darurat)</option>
                <option value="approximate_100m">Perkiraan Radius ~100m (Privasi)</option>
              </select>
            </div>
            <button
              type="button"
              disabled={starting || !activeGroup}
              onClick={handleStartSharing}
              className="min-h-[42px] px-4 rounded-lg bg-[#173C35] hover:bg-[#1f5148] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Navigation className="w-4 h-4" />
              <span>{starting ? 'Mengambil GPS...' : 'Mulai Bagikan Lokasi'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Interactive Neighborhood Coordinate Map + Pin List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#2E765D]" />
              <h3 className="text-sm font-semibold text-[#173C35]">Peta Koordinat Lingkungan</h3>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
                <button
                  type="button"
                  onClick={() => setMapViewMode('osm')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                    mapViewMode === 'osm' ? 'bg-white text-[#173C35] shadow-xs' : 'text-[#64748B]'
                  }`}
                >
                  <MapIcon className="w-3 h-3" />
                  <span>Peta Jalan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMapViewMode('radar')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                    mapViewMode === 'radar' ? 'bg-white text-[#173C35] shadow-xs' : 'text-[#64748B]'
                  }`}
                >
                  <Radar className="w-3 h-3" />
                  <span>Radar</span>
                </button>
              </div>
              <span className="text-xs text-[#64748B] tabular-nums">
                {projectedPoints.length} titik aktif
              </span>
              {mapViewMode === 'osm' && plottedPoints.length > 0 && (
                <button
                  type="button"
                  onClick={recenterMapToPoints}
                  className="px-2.5 py-1 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F5F7F4] text-[11px] font-semibold text-[#173C35] whitespace-nowrap"
                >
                  Pusatkan
                </button>
              )}
            </div>
          </div>

          {mapViewMode === 'osm' ? (
            <div className="relative w-full h-[340px] rounded-xl border border-[#E2E8F0] bg-[#F5F7F4] overflow-hidden">
              <div ref={mapContainerRef} className="w-full h-full z-0" />
              {projectedPoints.length === 0 && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4">
                  <div className="rounded-xl bg-white/95 border border-[#E2E8F0] px-4 py-3 text-center shadow-sm max-w-xs">
                    <p className="text-xs font-semibold text-[#173C35]">Belum ada titik lokasi dibagikan</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Nyalakan berbagi lokasi atau kirim SOS untuk memunculkan pin di peta.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="relative w-full h-[340px] rounded-xl border border-[#E2E8F0] bg-[#F5F7F4] overflow-hidden">
              {/* Subtle topographic radar grid (offline-safe fallback) */}
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                <defs>
                  <pattern id="siaga-grid" width="10" height="10" patternUnits="userSpaceOnUse">
                    <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#CBD5E1" strokeWidth="0.25" />
                  </pattern>
                </defs>
                <rect width="100" height="100" fill="url(#siaga-grid)" />
                <circle cx="50" cy="50" r="18" fill="none" stroke="#94A3B8" strokeWidth="0.3" strokeDasharray="1.5 1.5" />
                <circle cx="50" cy="50" r="36" fill="none" stroke="#94A3B8" strokeWidth="0.25" strokeDasharray="1.5 1.5" />
              </svg>

              {projectedPoints.length === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                  <ShieldCheck className="w-8 h-8 text-[#94A3B8]" />
                  <p className="mt-2 text-sm font-semibold text-[#173C35]">Belum ada lokasi dibagikan</p>
                  <p className="mt-1 text-xs text-[#64748B] max-w-xs">
                    Titik posisi anggota ronda dan lokasi insiden SOS akan muncul otomatis di peta ini saat aktif.
                  </p>
                </div>
              ) : (
                projectedPoints.map((pt) => {
                  const isSelected = selectedPoint?.key === pt.key;
                  const isSos = pt.kind === 'sos';
                  return (
                    <button
                      key={pt.key}
                      type="button"
                      onClick={() => setSelectedPinKey(pt.key)}
                      style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group focus:outline-none ${
                        isSelected ? 'z-20' : 'z-10'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-full flex items-center justify-center shadow-md border-2 border-white transition-transform ${
                          isSos
                            ? 'bg-[#DC2626] text-white'
                            : pt.isMe
                              ? 'bg-[#2E765D] text-white'
                              : 'bg-[#173C35] text-white'
                        } ${isSelected ? 'scale-115 ring-4 ring-[#173C35]/20' : 'group-hover:scale-105'}`}
                      >
                        {isSos ? <Siren className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
                      </span>
                      <span className="mt-1 px-2 py-0.5 rounded bg-white/95 border border-[#E2E8F0] text-[10px] font-semibold text-[#173C35] whitespace-nowrap shadow-xs max-w-[130px] truncate">
                        {pt.label}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {selectedPoint && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-bold text-[#173C35]">{selectedPoint.label}</p>
                <p className="text-[#475569] mt-0.5 tabular-nums">
                  {selectedPoint.sublabel} · {selectedPoint.lat.toFixed(5)}, {selectedPoint.lng.toFixed(5)}
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Diperbarui {formatRelativeTimeId(selectedPoint.recordedAt)}
                </p>
              </div>
              {buildSafeOsmUrl(selectedPoint.lat, selectedPoint.lng) && (
                <a
                  href={buildSafeOsmUrl(selectedPoint.lat, selectedPoint.lng)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 rounded-lg bg-[#173C35] text-white font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <span>Buka di OpenStreetMap</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Location Directory List */}
        <div className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9]">
            <h3 className="text-sm font-semibold text-[#173C35]">Daftar Lokasi Aktif</h3>
            <button
              type="button"
              onClick={() => void loadLocations()}
              className="text-xs font-medium text-[#2E765D] hover:underline"
            >
              Segarkan
            </button>
          </div>

          <div className="mt-3 flex-1 overflow-y-auto max-h-[390px] divide-y divide-[#F1F5F9]">
            {loading ? (
              <ListRowsSkeleton rows={4} label="Memuat lokasi anggota..." />
            ) : projectedPoints.length === 0 ? (
              <EmptyState
                title="Tidak ada pin aktif"
                description="Anggota yang menyalakan berbagi lokasi atau mengirim SOS berkoordinat akan tampil di sini."
              />
            ) : (
              projectedPoints.map((pt) => {
                const fresh = FRESHNESS_LABELS[pt.freshness] ?? FRESHNESS_LABELS.last_known;
                const osmUrl = buildSafeOsmUrl(pt.lat, pt.lng);
                return (
                  <div
                    key={pt.key}
                    onClick={() => setSelectedPinKey(pt.key)}
                    className={`py-3 px-2 rounded-lg cursor-pointer transition-colors ${
                      selectedPoint?.key === pt.key ? 'bg-[#F5F7F4]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-bold truncate ${
                            pt.kind === 'sos' ? 'text-[#DC2626]' : 'text-[#173C35]'
                          }`}
                        >
                          {pt.label}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                          {pt.lat.toFixed(5)}, {pt.lng.toFixed(5)} · {pt.sublabel}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`text-[11px] font-semibold ${fresh.color}`}>{fresh.label}</p>
                        <p className="text-[10px] text-[#94A3B8]">
                          {formatRelativeTimeId(pt.recordedAt)}
                        </p>
                      </div>
                    </div>
                    {osmUrl && (
                      <div className="mt-1.5">
                        <a
                          href={osmUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2E765D] hover:underline"
                        >
                          <span>Navigasi Peta</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmStopOpen}
        title="Hentikan Berbagi Lokasi?"
        description="Koordinat Anda akan segera berhenti diperbarui dan tidak lagi terlihat oleh anggota grup."
        confirmLabel="Ya, Hentikan"
        danger
        loading={stopping}
        onConfirm={() => void handleConfirmStopSharing()}
        onCancel={() => setConfirmStopOpen(false)}
      />
    </div>
  );
};
