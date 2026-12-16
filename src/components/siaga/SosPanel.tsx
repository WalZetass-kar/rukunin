import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  Flame,
  HeartPulse,
  MapPin,
  Navigation,
  ShieldAlert,
  Siren,
  TriangleAlert,
  WifiOff,
} from 'lucide-react';
import { apiJson } from '../../lib/firebase.ts';
import { formatDateTimeId } from '../../lib/format.ts';
import { ListRowsSkeleton } from '../Skeletons.tsx';
import {
  enqueueOfflineSos,
  loadOfflineOutbox,
  loadOfflineSosOutbox,
  type OfflineQueuedSos,
} from '../../hooks/useSiagaRealtime.ts';
import { ConfirmDialog, EmptyState, Modal } from '../UIPrimitives.tsx';
import {
  buildSafeOsmUrl,
  EMERGENCY_TYPE_META,
  formatRelativeTimeId,
  SOS_STATUS_LABELS,
  type EmergencyTypeValue,
  type SiagaGroup,
  type SiagaSosAlert,
  type SiagaWsEnvelope,
} from './types.ts';

interface SosPanelProps {
  tenantId: string;
  groups: SiagaGroup[];
  selectedGroupId: string;
  onSelectGroup: (groupId: string) => void;
  currentUserId: string;
  userRole: string;
  subscribe: (handler: (envelope: SiagaWsEnvelope) => void) => () => void;
  onSosMutated: () => void;
  onSosQueued?: (totalQueued: number) => void;
}

const EMERGENCY_TYPES: EmergencyTypeValue[] = [
  'fire',
  'crime_security',
  'medical',
  'accident',
  'disaster',
  'other',
];

function getEmergencyIcon(type: EmergencyTypeValue) {
  switch (type) {
    case 'fire':
      return Flame;
    case 'medical':
      return HeartPulse;
    case 'crime_security':
      return ShieldAlert;
    case 'disaster':
      return AlertOctagon;
    default:
      return TriangleAlert;
  }
}

export const SosPanel: React.FC<SosPanelProps> = ({
  tenantId,
  groups,
  selectedGroupId,
  onSelectGroup,
  currentUserId,
  userRole,
  subscribe,
  onSosMutated,
  onSosQueued,
}) => {
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;

  const [alerts, setAlerts] = useState<SiagaSosAlert[]>([]);
  const [queuedSos, setQueuedSos] = useState<OfflineQueuedSos[]>(() => loadOfflineSosOutbox(tenantId));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters via compact popup modal
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  // Trigger form state
  const [emergencyType, setEmergencyType] = useState<EmergencyTypeValue>('crime_security');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [includeLocation, setIncludeLocation] = useState(true);
  const [coords, setCoords] = useState<{ lat: number; lng: number; acc: number | null } | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // Hold-to-trigger SOS anti-accidental mechanism (2 seconds)
  const [holdProgress, setHoldProgress] = useState(0);
  const [sendingSos, setSendingSos] = useState(false);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  // Response / Resolve modals & ConfirmDialogs
  const [respondingTarget, setRespondingTarget] = useState<SiagaSosAlert | null>(null);
  const [etaMinutes, setEtaMinutes] = useState('5');
  const [responseNote, setResponseNote] = useState('');

  const [resolveTarget, setResolveTarget] = useState<SiagaSosAlert | null>(null);
  const [resolutionStatus, setResolutionStatus] = useState<'resolved' | 'false_alarm' | 'cancelled'>('resolved');
  const [resolutionNote, setResolutionNote] = useState('');

  const [escalateTarget, setEscalateTarget] = useState<SiagaSosAlert | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (typeFilter !== 'all') qs.set('emergencyType', typeFilter);
      const data = await apiJson<{ alerts: SiagaSosAlert[] }>(
        `/api/v1/siaga/sos${qs.toString() ? `?${qs.toString()}` : ''}`,
      );
      setAlerts(data.alerts ?? []);
      setQueuedSos(loadOfflineSosOutbox(tenantId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data SOS.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, tenantId, typeFilter]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  useEffect(() => {
    return subscribe((env) => {
      if (
        env.event === 'sos.triggered' ||
        env.event === 'sos.created' ||
        env.event === 'sos.acknowledged' ||
        env.event === 'sos.escalated' ||
        env.event === 'sos.resolved'
      ) {
        void loadAlerts();
      }
    });
  }, [loadAlerts, subscribe]);

  const captureCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setError('Perangkat/browser tidak mendukung GPS lokasi.');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          acc: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
        });
        setLocLoading(false);
      },
      () => {
        setLocLoading(false);
        setNotice('Izin GPS belum aktif — SOS tetap dapat dikirim tanpa koordinat.');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  }, []);

  const triggerSosNow = useCallback(async () => {
    if (!activeGroup || sendingSos) return;

    const clientSosId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const sosPayload: OfflineQueuedSos = {
      clientSosId,
      groupId: activeGroup.id,
      emergencyType,
      title: title.trim() || `SOS ${EMERGENCY_TYPE_META[emergencyType].label}`,
      description: description.trim() || null,
      latitude: includeLocation && coords ? coords.lat : null,
      longitude: includeLocation && coords ? coords.lng : null,
      accuracyMeters: includeLocation && coords ? coords.acc : null,
      locationFreshness: includeLocation && coords ? 'realtime' : 'unavailable',
      triggeredAt: new Date().toISOString(),
      tenantId,
    };

    if (!navigator.onLine) {
      const nextSos = enqueueOfflineSos(sosPayload);
      setQueuedSos(nextSos);
      onSosQueued?.(nextSos.length + loadOfflineOutbox(tenantId).length);
      setTitle('');
      setDescription('');
      setNotice('Koneksi offline: Sinyal SOS disimpan di antrean lokal dan akan dikirim otomatis saat online kembali.');
      return;
    }

    setSendingSos(true);
    setError(null);
    setNotice(null);

    try {
      await apiJson('/api/v1/siaga/sos', {
        method: 'POST',
        body: JSON.stringify({
          groupId: sosPayload.groupId,
          clientSosId: sosPayload.clientSosId,
          emergencyType: sosPayload.emergencyType,
          title: sosPayload.title,
          description: sosPayload.description,
          latitude: sosPayload.latitude,
          longitude: sosPayload.longitude,
          accuracyMeters: sosPayload.accuracyMeters,
          locationFreshness: sosPayload.locationFreshness,
          originMode: 'online',
          triggeredAt: sosPayload.triggeredAt,
        }),
      });
      setTitle('');
      setDescription('');
      setNotice('Sinyal SOS darurat telah dikirim ke seluruh anggota grup dan pengurus.');
      await loadAlerts();
      onSosMutated();
    } catch (err) {
      if (!navigator.onLine) {
        const nextSos = enqueueOfflineSos(sosPayload);
        setQueuedSos(nextSos);
        onSosQueued?.(nextSos.length + loadOfflineOutbox(tenantId).length);
        setNotice('Koneksi terputus saat mengirim: SOS masuk antrean lokal dan akan tersinkron saat online.');
      } else {
        setError(err instanceof Error ? err.message : 'Gagal mengirim sinyal SOS.');
      }
    } finally {
      setSendingSos(false);
    }
  }, [
    activeGroup,
    coords,
    description,
    emergencyType,
    includeLocation,
    loadAlerts,
    onSosMutated,
    onSosQueued,
    sendingSos,
    tenantId,
    title,
  ]);

  const cancelHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  }, []);

  const startHold = useCallback(() => {
    if (sendingSos || !activeGroup) return;
    cancelHold();
    holdStartRef.current = Date.now();
    const HOLD_DURATION_MS = 2000;

    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / HOLD_DURATION_MS) * 100));
      setHoldProgress(pct);
      if (elapsed >= HOLD_DURATION_MS) {
        cancelHold();
        void triggerSosNow();
      }
    }, 40);
  }, [activeGroup, cancelHold, sendingSos, triggerSosNow]);

  useEffect(() => {
    return () => cancelHold();
  }, [cancelHold]);

  const handleQuickAck = async (alertId: string) => {
    setSubmittingAction(true);
    setError(null);
    try {
      await apiJson(`/api/v1/siaga/sos/${alertId}/ack`, {
        method: 'POST',
        body: JSON.stringify({ responseType: 'ack', note: 'Sinyal SOS diterima.' }),
      });
      await loadAlerts();
      onSosMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengonfirmasi penerimaan SOS.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSubmitResponding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!respondingTarget) return;
    setSubmittingAction(true);
    setError(null);
    try {
      await apiJson(`/api/v1/siaga/sos/${respondingTarget.id}/ack`, {
        method: 'POST',
        body: JSON.stringify({
          responseType: 'en_route',
          etaMinutes: Number(etaMinutes) || 5,
          note: responseNote.trim() || 'Sedang menuju lokasi kejadian.',
        }),
      });
      setRespondingTarget(null);
      setResponseNote('');
      await loadAlerts();
      onSosMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim status menuju lokasi.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleConfirmEscalate = async () => {
    if (!escalateTarget) return;
    setSubmittingAction(true);
    setError(null);
    try {
      await apiJson(`/api/v1/siaga/sos/${escalateTarget.id}/escalate`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setEscalateTarget(null);
      await loadAlerts();
      onSosMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengeskalasi insiden SOS.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSubmitResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    setSubmittingAction(true);
    setError(null);
    try {
      await apiJson(`/api/v1/siaga/sos/${resolveTarget.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          resolutionStatus,
          resolutionNote: resolutionNote.trim() || null,
        }),
      });
      setResolveTarget(null);
      setResolutionNote('');
      await loadAlerts();
      onSosMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menutup insiden SOS.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const activeFilterCount = (statusFilter !== 'all' ? 1 : 0) + (typeFilter !== 'all' ? 1 : 0);
  const canManageSos = userRole === 'rt_chair' || userRole === 'staff';

  return (
    <div className="space-y-6">
      {(!navigator.onLine || queuedSos.length > 0) && (
        <div className="rounded-xl border border-[#D97706]/35 bg-[#FFFBEB] p-4 flex items-start gap-3 text-xs text-[#92400E]">
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            {!navigator.onLine && (
              <p>
                Koneksi internet terputus. Sinyal SOS yang Anda kirim dari web akan disimpan di antrean lokal dan dikirim otomatis saat jaringan kembali pulih.
              </p>
            )}
            {queuedSos.length > 0 && (
              <p className="font-semibold">
                {queuedSos.length} sinyal SOS menunggu sinkronisasi ke server ({queuedSos.map((s) => s.title).join(', ')}).
              </p>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-[#2E765D]/30 bg-[#ECFDF5] px-4 py-3 text-xs text-[#173C35]">
          {notice}
        </div>
      )}

      {/* SOS Composer & Anti-Accidental Hold Trigger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
            <div>
              <h2 className="text-sm font-bold text-[#173C35]">Kirim Sinyal Darurat (SOS)</h2>
              <p className="text-xs text-[#64748B]">
                Pilih kategori kejadian, lampirkan lokasi bila memungkinkan, lalu tahan tombol SOS selama 2 detik.
              </p>
            </div>
            <select
              value={activeGroup?.id ?? ''}
              onChange={(e) => onSelectGroup(e.target.value)}
              className="min-h-[38px] rounded-lg border border-[#E2E8F0] px-2.5 text-xs text-[#1F2937] bg-white"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {/* Emergency Type Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {EMERGENCY_TYPES.map((typeKey) => {
              const meta = EMERGENCY_TYPE_META[typeKey];
              const Icon = getEmergencyIcon(typeKey);
              const selected = emergencyType === typeKey;
              return (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => setEmergencyType(typeKey)}
                  className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors ${
                    selected
                      ? 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#1F2937]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 shrink-0 ${selected ? 'text-[#DC2626]' : 'text-[#64748B]'}`} />
                    <span className="text-xs font-semibold truncate">{meta.shortLabel}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748B] line-clamp-1">{meta.hint}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Judul Singkat (Opsional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder={`Contoh: ${EMERGENCY_TYPE_META[emergencyType].label} di Blok B`}
                className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm focus:outline-none focus:border-[#2E765D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Lokasi Kejadian (GPS)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={captureCurrentLocation}
                  disabled={locLoading}
                  className="flex-1 min-h-[40px] px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-medium text-[#173C35] inline-flex items-center justify-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#2E765D]" />
                  <span>
                    {locLoading
                      ? 'Mengambil GPS...'
                      : coords
                        ? `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
                        : 'Ambil Koordinat Saya'}
                  </span>
                </button>
                {coords && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#475569] whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={includeLocation}
                      onChange={(e) => setIncludeLocation(e.target.checked)}
                      className="accent-[#2E765D]"
                    />
                    <span>Sertakan</span>
                  </label>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Keterangan Tambahan (Opsional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={400}
              placeholder="Tuliskan nomor rumah, patokan, atau bantuan yang dibutuhkan..."
              className="w-full rounded-lg border border-[#E2E8F0] p-2.5 text-sm focus:outline-none focus:border-[#2E765D]"
            />
          </div>
        </div>

        {/* Dedicated Hold-to-Trigger SOS Zone */}
        <div className="lg:col-span-5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2]/60 p-6 flex flex-col items-center justify-center text-center">
          <p className="text-xs font-semibold text-[#991B1B] uppercase tracking-wider">
            Pencegahan Salah Tekan Aktif
          </p>
          <p className="mt-1 text-xs text-[#7F1D1D] max-w-xs">
            Tekan dan tahan tombol merah selama 2 detik penuh untuk menyiarkan peringatan SOS ke seluruh grup.
          </p>

          <div className="my-5 relative w-56 h-56 flex items-center justify-center">
            {/* Circular SVG Hold Progress Ring */}
            <svg
              className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
              viewBox="0 0 180 180"
              aria-hidden="true"
            >
              <circle
                cx="90"
                cy="90"
                r="82"
                fill="none"
                stroke="#FECACA"
                strokeWidth="8"
              />
              <circle
                cx="90"
                cy="90"
                r="82"
                fill="none"
                stroke="#DC2626"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 82}
                strokeDashoffset={2 * Math.PI * 82 * (1 - holdProgress / 100)}
                className="transition-all duration-75"
              />
            </svg>
            <button
              type="button"
              disabled={sendingSos || !activeGroup}
              onMouseDown={startHold}
              onMouseUp={cancelHold}
              onMouseLeave={cancelHold}
              onTouchStart={(e) => {
                e.preventDefault();
                startHold();
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                cancelHold();
              }}
              onTouchCancel={cancelHold}
              aria-label="Tahan selama 2 detik untuk mengirim SOS Darurat"
              className="select-none relative z-10 w-44 h-44 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:scale-95 transition-transform text-white shadow-xl flex flex-col items-center justify-center gap-1.5 border-4 border-white cursor-pointer disabled:opacity-60"
            >
              <Siren className="w-9 h-9" />
              <span className="text-xl font-extrabold tracking-wider leading-none">SOS</span>
              <span className="text-[11px] font-medium opacity-90 tabular-nums">
                {sendingSos
                  ? 'Mengirim...'
                  : holdProgress > 0
                    ? `Tahan ${holdProgress}%`
                    : 'Tahan 2 Detik'}
              </span>
            </button>
          </div>
          <p className="mt-1 text-[11px] text-[#7F1D1D]">
            Kategori terpilih: <span className="font-semibold">{EMERGENCY_TYPE_META[emergencyType].label}</span>
          </p>
        </div>
      </div>

      {/* Incident List Header + Popup Filter Trigger */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#173C35]">Daftar Insiden & Riwayat SOS</h2>
            <p className="text-xs text-[#64748B]">
              Pantau respons pengurus, estimasi kedatangan (ETA), dan penutupan kasus.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterModalOpen(true)}
              className="min-h-[40px] px-3.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F5F7F4] text-xs font-medium text-[#173C35] inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>
          </div>
        </div>

        {loading ? (
          <ListRowsSkeleton rows={3} label="Memuat insiden SOS..." />
        ) : alerts.length === 0 ? (
          <EmptyState
            title="Tidak ada insiden SOS"
            description="Belum ada sinyal darurat yang tercatat sesuai filter saat ini."
          />
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => {
              const isOpen = ['triggered', 'acknowledged', 'responding'].includes(alert.status);
              const meta = EMERGENCY_TYPE_META[alert.emergencyType] ?? EMERGENCY_TYPE_META.other;
              const statusMeta = SOS_STATUS_LABELS[alert.status] ?? {
                label: alert.status,
                color: 'text-[#475569]',
              };
              const latNum = alert.latitude ? Number(alert.latitude) : NaN;
              const lngNum = alert.longitude ? Number(alert.longitude) : NaN;
              const osmUrl = buildSafeOsmUrl(latNum, lngNum);
              const canClose = canManageSos || alert.senderUserId === currentUserId;

              return (
                <div
                  key={alert.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    isOpen ? 'border-[#FECACA] bg-[#FEF2F2]/40' : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-bold text-[#DC2626]">{meta.label}</span>
                        <span className="text-[#CBD5E1]">·</span>
                        <span className={`font-semibold ${statusMeta.color}`}>{statusMeta.label}</span>
                        {alert.escalationLevel > 1 && (
                          <>
                            <span className="text-[#CBD5E1]">·</span>
                            <span className="font-semibold text-[#B45309]">
                              Eskalasi Level {alert.escalationLevel}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-[#173C35]">
                        {alert.title || `SOS ${meta.label}`}
                      </h3>
                      <p className="text-xs text-[#475569] mt-0.5">
                        Pelapor: <span className="font-medium text-[#1F2937]">{alert.senderName}</span> ·{' '}
                        {formatDateTimeId(alert.triggeredAt)} ({formatRelativeTimeId(alert.triggeredAt)})
                      </p>
                      {alert.description && (
                        <p className="mt-1.5 text-xs text-[#334155] leading-relaxed">{alert.description}</p>
                      )}
                    </div>

                    {osmUrl && (
                      <a
                        href={osmUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 min-h-[36px] px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F5F7F4] text-xs font-medium text-[#173C35] inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#DC2626]" />
                        <span>Buka Peta</span>
                        <ExternalLink className="w-3 h-3 text-[#64748B]" />
                      </a>
                    )}
                  </div>

                  {/* Responder Timeline */}
                  {alert.responses && alert.responses.length > 0 && (
                    <div className="rounded-lg bg-white/80 border border-[#E2E8F0] p-3 space-y-1.5">
                      <p className="text-[11px] font-semibold text-[#475569]">Riwayat Respon Anggota:</p>
                      {alert.responses.map((r) => (
                        <div key={r.id} className="text-xs text-[#334155] flex items-center justify-between gap-2">
                          <span>
                            <span className="font-semibold text-[#173C35]">{r.responderName}</span>{' '}
                            {r.responseType === 'en_route'
                              ? `menuju lokasi${r.etaMinutes ? ` (ETA ${r.etaMinutes} mnt)` : ''}`
                              : r.responseType === 'resolved'
                                ? 'menutup insiden'
                                : 'mengonfirmasi penerimaan'}
                            {r.note ? ` — ${r.note}` : ''}
                          </span>
                          <span className="text-[11px] text-[#64748B] shrink-0">
                            {formatRelativeTimeId(r.respondedAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {alert.resolutionNote && (
                    <p className="text-xs text-[#2E765D] font-medium">
                      Catatan penyelesaian: {alert.resolutionNote}
                    </p>
                  )}

                  {/* Action Bar for Open Incidents */}
                  {isOpen && (
                    <div className="pt-2 border-t border-[#FECACA]/60 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={() => void handleQuickAck(alert.id)}
                        className="min-h-[38px] px-3 rounded-lg bg-[#173C35] hover:bg-[#1f5148] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Konfirmasi Terima (ACK)</span>
                      </button>

                      <button
                        type="button"
                        disabled={submittingAction}
                        onClick={() => {
                          setRespondingTarget(alert);
                          setEtaMinutes('5');
                          setResponseNote('');
                        }}
                        className="min-h-[38px] px-3 rounded-lg border border-[#2E765D] bg-white hover:bg-[#ECFDF5] text-[#173C35] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5 text-[#2E765D]" />
                        <span>Menuju Lokasi (ETA)</span>
                      </button>

                      {canManageSos && alert.escalationLevel < 3 && (
                        <button
                          type="button"
                          disabled={submittingAction}
                          onClick={() => setEscalateTarget(alert)}
                          className="min-h-[38px] px-3 rounded-lg border border-[#D97706]/40 bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Eskalasi</span>
                        </button>
                      )}

                      {canClose && (
                        <button
                          type="button"
                          disabled={submittingAction}
                          onClick={() => {
                            setResolveTarget(alert);
                            setResolutionStatus('resolved');
                            setResolutionNote('');
                          }}
                          className="min-h-[38px] px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F5F7F4] text-[#475569] text-xs font-medium whitespace-nowrap"
                        >
                          Selesaikan / Tutup
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Filter Popup Modal */}
      <Modal
        open={filterModalOpen}
        title="Filter Riwayat Insiden SOS"
        onClose={() => setFilterModalOpen(false)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1.5">Status Insiden</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
            >
              <option value="all">Semua Status</option>
              <option value="triggered">Aktif — Menunggu Respon</option>
              <option value="acknowledged">Diterima Pengurus</option>
              <option value="responding">Tim Menuju Lokasi</option>
              <option value="resolved">Selesai Ditangani</option>
              <option value="false_alarm">Alarm Palsu</option>
              <option value="cancelled">Dibatalkan</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1.5">Kategori Darurat</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
            >
              <option value="all">Semua Kategori</option>
              {EMERGENCY_TYPES.map((k) => (
                <option key={k} value={k}>
                  {EMERGENCY_TYPE_META[k].label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setTypeFilter('all');
              }}
              className="text-xs font-medium text-[#64748B] hover:text-[#173C35]"
            >
              Reset Filter
            </button>
            <button
              type="button"
              onClick={() => setFilterModalOpen(false)}
              className="min-h-[40px] px-4 rounded-lg bg-[#173C35] text-white text-xs font-semibold"
            >
              Terapkan
            </button>
          </div>
        </div>
      </Modal>

      {/* En Route / ETA Modal */}
      <Modal
        open={Boolean(respondingTarget)}
        title="Konfirmasi Menuju Lokasi SOS"
        onClose={() => setRespondingTarget(null)}
      >
        <form onSubmit={handleSubmitResponding} className="space-y-4">
          <p className="text-xs text-[#475569]">
            Pelapor dan anggota grup akan melihat bahwa Anda sedang bergerak menuju lokasi insiden{' '}
            <span className="font-semibold text-[#173C35]">{respondingTarget?.title}</span>.
          </p>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Estimasi Tiba (Menit)</label>
            <input
              type="number"
              min={1}
              max={60}
              value={etaMinutes}
              onChange={(e) => setEtaMinutes(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Catatan Respon</label>
            <input
              type="text"
              value={responseNote}
              onChange={(e) => setResponseNote(e.target.value)}
              placeholder="Contoh: Bawa APAR dari pos ronda"
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRespondingTarget(null)}
              className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingAction}
              className="min-h-[40px] px-4 rounded-lg bg-[#173C35] text-white text-xs font-semibold"
            >
              Kirim Status Menuju Lokasi
            </button>
          </div>
        </form>
      </Modal>

      {/* Resolve SOS Modal */}
      <Modal
        open={Boolean(resolveTarget)}
        title="Selesaikan / Tutup Insiden SOS"
        onClose={() => setResolveTarget(null)}
      >
        <form onSubmit={handleSubmitResolve} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Status Akhir Kasus</label>
            <select
              value={resolutionStatus}
              onChange={(e) =>
                setResolutionStatus(e.target.value as 'resolved' | 'false_alarm' | 'cancelled')
              }
              className="w-full min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-sm bg-white"
            >
              <option value="resolved">Selesai Ditangani (Aman)</option>
              <option value="false_alarm">Alarm Palsu / Salah Tekan</option>
              <option value="cancelled">Dibatalkan oleh Pelapor</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Catatan Penyelesaian</label>
            <textarea
              rows={3}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="Tuliskan ringkasan penanganan di lapangan..."
              className="w-full rounded-lg border border-[#E2E8F0] p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setResolveTarget(null)}
              className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingAction}
              className="min-h-[40px] px-4 rounded-lg bg-[#2E765D] text-white text-xs font-semibold"
            >
              Simpan & Tutup Insiden
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Escalation */}
      <ConfirmDialog
        open={Boolean(escalateTarget)}
        title="Eskalasi Insiden SOS?"
        description="Eskalasi akan menaikkan tingkat prioritas insiden dan menyiarkan pemberitahuan ulang ke seluruh pengurus dan anggota grup."
        confirmLabel="Ya, Eskalasi Sekarang"
        danger
        loading={submittingAction}
        onConfirm={() => void handleConfirmEscalate()}
        onCancel={() => setEscalateTarget(null)}
      />
    </div>
  );
};
