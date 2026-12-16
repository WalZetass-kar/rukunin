import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  MapPin,
  RefreshCw,
  Send,
  Users,
  WifiOff,
} from 'lucide-react';
import { apiJson } from '../../lib/firebase.ts';
import { ListRowsSkeleton } from '../Skeletons.tsx';
import {
  enqueueOfflineChat,
  loadOfflineOutbox,
  type OfflineQueuedChat,
} from '../../hooks/useSiagaRealtime.ts';
import {
  buildSafeOsmUrl,
  formatRelativeTimeId,
  GROUP_ROLE_LABELS,
  SAFETY_STATUS_META,
  type SafetyStatusValue,
  type SiagaGroup,
  type SiagaGroupMemberDetail,
  type SiagaMemberSafety,
  type SiagaMessage,
  type SiagaOnlineUser,
  type SiagaWsEnvelope,
} from './types.ts';

interface ChatMembersPanelProps {
  tenantId: string;
  groups: SiagaGroup[];
  selectedGroupId: string;
  onSelectGroup: (groupId: string) => void;
  currentUserId: string;
  currentUserName: string;
  onlineUsers: SiagaOnlineUser[];
  memberStatuses: SiagaMemberSafety[];
  queuedCount: number;
  setQueuedCount: React.Dispatch<React.SetStateAction<number>>;
  syncingOutbox: boolean;
  flushOutbox: () => Promise<number>;
  subscribe: (handler: (envelope: SiagaWsEnvelope) => void) => () => void;
}

export const ChatMembersPanel: React.FC<ChatMembersPanelProps> = ({
  tenantId,
  groups,
  selectedGroupId,
  onSelectGroup,
  currentUserId,
  currentUserName,
  onlineUsers,
  memberStatuses,
  queuedCount,
  setQueuedCount,
  syncingOutbox,
  flushOutbox,
  subscribe,
}) => {
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;

  const [messages, setMessages] = useState<SiagaMessage[]>([]);
  const [members, setMembers] = useState<SiagaGroupMemberDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sharingLoc, setSharingLoc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileSubView, setMobileSubView] = useState<'chat' | 'members'>('chat');

  const listEndRef = useRef<HTMLDivElement | null>(null);

  const loadChatAndMembers = useCallback(async () => {
    if (!activeGroup) return;
    setLoading(true);
    setError(null);
    try {
      const [msgRes, memRes] = await Promise.all([
        apiJson<{ messages: SiagaMessage[] }>(
          `/api/v1/siaga/groups/${activeGroup.id}/messages`,
        ),
        apiJson<{ members: SiagaGroupMemberDetail[] }>(
          `/api/v1/siaga/groups/${activeGroup.id}/members`,
        ),
      ]);
      const serverMsgs = msgRes.messages ?? [];
      const offlinePending = loadOfflineOutbox(tenantId)
        .filter((o) => o.groupId === activeGroup.id)
        .map<SiagaMessage>((o) => ({
          id: o.clientMessageId,
          groupId: o.groupId,
          senderUserId: currentUserId,
          senderName: currentUserName,
          clientMessageId: o.clientMessageId,
          messageType: o.messageType,
          ciphertextPayload: o.content,
          metadataJson: o.metadataJson ?? null,
          originMode: 'online',
          hopCount: 0,
          originCreatedAt: o.originCreatedAt,
          serverReceivedAt: o.originCreatedAt,
          pendingOffline: true,
        }));

      const serverClientIds = new Set(serverMsgs.map((m) => m.clientMessageId));
      const merged = [
        ...serverMsgs,
        ...offlinePending.filter((p) => !serverClientIds.has(p.clientMessageId)),
      ];

      setMessages(merged);
      setMembers(memRes.members ?? []);

      // Mark unread messages from others as read
      const unreadIds = serverMsgs
        .filter((m) => m.senderUserId !== currentUserId)
        .slice(-20)
        .map((m) => m.id);
      if (unreadIds.length > 0 && navigator.onLine) {
        void apiJson('/api/v1/siaga/messages/receipts/batch', {
          method: 'POST',
          body: JSON.stringify({ messageIds: unreadIds, status: 'read' }),
        }).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat percakapan grup.');
    } finally {
      setLoading(false);
    }
  }, [activeGroup, currentUserId, currentUserName, tenantId]);

  useEffect(() => {
    void loadChatAndMembers();
  }, [loadChatAndMembers]);

  // Live incoming chat messages over WebSocket
  useEffect(() => {
    return subscribe((env) => {
      if (env.event === 'chat.message') {
        const incoming = env.data as unknown as SiagaMessage;
        if (!activeGroup || incoming.groupId !== activeGroup.id) return;
        setMessages((prev) => {
          const filtered = prev.filter(
            (m) => m.id !== incoming.id && m.clientMessageId !== incoming.clientMessageId,
          );
          return [...filtered, incoming];
        });
      }
    });
  }, [activeGroup, subscribe]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessagePayload = async (
    content: string,
    messageType: 'text' | 'location' = 'text',
    metadataJson: Record<string, unknown> | null = null,
  ) => {
    if (!activeGroup || !content.trim()) return;
    const clientMessageId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const nowIso = new Date().toISOString();

    if (!navigator.onLine) {
      const queued: OfflineQueuedChat = {
        clientMessageId,
        groupId: activeGroup.id,
        content: content.trim(),
        messageType,
        metadataJson,
        originCreatedAt: nowIso,
        tenantId,
      };
      const remaining = enqueueOfflineChat(queued);
      setQueuedCount(remaining.length);
      setMessages((prev) => [
        ...prev,
        {
          id: clientMessageId,
          groupId: activeGroup.id,
          senderUserId: currentUserId,
          senderName: currentUserName,
          clientMessageId,
          messageType,
          ciphertextPayload: content.trim(),
          metadataJson,
          originMode: 'online',
          hopCount: 0,
          originCreatedAt: nowIso,
          serverReceivedAt: nowIso,
          pendingOffline: true,
        },
      ]);
      setDraft('');
      return;
    }

    setSending(true);
    setError(null);
    try {
      const res = await apiJson<{ message: SiagaMessage }>(
        `/api/v1/siaga/groups/${activeGroup.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            clientMessageId,
            content: content.trim(),
            messageType,
            metadataJson,
            originMode: 'online',
            originCreatedAt: nowIso,
          }),
        },
      );
      setMessages((prev) => {
        const filtered = prev.filter(
          (m) => m.id !== res.message.id && m.clientMessageId !== res.message.clientMessageId,
        );
        return [...filtered, res.message];
      });
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessagePayload(draft, 'text', null);
  };

  const handleSendLocationPin = () => {
    if (!navigator.geolocation) {
      setError('Browser tidak mendukung berbagi lokasi GPS.');
      return;
    }
    setSharingLoc(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSharingLoc(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        void sendMessagePayload(
          `Berbagi lokasi koordinat: ${lat}, ${lng}`,
          'location',
          { latitude: lat, longitude: lng, accuracyMeters: Math.round(pos.coords.accuracy) },
        );
      },
      () => {
        setSharingLoc(false);
        setError('Izin GPS ditolak. Aktifkan izin lokasi browser terlebih dahulu.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleManualSync = async () => {
    const synced = await flushOutbox();
    if (synced > 0) {
      await loadChatAndMembers();
    }
  };

  const onlineUserSet = new Set(onlineUsers.map((u) => u.userId));
  const statusMap = new Map(memberStatuses.map((s) => [s.userId, s]));

  return (
    <div className="flex flex-col h-[calc(100dvh-11.5rem)] min-h-[440px] lg:h-auto lg:block gap-3 lg:space-y-4">
      {/* Top Bar */}
      <div className="shrink-0 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <select
            value={activeGroup?.id ?? ''}
            onChange={(e) => onSelectGroup(e.target.value)}
            className="min-h-[38px] max-w-[180px] sm:max-w-xs truncate rounded-lg border border-[#E2E8F0] px-2.5 text-xs sm:text-sm font-medium text-[#173C35] bg-white"
          >
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <span className="text-[11px] sm:text-xs text-[#64748B] whitespace-nowrap">
            {members.length} anggota · {onlineUsers.length} online
          </span>
        </div>

        <div className="flex items-center gap-2">
          {queuedCount > 0 && (
            <button
              type="button"
              disabled={syncingOutbox || !navigator.onLine}
              onClick={() => void handleManualSync()}
              className="min-h-[36px] px-2.5 rounded-lg border border-[#D97706]/40 bg-[#FFFBEB] text-[#92400E] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingOutbox ? 'animate-spin' : ''}`} />
              <span>{queuedCount} Antrean</span>
            </button>
          )}

          {/* Mobile switcher between Chat and Members */}
          <div className="lg:hidden inline-flex rounded-lg border border-[#E2E8F0] p-0.5 bg-[#F8FAFC]">
            <button
              type="button"
              onClick={() => setMobileSubView('chat')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                mobileSubView === 'chat' ? 'bg-[#173C35] text-white' : 'text-[#475569]'
              }`}
            >
              Pesan
            </button>
            <button
              type="button"
              onClick={() => setMobileSubView('members')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                mobileSubView === 'members' ? 'bg-[#173C35] text-white' : 'text-[#475569]'
              }`}
            >
              Anggota ({members.length})
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="shrink-0 rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-2 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Split Workspace: Chat + Member Safety Directory */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 lg:gap-5">
        {/* Chat Stream */}
        <div
          className={`flex-1 min-h-0 lg:flex-none lg:col-span-8 rounded-2xl border border-[#E2E8F0] bg-white flex flex-col lg:h-[560px] overflow-hidden ${
            mobileSubView === 'members' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {!navigator.onLine && (
            <div className="shrink-0 px-4 py-2 bg-[#FFFBEB] border-b border-[#FDE68A] text-[11px] text-[#92400E] flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Mode offline aktif — pesan baru masuk antrean lokal & otomatis terkirim saat online.</span>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-2.5 bg-[#F8FAFC]/50">
            {loading ? (
              <ListRowsSkeleton rows={4} label="Memuat pesan grup..." />
            ) : messages.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-sm font-semibold text-[#173C35]">Belum ada pesan di grup ini</p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Kirim pesan koordinasi ronda, informasi keamanan, atau bagikan titik lokasi kepada warga.
                </p>
              </div>
            ) : (
              messages.map((m) => {
                const isMine = m.senderUserId === currentUserId;
                const lat =
                  m.metadataJson && typeof m.metadataJson.latitude === 'number'
                    ? m.metadataJson.latitude
                    : NaN;
                const lng =
                  m.metadataJson && typeof m.metadataJson.longitude === 'number'
                    ? m.metadataJson.longitude
                    : NaN;
                const osmUrl = buildSafeOsmUrl(lat, lng);

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ${
                        isMine
                          ? 'bg-[#173C35] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#1F2937]'
                      }`}
                    >
                      {!isMine && (
                        <p className="text-[11px] font-semibold text-[#2E765D] mb-0.5">
                          {m.senderName}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words leading-relaxed">
                        {m.ciphertextPayload}
                      </p>

                      {osmUrl && (
                        <a
                          href={osmUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`mt-2 inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-2 ${
                            isMine ? 'text-[#A7F3D0]' : 'text-[#2E765D]'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Lihat Titik di Peta</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      <div
                        className={`mt-1.5 flex items-center justify-end gap-1.5 text-[10px] ${
                          isMine ? 'text-white/70' : 'text-[#64748B]'
                        }`}
                      >
                        <span>{formatRelativeTimeId(m.originCreatedAt)}</span>
                        {m.pendingOffline ? (
                          <span className="inline-flex items-center gap-0.5 text-[#FDE68A]">
                            <Clock className="w-3 h-3" />
                            <span>Antrean</span>
                          </span>
                        ) : isMine ? (
                          (m.receiptSummary?.read ?? 0) > 0 ? (
                            <CheckCheck className="w-3.5 h-3.5 text-[#A7F3D0]" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 p-2.5 sm:p-3 border-t border-[#E2E8F0] bg-white flex items-center gap-2 rounded-b-2xl"
          >
            <button
              type="button"
              onClick={handleSendLocationPin}
              disabled={sharingLoc}
              title="Kirim titik lokasi GPS saat ini"
              aria-label="Kirim titik lokasi GPS saat ini"
              className="min-h-[42px] min-w-[42px] rounded-lg border border-[#E2E8F0] hover:bg-[#F5F7F4] text-[#173C35] flex items-center justify-center shrink-0"
            >
              <MapPin className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={2000}
              placeholder="Tulis pesan koordinasi warga..."
              className="flex-1 min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm focus:outline-none focus:border-[#2E765D]"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="min-h-[42px] px-4 rounded-lg bg-[#173C35] hover:bg-[#1f5148] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kirim</span>
            </button>
          </form>
        </div>

        {/* Member Presence & Safety Status Sidebar */}
        <div
          className={`flex-1 min-h-0 lg:flex-none lg:col-span-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 flex flex-col lg:h-[560px] overflow-hidden ${
            mobileSubView === 'chat' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="shrink-0 flex items-center justify-between pb-3 border-b border-[#F1F5F9]">
            <div className="inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-[#2E765D]" />
              <h3 className="text-sm font-semibold text-[#173C35]">Anggota & Status Keselamatan</h3>
            </div>
          </div>

          <div className="mt-2 flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[#F1F5F9]">
            {members.map((mem) => {
              const isOnline = onlineUserSet.has(mem.userId);
              const safety = statusMap.get(mem.userId);
              const safetyKey: SafetyStatusValue = safety?.safetyStatus ?? 'unknown';
              const safetyMeta = SAFETY_STATUS_META[safetyKey] ?? SAFETY_STATUS_META.unknown;

              return (
                <div key={mem.id} className="py-3 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1F2937] truncate">
                      {mem.fullName}
                      {mem.userId === currentUserId ? ' (Anda)' : ''}
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate">
                      {GROUP_ROLE_LABELS[mem.groupRole] ?? mem.groupRole} ·{' '}
                      <span className={isOnline ? 'text-[#2E765D] font-medium' : 'text-[#94A3B8]'}>
                        {isOnline ? 'Online' : 'Offline'}
                      </span>
                    </p>
                    {safety?.statusNote && (
                      <p className="mt-1 text-[11px] text-[#475569] italic truncate">
                        “{safety.statusNote}”
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-[11px] font-semibold ${safetyMeta.color}`}>
                      {safetyMeta.label}
                    </p>
                    {safety && (
                      <p className="text-[10px] text-[#94A3B8]">
                        {safety.isStale ? 'Perlu pembaruan' : formatRelativeTimeId(safety.clientUpdatedAt)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
