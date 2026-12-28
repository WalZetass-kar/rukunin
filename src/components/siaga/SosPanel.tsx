import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Filter,
  Flame,
  HeartPulse,
  History,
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
  getClientSosWindowStatus,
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
  onOpenChat?: () => void;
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
  onOpenChat,
}) => {
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;
  const [sosWindow, setSosWindow] = useState(() => getClientSosWindowStatus());

  useEffect(() => {
    const id = window.setInterval(() => {
      setSosWindow(getClientSosWindowStatus());
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const [alerts, setAlerts] = useState<SiagaSosAlert[]>([]);
  const [queuedSos, setQueuedSos] = useState<OfflineQueuedSos[]>(() => loadOfflineSosOutbox(tenantId));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters via compact popup modal
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);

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
    const latestWindow = getClientSosWindowStatus();
    setSosWindow(latestWindow);
    if (!latestWindow.isOpen) {
      setError(
        `Pengiriman SOS hanya aktif pukul 08:00 – 17:00 WIB (saat ini ${latestWindow.currentTimeWib} WIB). Gunakan fitur Chat atau Status Keselamatan di luar jam tersebut.`,
      );
      return;
    }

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
    if (sendingSos || !activeGroup || !sosWindow.isOpen) return;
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
  }, [activeGroup, cancelHold, sendingSos, sosWindow.isOpen, triggerSosNow]);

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
        <div className="rounded-xl border border-[#D97706]/35 bg-[#FFFBEB] px-3 py-2 flex items-center gap-2 text-[11px] text-[#92400E]">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <p className="truncate font-medium">
            {queuedSos.length > 0
              ? `${queuedSos.length} sinyal SOS dalam antrean offline (otomatis terkirim saat online).`
              : 'Mode offline · SOS yang dikirim akan otomatis tersinkron saat jaringan kembali.'}
          </p>
        </div>
      )}

      {/* Focused Single-Screen SOS Trigger Console (Zero Scroll) */}
      {(() => {
        const openAlertsCount = alerts.filter((a) =>
          ['triggered', 'acknowledged', 'responding'].includes(a.status),
        ).length;
        return (
          <div
            className={`rukunin-card-emergency rukunin-motif-alert rounded-2xl border h-[calc(100dvh-10.5rem)] lg:h-[calc(100dvh-8.5rem)] min-h-[440px] max-h-[740px] p-4 sm:p-6 flex flex-col justify-between overflow-hidden ${
              openAlertsCount > 0 ? 'rukunin-emergency-active' : ''
            }`}
          >
            {/* Compact Top Row: Operational Status + Details & History Icon Buttons */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 inline-flex items-center gap-2 rounded-xl border border-[#F2CECE] bg-white/85 px-3 py-2 text-xs font-semibold text-[#991B1B]">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    sosWindow.isOpen ? 'bg-[#DC2626]' : 'bg-[#64748B]'
                  }`}
                />
                <span className="truncate">
                  {sosWindow.isOpen
                    ? 'SOS Siap (Aktif 24 Jam)'
                    : `Tutup (${sosWindow.currentTimeWib} WIB)`}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setDetailsModalOpen(true)}
                  title="Catatan & Detail Opsional"
                  aria-label="Tambah catatan atau pilih grup"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#F2CECE] bg-white/90 text-[#173C35] hover:bg-white transition-colors"
                >
                  <FileText className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(true)}
                  title="Riwayat & Insiden SOS"
                  aria-label="Lihat Riwayat & Insiden SOS"
                  className="relative min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#F2CECE] bg-white/90 text-[#173C35] hover:bg-white text-xs font-semibold transition-colors"
                >
                  <History className="w-4 h-4 text-[#DC2626]" />
                  <span className="hidden sm:inline">Riwayat</span>
                  {openAlertsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-bold tabular-nums leading-none">
                      {openAlertsCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Dead-Center Instant SOS Stage */}
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 py-1">
              {/* Compact 1-Tap Category Chips (already defaults to Keamanan) */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-md">
                {EMERGENCY_TYPES.map((typeKey) => {
                  const meta = EMERGENCY_TYPE_META[typeKey];
                  const Icon = getEmergencyIcon(typeKey);
                  const selected = emergencyType === typeKey;
                  return (
                    <button
                      key={typeKey}
                      type="button"
                      onClick={() => setEmergencyType(typeKey)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        selected
                          ? 'border-[#DC2626] bg-[#DC2626] text-white'
                          : 'border-[#F2CECE] bg-white/85 text-[#52605A] hover:bg-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Big Circular Hold-to-Trigger SOS Button */}
              <div className="relative w-56 h-56 flex items-center justify-center">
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
                    stroke="#F4D0D0"
                    strokeWidth="8"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r="82"
                    fill="none"
                    stroke="#D66D6D"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 82}
                    strokeDashoffset={2 * Math.PI * 82 * (1 - holdProgress / 100)}
                    className="transition-all duration-75"
                  />
                </svg>
                <button
                  type="button"
                  disabled={sendingSos || !activeGroup || !sosWindow.isOpen}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // Ignore unsupported pointer capture
                    }
                    startHold();
                  }}
                  onPointerUp={(e) => {
                    e.preventDefault();
                    cancelHold();
                  }}
                  onPointerCancel={cancelHold}
                  onLostPointerCapture={cancelHold}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label="Tahan selama 2 detik untuk mengirim SOS Darurat"
                  className="select-none touch-none relative z-10 w-44 h-44 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:scale-95 transition-transform text-white shadow-xl flex flex-col items-center justify-center gap-1.5 border-4 border-white cursor-pointer disabled:bg-slate-400 disabled:cursor-not-allowed disabled:opacity-75"
                >
                  <Siren className="w-9 h-9" />
                  <span className="text-xl font-extrabold tracking-wider leading-none">SOS</span>
                  <span className="text-[11px] font-medium opacity-95 tabular-nums">
                    {!sosWindow.isOpen
                      ? 'Tutup (08:00-17:00)'
                      : sendingSos
                        ? 'Mengirim...'
                        : holdProgress > 0
                          ? `Tahan ${holdProgress}%`
                          : 'Tahan 2 Detik'}
                  </span>
                </button>
              </div>

              {/* 1-Tap GPS Pill or Chat Fallback */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {sosWindow.isOpen ? (
                  <button
                    type="button"
                    onClick={captureCurrentLocation}
                    disabled={locLoading}
                    className={`min-h-[38px] px-3.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      coords && includeLocation
                        ? 'border-[#C5E2D4] bg-[#E9F5EF] text-[#2C6B55]'
                        : 'border-[#F2CECE] bg-white/90 text-[#173C35] hover:bg-white'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>
                      {locLoading
                        ? 'Mengambil GPS...'
                        : coords && includeLocation
                          ? 'Lokasi GPS Terpasang'
                          : 'Lampirkan Lokasi GPS'}
                    </span>
                  </button>
                ) : (
                  onOpenChat && (
                    <button
                      type="button"
                      onClick={onOpenChat}
                      className="rukunin-btn-primary min-h-[40px] px-4 text-xs"
                    >
                      Buka Chat Siaga (Aktif 24 Jam)
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Bottom Compact Status / Feedback */}
            <div className="min-h-[24px] flex items-center justify-center">
              {error ? (
                <p className="text-xs font-medium text-[#DC2626] truncate">{error}</p>
              ) : notice ? (
                <p className="text-xs font-medium text-[#2E765D] truncate">{notice}</p>
              ) : (
                <p className="text-[11px] text-[#7F1D1D]/80 truncate">
                  {activeGroup?.name || 'Grup Siaga'} · {EMERGENCY_TYPE_META[emergencyType].label}
                  {title.trim() ? ` · "${title.trim()}"` : ''}
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* Modal: Detail & Catatan Opsional SOS */}
      <Modal
        open={detailsModalOpen}
        onClose={() => setDetailsModalOpen(false)}
        title="Detail & Catatan SOS (Opsional)"
        subtitle="Isi jika sempat — Anda tetap bisa langsung tekan & tahan tombol SOS tanpa mengisi formulir ini."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1">Grup Siaga</label>
            <select
              value={activeGroup?.id ?? ''}
              onChange={(e) => onSelectGroup(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] px-3 text-sm text-[#1F2937] bg-white"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1">Judul Singkat (Opsional)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder={`Contoh: ${EMERGENCY_TYPE_META[emergencyType].label} di Blok B`}
              className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1">Keterangan Tambahan (Opsional)</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={400}
              placeholder="Tuliskan nomor rumah, patokan, atau bantuan yang dibutuhkan..."
              className="w-full rounded-xl border border-[#E2E8F0] p-3 text-sm"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={captureCurrentLocation}
              disabled={locLoading}
              className="rukunin-btn-outline flex-1 min-h-[40px] px-3 text-xs"
            >
              <MapPin className="w-3.5 h-3.5 text-[#2E765D]" />
              <span>
                {locLoading
                  ? 'Mengambil GPS...'
                  : coords
                    ? `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
                    : 'Ambil Koordinat GPS'}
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

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setDetailsModalOpen(false)}
              className="rukunin-btn-primary w-full sm:w-auto min-h-[42px] px-5 text-sm"
            >
              Simpan & Kembali ke SOS
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Daftar Insiden & Riwayat SOS */}
      <Modal
        open={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        title="Daftar Insiden & Riwayat SOS"
        subtitle="Pantau respons pengurus, estimasi kedatangan (ETA), dan penutupan kasus."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setFilterModalOpen(true)}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F5F7F4] text-xs font-semibold text-[#173C35] inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>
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
      </Modal>

      {/* Filter Popup Modal */}
      <Modal
        open={filterModalOpen}
        title="Filter Riwayat Insiden SOS"
        onClose={() => setFilterModalOpen(false)}
        zIndexClass="z-[1150]"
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
        zIndexClass="z-[1150]"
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
        zIndexClass="z-[1150]"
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
