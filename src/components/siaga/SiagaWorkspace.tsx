import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Siren,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiJson } from '../../lib/firebase.ts';
import { useSiagaRealtime } from '../../hooks/useSiagaRealtime.ts';
import type { SiagaAudioControl } from '../../hooks/useGlobalSiagaAudio.ts';
import { SiagaWorkspaceSkeleton } from '../Skeletons.tsx';
import { AnimatedNumber, ConfirmDialog, GreenBotanicalBackdrop } from '../UIPrimitives.tsx';
import {
  EMERGENCY_TYPE_META,
  formatRelativeTimeId,
  SAFETY_STATUS_META,
  type SafetyStatusValue,
  type SiagaBootstrapData,
  type SiagaSubTab,
} from './types.ts';
import { WalkieTalkiePanel } from './WalkieTalkiePanel.tsx';
import { SosPanel } from './SosPanel.tsx';
import { ChatMembersPanel } from './ChatMembersPanel.tsx';
import { LocationMapPanel } from './LocationMapPanel.tsx';
import { GovernancePanel } from './GovernancePanel.tsx';
import { RondaPanel } from './RondaPanel.tsx';

interface SiagaWorkspaceProps {
  subTab: SiagaSubTab;
  onSubTabChange: (tab: SiagaSubTab) => void;
  role: string;
  tenantId: string;
  sharedRealtime?: ReturnType<typeof useSiagaRealtime>;
  sharedAudioControl?: SiagaAudioControl;
}

export const SiagaWorkspace: React.FC<SiagaWorkspaceProps> = ({
  subTab,
  onSubTabChange,
  role,
  tenantId,
  sharedRealtime,
  sharedAudioControl,
}) => {
  const [data, setData] = useState<SiagaBootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');

  // Safety status update state
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [pendingUrgentStatus, setPendingUrgentStatus] = useState<SafetyStatusValue | null>(null);

  // Persistent active location share across Siaga sub-tabs
  const [activeLocationShare, setActiveLocationShare] = useState<{
    shareId: string;
    groupId: string;
    userId: string;
    shareMode: string;
    precisionLevel: string;
    expiresAt: string;
  } | null>(null);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported',
  );
  const gpsWatchIdRef = useRef<number | null>(null);
  const gpsLastPushRef = useRef<number>(0);

  const localRealtime = useSiagaRealtime(sharedRealtime ? '' : tenantId);
  const realtime = sharedRealtime ?? localRealtime;

  const loadBootstrap = useCallback(async () => {
    setError(null);
    try {
      const res = await apiJson<SiagaBootstrapData>('/api/v1/siaga/bootstrap');
      setData(res);
      setSelectedGroupId((prev) =>
        prev && res.groups.some((g) => g.id === prev) ? prev : res.groups[0]?.id ?? '',
      );
      if (res.onlineUsers) {
        realtime.setOnlineUsers(res.onlineUsers);
      }
      if (res.activeFloors) {
        realtime.setActiveFloors(res.activeFloors);
      }
      if (res.me.safetyStatus?.statusNote) {
        setStatusNote(res.me.safetyStatus.statusNote);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat modul RuangRT Siaga.');
    } finally {
      setLoading(false);
    }
  }, [realtime.setActiveFloors, realtime.setOnlineUsers]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  // Sync active location share for selected group & keep GPS watch alive across sub-tabs
  useEffect(() => {
    if (!selectedGroupId) return;
    let cancelled = false;
    apiJson<{
      myActiveShare: {
        shareId: string;
        userId: string;
        shareMode: string;
        precisionLevel: string;
        expiresAt: string;
      } | null;
    }>(`/api/v1/siaga/groups/${selectedGroupId}/locations`)
      .then((res) => {
        if (cancelled) return;
        setActiveLocationShare(
          res.myActiveShare ? { ...res.myActiveShare, groupId: selectedGroupId } : null,
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedGroupId]);

  useEffect(() => {
    if (!activeLocationShare || typeof navigator === 'undefined' || !navigator.geolocation) {
      if (gpsWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
      return;
    }

    const expiresMs = new Date(activeLocationShare.expiresAt).getTime();
    if (expiresMs <= Date.now()) {
      setActiveLocationShare(null);
      return;
    }

    const shareId = activeLocationShare.shareId;
    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now >= expiresMs) {
          setActiveLocationShare(null);
          return;
        }
        if (now - gpsLastPushRef.current < 20_000) return;
        gpsLastPushRef.current = now;
        void apiJson('/api/v1/siaga/location/updates', {
          method: 'POST',
          body: JSON.stringify({
            locationShareId: shareId,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: Number.isFinite(pos.coords.accuracy)
              ? Math.round(pos.coords.accuracy)
              : null,
          }),
        }).catch(() => {});
      },
      () => {
        // Silent watch failure; user can refresh manually
      },
      { enableHighAccuracy: true, maximumAge: 15000 },
    );

    return () => {
      if (gpsWatchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
    };
  }, [activeLocationShare]);

  // Keep bootstrap summary synced on real-time SOS & safety status changes
  useEffect(() => {
    return realtime.subscribe((env) => {
      if (
        env.event === 'sos.triggered' ||
        env.event === 'sos.created' ||
        env.event === 'sos.acknowledged' ||
        env.event === 'sos.escalated' ||
        env.event === 'sos.resolved' ||
        env.event === 'member.status_changed' ||
        env.event === 'channel.updated'
      ) {
        if (
          (env.event === 'sos.triggered' || env.event === 'sos.created' || env.event === 'sos.escalated') &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted'
        ) {
          const titleText =
            env.event === 'sos.escalated'
              ? 'Eskalasi SOS Darurat RuangRT'
              : `SOS Darurat: ${String(env.data.title ?? 'Laporan Baru')}`;
          const bodyText =
            env.event === 'sos.escalated'
              ? String(env.data.reason ?? 'SOS belum mendapat respons ACK.')
              : `Pelapor: ${String(env.data.senderName ?? 'Warga')}`;
          try {
            new window.Notification(titleText, {
              body: bodyText,
              icon: '/pwa-192x192.png',
              tag: `siaga-sos-${String(env.data.id ?? env.data.sos_alert_id ?? 'alert')}`,
            });
          } catch {
            // Ignore notification errors in restricted contexts
          }
        }
        void loadBootstrap();
      }
    });
  }, [loadBootstrap, realtime]);

  const applySafetyStatus = async (nextStatus: SafetyStatusValue) => {
    setUpdatingStatus(true);
    setError(null);
    try {
      await apiJson('/api/v1/siaga/status/me', {
        method: 'PUT',
        body: JSON.stringify({
          safetyStatus: nextStatus,
          statusNote: statusNote.trim() || null,
          ttlHours: 12,
        }),
      });
      await loadBootstrap();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status keselamatan.');
    } finally {
      setUpdatingStatus(false);
      setPendingUrgentStatus(null);
    }
  };

  if (loading && !data) {
    return <SiagaWorkspaceSkeleton />;
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-[#DC2626]/30 bg-red-50 p-5 text-sm text-[#DC2626] space-y-3">
        <p className="font-semibold">Modul RuangRT Siaga belum dapat dimuat</p>
        <p className="text-xs">{error}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void loadBootstrap();
          }}
          className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-semibold"
        >
          Muat Ulang
        </button>
      </div>
    );
  }

  if (!data) return null;

  const activeSosCount = data.activeSos.length;
  const needHelpCount = data.memberStatuses.filter(
    (s) => s.safetyStatus === 'need_help' || s.safetyStatus === 'injured',
  ).length;
  const safeCount = data.memberStatuses.filter((s) => s.safetyStatus === 'safe' && !s.isStale).length;
  const myStatusKey: SafetyStatusValue = data.me.safetyStatus?.safetyStatus ?? 'unknown';
  const myStatusMeta = SAFETY_STATUS_META[myStatusKey];

  const isResident = role === 'resident';
  const effectiveSubTab: SiagaSubTab = isResident && subTab === 'governance' ? 'overview' : subTab;

  return (
    <div className="space-y-5">
      {/* Compact Single-Line Active SOS Strip inside Siaga */}
      {activeSosCount > 0 && effectiveSubTab !== 'sos' && (
        <div className="no-print rukunin-card-emergency rukunin-emergency-active rounded-xl border px-3 py-2 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Siren className="w-4 h-4 text-[#DC2626] shrink-0" />
            <p className="text-xs text-[#7F1D1D] truncate">
              <strong className="text-[#991B1B]">{activeSosCount} SOS Aktif</strong>
              {' · '}
              {EMERGENCY_TYPE_META[data.activeSos[0].emergencyType]?.shortLabel || 'Darurat'} —{' '}
              <span className="font-semibold">{data.activeSos[0].senderName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSubTabChange('sos')}
            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
          >
            Respon
          </button>
        </div>
      )}

      {/* SUBTAB 1: RINGKASAN SIAGA */}
      {effectiveSubTab === 'overview' && (
        <div className="space-y-6">
          {/* Header Hero Strip */}
          <div className="rukunin-stagger-item rukunin-stagger-1 relative overflow-hidden rounded-2xl bg-[#173C35] bg-gradient-to-br from-[#173C35] via-[#1c4a41] to-[#235c51] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-[#2E765D]/35">
            <GreenBotanicalBackdrop variant="siaga" />
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 text-xs text-white/80">
                {realtime.connectionState === 'connected' ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-[#A7F3D0]" />
                    <span>Online · {data.me.tenantName}</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-[#FDE68A]" />
                    <span>
                      {realtime.connectionState === 'connecting'
                        ? 'Menyambungkan...'
                        : 'Offline · Antrean lokal'}
                    </span>
                  </>
                )}
              </div>
              <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight">
                RuangRT Siaga
              </h1>
            </div>

            {notifPerm === 'default' && (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && 'Notification' in window) {
                      void window.Notification.requestPermission().then((p) => setNotifPerm(p));
                    }
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Aktifkan Notifikasi SOS</span>
                </button>
              </div>
            )}
          </div>

          {/* Key Operational Metrics (Hide admin-only Node Bridge metric for residents) */}
          <div className={`grid grid-cols-2 ${isResident ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-4`}>
            <div className="rukunin-stagger-item rukunin-stagger-2 rukunin-card-interactive rukunin-card-stat rukunin-motif-siaga rounded-2xl border bg-white p-4">
              <p className="text-xs font-medium text-[#64748B]">Anggota Online</p>
              <p className="mt-1 text-2xl font-bold text-[#173C35] tabular-nums">
                <AnimatedNumber value={realtime.onlineUsers.length} />
              </p>
              <p className="mt-1 text-[11px] text-[#2E765D]">Terhubung di {data.groups.length} grup</p>
            </div>
            <div
              className={`rukunin-stagger-item rukunin-stagger-3 rukunin-card-interactive rukunin-motif-alert rounded-2xl border p-4 ${
                activeSosCount > 0
                  ? 'rukunin-card-emergency rukunin-emergency-active'
                  : 'rukunin-card-stat bg-white'
              }`}
            >
              <p className="text-xs font-medium text-[#64748B]">SOS Aktif</p>
              <p
                className={`mt-1 text-2xl font-bold tabular-nums ${
                  activeSosCount > 0 ? 'text-[#DC2626]' : 'text-[#173C35]'
                }`}
              >
                <AnimatedNumber value={activeSosCount} />
              </p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {activeSosCount > 0 ? 'Membutuhkan tindak lanjut' : 'Lingkungan kondusif'}
              </p>
            </div>
            <div className={`rukunin-stagger-item rukunin-stagger-4 rukunin-card-interactive rukunin-card-stat rukunin-motif-community rounded-2xl border bg-white p-4 ${isResident ? 'col-span-2 lg:col-span-1' : ''}`}>
              <p className="text-xs font-medium text-[#64748B]">Status Keselamatan</p>
              <p className="mt-1 text-2xl font-bold text-[#173C35] tabular-nums">
                <AnimatedNumber value={safeCount} /> Aman
              </p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {needHelpCount > 0 ? `${needHelpCount} butuh bantuan` : 'Tidak ada laporan darurat'}
              </p>
            </div>
            {!isResident && (
              <div className="rukunin-stagger-item rukunin-stagger-5 rukunin-card-interactive rukunin-card-stat rukunin-motif-grid rounded-2xl border bg-white p-4">
                <p className="text-xs font-medium text-[#64748B]">Node Bridge & Antrean</p>
                <p className="mt-1 text-2xl font-bold text-[#173C35] tabular-nums">
                  <AnimatedNumber value={data.activeBridgeCount} /> Bridge
                </p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  {realtime.queuedCount > 0
                    ? `${realtime.queuedCount} pesan menunggu sinkron`
                    : 'Sinkronisasi lancar'}
                </p>
              </div>
            )}
          </div>

          {/* My Safety Status Switcher */}
          <div className="rukunin-stagger-item rukunin-stagger-6 rukunin-card-info rukunin-motif-community rounded-2xl border bg-white p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#173C35]">Status Keselamatan Saya</h2>
                  <p className="text-xs text-[#64748B]">
                    Perbarui kondisi Anda agar pengurus dan tetangga mengetahui keadaan Anda saat terjadi insiden.
                  </p>
                </div>
                <span className={`text-xs font-bold whitespace-nowrap ${myStatusMeta.color}`}>
                  {myStatusMeta.label}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['safe', 'need_help', 'injured'] as SafetyStatusValue[]).map((st) => {
                  const meta = SAFETY_STATUS_META[st];
                  const active = myStatusKey === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => {
                        if (st === 'need_help' || st === 'injured') {
                          setPendingUrgentStatus(st);
                        } else {
                          void applySafetyStatus(st);
                        }
                      }}
                      className={`min-h-[60px] p-3 rounded-xl border text-left transition-colors ${
                        active
                          ? `${meta.border} ${meta.bg} ${meta.color}`
                          : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#1F2937]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold">{meta.label}</span>
                        {st === 'safe' ? (
                          <CheckCircle2 className="w-4 h-4 text-[#2E765D]" />
                        ) : (
                          <AlertTriangle className={`w-4 h-4 ${meta.color}`} />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-[#64748B] line-clamp-1">{meta.description}</p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  maxLength={200}
                  placeholder="Catatan singkat opsional (misal: Di rumah bersama keluarga / Sedang ronda pos 2)"
                  className="flex-1 min-h-[40px] rounded-lg border border-[#E2E8F0] px-3 text-xs focus:outline-none focus:border-[#2E765D]"
                />
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => void applySafetyStatus(myStatusKey === 'unknown' ? 'safe' : myStatusKey)}
                  className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-semibold text-[#173C35] whitespace-nowrap"
                >
                  Simpan Catatan
                </button>
              </div>
          </div>
        </div>
      )}

      {effectiveSubTab === 'ptt' && (
        <WalkieTalkiePanel
          groups={data.groups}
          selectedGroupId={selectedGroupId}
          onSelectGroup={setSelectedGroupId}
          currentUserId={data.me.userId}
          userRole={role}
          connectionState={realtime.connectionState}
          deviceUuid={realtime.deviceUuid}
          activeFloors={realtime.activeFloors}
          sendWsEvent={realtime.sendWsEvent}
          subscribe={realtime.subscribe}
          disableIncomingPlayback={Boolean(sharedRealtime)}
          audioControl={sharedAudioControl}
        />
      )}

      {effectiveSubTab === 'sos' && (
        <SosPanel
          tenantId={tenantId}
          groups={data.groups}
          selectedGroupId={selectedGroupId}
          onSelectGroup={setSelectedGroupId}
          currentUserId={data.me.userId}
          userRole={role}
          subscribe={realtime.subscribe}
          onSosMutated={() => void loadBootstrap()}
          onSosQueued={(totalQueued) => realtime.setQueuedCount((prev) => Math.max(prev, totalQueued))}
          onOpenChat={() => onSubTabChange('chat')}
        />
      )}

      {effectiveSubTab === 'ronda' && (
        <RondaPanel
          userRole={role}
          tenantName={data.me.tenantName}
          onOpenWalkieTalkie={() => onSubTabChange('ptt')}
        />
      )}

      {effectiveSubTab === 'chat' && (
        <ChatMembersPanel
          tenantId={tenantId}
          groups={data.groups}
          selectedGroupId={selectedGroupId}
          onSelectGroup={setSelectedGroupId}
          currentUserId={data.me.userId}
          currentUserName={data.me.fullName}
          onlineUsers={realtime.onlineUsers}
          memberStatuses={data.memberStatuses}
          queuedCount={realtime.queuedCount}
          setQueuedCount={realtime.setQueuedCount}
          syncingOutbox={realtime.syncingOutbox}
          flushOutbox={realtime.flushOutbox}
          subscribe={realtime.subscribe}
        />
      )}

      {effectiveSubTab === 'map' && (
        <LocationMapPanel
          groups={data.groups}
          selectedGroupId={selectedGroupId}
          onSelectGroup={setSelectedGroupId}
          currentUserId={data.me.userId}
          activeSos={data.activeSos}
          subscribe={realtime.subscribe}
          onActiveShareChange={(share) =>
            setActiveLocationShare(
              share && selectedGroupId ? { ...share, groupId: selectedGroupId } : null,
            )
          }
        />
      )}

      {!isResident && effectiveSubTab === 'governance' && (
        <GovernancePanel
          groups={data.groups}
          selectedGroupId={selectedGroupId}
          onSelectGroup={setSelectedGroupId}
          userRole={role}
          onGroupsChanged={() => void loadBootstrap()}
        />
      )}

      <ConfirmDialog
        open={Boolean(pendingUrgentStatus)}
        title={
          pendingUrgentStatus === 'injured'
            ? 'Laporkan Status: Terluka?'
            : 'Laporkan Status: Butuh Bantuan?'
        }
        description="Status darurat ini akan langsung terlihat oleh seluruh pengurus dan anggota grup di lingkungan Anda."
        confirmLabel="Ya, Perbarui Status"
        danger
        loading={updatingStatus}
        onConfirm={() => {
          if (pendingUrgentStatus) void applySafetyStatus(pendingUrgentStatus);
        }}
        onCancel={() => setPendingUrgentStatus(null)}
      />
    </div>
  );
};
