import { useCallback, useEffect, useRef, useState } from 'react';
import { apiJson, getActiveAuthToken } from '../lib/firebase.ts';
import type {
  SiagaActiveFloor,
  SiagaOnlineUser,
  SiagaWsEnvelope,
} from '../components/siaga/types.ts';

const DEVICE_UUID_KEY = 'rukunin_siaga_device_uuid';
const OUTBOX_KEY = 'rukunin_siaga_chat_outbox_v1';
const SOS_OUTBOX_KEY = 'rukunin_siaga_sos_outbox_v1';

export interface OfflineQueuedChat {
  clientMessageId: string;
  groupId: string;
  content: string;
  messageType: 'text' | 'location';
  metadataJson?: Record<string, unknown> | null;
  originCreatedAt: string;
  tenantId: string;
}

export interface OfflineQueuedSos {
  clientSosId: string;
  groupId: string;
  emergencyType: string;
  title: string;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  locationFreshness: 'realtime' | 'last_known' | 'unavailable';
  triggeredAt: string;
  tenantId: string;
}

export type SiagaConnectionState = 'connected' | 'connecting' | 'offline';

function getOrCreateDeviceUuid(): string {
  if (typeof window === 'undefined') return 'web-device-ssr';
  let existing = window.localStorage.getItem(DEVICE_UUID_KEY);
  if (!existing || existing.length < 8) {
    existing =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_UUID_KEY, existing);
  }
  return existing;
}

function getBrowserDeviceName(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/')) browser = 'Safari';

  let os = 'Web';
  if (/Android/i.test(ua)) os = 'Android Web';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS Web';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} (${os})`;
}

export function loadOfflineOutbox(tenantId: string): OfflineQueuedChat[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && item.tenantId === tenantId);
  } catch {
    return [];
  }
}

function saveOfflineOutbox(allItems: OfflineQueuedChat[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(allItems.slice(-100)));
  } catch {
    // Ignore quota errors
  }
}

export function enqueueOfflineChat(item: OfflineQueuedChat): OfflineQueuedChat[] {
  if (typeof window === 'undefined') return [];
  let all: OfflineQueuedChat[] = [];
  try {
    const raw = window.localStorage.getItem(OUTBOX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) all = parsed;
    }
  } catch {
    all = [];
  }
  const next = [...all.filter((x) => x.clientMessageId !== item.clientMessageId), item];
  saveOfflineOutbox(next);
  return next.filter((x) => x.tenantId === item.tenantId);
}

export function removeOfflineChatIds(tenantId: string, clientMessageIds: string[]): OfflineQueuedChat[] {
  if (typeof window === 'undefined') return [];
  const removeSet = new Set(clientMessageIds);
  let all: OfflineQueuedChat[] = [];
  try {
    const raw = window.localStorage.getItem(OUTBOX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) all = parsed;
    }
  } catch {
    all = [];
  }
  const next = all.filter((x) => !(x.tenantId === tenantId && removeSet.has(x.clientMessageId)));
  saveOfflineOutbox(next);
  return next.filter((x) => x.tenantId === tenantId);
}

export function loadOfflineSosOutbox(tenantId: string): OfflineQueuedSos[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SOS_OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && item.tenantId === tenantId);
  } catch {
    return [];
  }
}

function saveOfflineSosOutbox(allItems: OfflineQueuedSos[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOS_OUTBOX_KEY, JSON.stringify(allItems.slice(-20)));
  } catch {
    // Ignore quota errors
  }
}

export function enqueueOfflineSos(item: OfflineQueuedSos): OfflineQueuedSos[] {
  if (typeof window === 'undefined') return [];
  let all: OfflineQueuedSos[] = [];
  try {
    const raw = window.localStorage.getItem(SOS_OUTBOX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) all = parsed;
    }
  } catch {
    all = [];
  }
  const next = [...all.filter((x) => x.clientSosId !== item.clientSosId), item];
  saveOfflineSosOutbox(next);
  return next.filter((x) => x.tenantId === item.tenantId);
}

export function removeOfflineSosIds(tenantId: string, clientSosIds: string[]): OfflineQueuedSos[] {
  if (typeof window === 'undefined') return [];
  const removeSet = new Set(clientSosIds);
  let all: OfflineQueuedSos[] = [];
  try {
    const raw = window.localStorage.getItem(SOS_OUTBOX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) all = parsed;
    }
  } catch {
    all = [];
  }
  const next = all.filter((x) => !(x.tenantId === tenantId && removeSet.has(x.clientSosId)));
  saveOfflineSosOutbox(next);
  return next.filter((x) => x.tenantId === tenantId);
}

export function useSiagaRealtime(tenantId: string) {
  const [connectionState, setConnectionState] = useState<SiagaConnectionState>('connecting');
  const [onlineUsers, setOnlineUsers] = useState<SiagaOnlineUser[]>([]);
  const [activeFloors, setActiveFloors] = useState<SiagaActiveFloor[]>([]);
  const [deviceUuid] = useState<string>(() => getOrCreateDeviceUuid());
  const [registeredDeviceId, setRegisteredDeviceId] = useState<string | null>(null);
  const [queuedCount, setQueuedCount] = useState<number>(
    () => loadOfflineOutbox(tenantId).length + loadOfflineSosOutbox(tenantId).length,
  );
  const [syncingOutbox, setSyncingOutbox] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const wsGenRef = useRef<number>(0);
  const listenersRef = useRef<Set<(envelope: SiagaWsEnvelope) => void>>(new Set());
  const reconnectTimerRef = useRef<number | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const mountedRef = useRef(true);

  const subscribe = useCallback((handler: (envelope: SiagaWsEnvelope) => void) => {
    listenersRef.current.add(handler);
    return () => {
      listenersRef.current.delete(handler);
    };
  }, []);

  const sendWsEvent = useCallback((event: string, data: Record<string, unknown> = {}): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ event, data }));
    return true;
  }, []);

  const flushOutbox = useCallback(async () => {
    if (!tenantId || !navigator.onLine) return 0;
    const pendingChats = loadOfflineOutbox(tenantId);
    const pendingSos = loadOfflineSosOutbox(tenantId);
    setQueuedCount(pendingChats.length + pendingSos.length);
    if (pendingChats.length === 0 && pendingSos.length === 0) return 0;

    setSyncingOutbox(true);
    try {
      const resp = await apiJson<{
        results: Array<{ clientId: string; status: string; entityId?: string }>;
      }>('/api/v1/siaga/sync/push', {
        method: 'POST',
        body: JSON.stringify({
          items: [
            ...pendingSos.map((s) => ({
              type: 'sos',
              groupId: s.groupId,
              clientSosId: s.clientSosId,
              emergencyType: s.emergencyType,
              title: s.title,
              description: s.description,
              latitude: s.latitude,
              longitude: s.longitude,
              accuracyMeters: s.accuracyMeters,
              locationFreshness: s.locationFreshness,
              originMode: 'online',
              triggeredAt: s.triggeredAt,
            })),
            ...pendingChats.map((p) => ({
              type: 'chat',
              groupId: p.groupId,
              clientMessageId: p.clientMessageId,
              content: p.content,
              messageType: p.messageType,
              metadataJson: p.metadataJson ?? null,
              originCreatedAt: p.originCreatedAt,
            })),
          ],
        }),
      });

      const doneIds = resp.results
        .filter((r) => r.status === 'synced' || r.status === 'deduplicated')
        .map((r) => r.clientId);

      if (doneIds.length > 0) {
        const remainingChats = removeOfflineChatIds(tenantId, doneIds);
        const remainingSos = removeOfflineSosIds(tenantId, doneIds);
        if (mountedRef.current) setQueuedCount(remainingChats.length + remainingSos.length);
      }
      return doneIds.length;
    } catch {
      return 0;
    } finally {
      if (mountedRef.current) setSyncingOutbox(false);
    }
  }, [tenantId]);

  // Register this web device once per tenant session
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    apiJson<{ device: { id: string } }>('/api/v1/siaga/devices/register', {
      method: 'POST',
      body: JSON.stringify({
        deviceUuid,
        deviceName: getBrowserDeviceName(),
        platform: 'web_pwa',
        osVersion: typeof navigator !== 'undefined' ? navigator.platform : 'Web',
        appVersion: '1.0.0',
        supportsWifiDirect: false,
        supportsBle: false,
      }),
    })
      .then((res) => {
        if (!cancelled && res.device?.id) {
          setRegisteredDeviceId(res.device.id);
        }
      })
      .catch(() => {
        // Non-blocking if offline
      });
    return () => {
      cancelled = true;
    };
  }, [tenantId, deviceUuid]);

  // WebSocket connection lifecycle
  useEffect(() => {
    mountedRef.current = true;
    if (!tenantId) return;

    const clearTimers = () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (heartbeatTimerRef.current !== null) {
        window.clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
    };

    const connect = async () => {
      if (!mountedRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnectionState('offline');
        return;
      }

      setConnectionState('connecting');
      let token = '';
      try {
        token = (await getActiveAuthToken()) ?? '';
      } catch {
        setConnectionState('offline');
        return;
      }

      if (!token) {
        setConnectionState('offline');
        return;
      }

      if (!mountedRef.current) return;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/api/v1/siaga/ws`;

      // Prevent duplicate concurrent WebSockets on rapid reconnect/online events
      if (wsRef.current) {
        try {
          wsRef.current.onopen = null;
          wsRef.current.onmessage = null;
          wsRef.current.onclose = null;
          wsRef.current.onerror = null;
          wsRef.current.close();
        } catch {
          // Ignore close error
        }
        wsRef.current = null;
      }

      const myGen = wsGenRef.current + 1;
      wsGenRef.current = myGen;

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (wsGenRef.current !== myGen) {
            ws.close();
            return;
          }
          ws.send(
            JSON.stringify({
              event: 'auth',
              data: { token, tenantId, deviceUuid },
            }),
          );
        };

        ws.onmessage = (evt) => {
          if (wsGenRef.current !== myGen) return;
          try {
            const envelope = JSON.parse(String(evt.data)) as SiagaWsEnvelope;
            if (!envelope || !envelope.event) return;

            if (envelope.event === 'auth.ok') {
              reconnectAttemptRef.current = 0;
              setConnectionState('connected');
              if (Array.isArray(envelope.data.online_users)) {
                setOnlineUsers(envelope.data.online_users as SiagaOnlineUser[]);
              }
              if (Array.isArray(envelope.data.active_floors)) {
                setActiveFloors(envelope.data.active_floors as SiagaActiveFloor[]);
              }
              void flushOutbox();

              if (heartbeatTimerRef.current !== null) {
                window.clearInterval(heartbeatTimerRef.current);
              }
              heartbeatTimerRef.current = window.setInterval(() => {
                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(JSON.stringify({ event: 'ping', data: {} }));
                }
              }, 25_000);
            } else if (envelope.event === 'device.connected') {
              const uid = String(envelope.data.user_id ?? '');
              const fullName = String(envelope.data.full_name ?? 'Anggota');
              const devId = envelope.data.device_id ? String(envelope.data.device_id) : null;
              if (uid) {
                setOnlineUsers((prev) =>
                  prev.some((u) => u.userId === uid)
                    ? prev
                    : [...prev, { userId: uid, fullName, deviceId: devId, connectedAt: envelope.sent_at }],
                );
              }
            } else if (envelope.event === 'device.disconnected') {
              const uid = String(envelope.data.user_id ?? '');
              if (uid) {
                setOnlineUsers((prev) => prev.filter((u) => u.userId !== uid));
              }
            } else if (envelope.event === 'ptt.started') {
              const floor: SiagaActiveFloor = {
                channelId: String(envelope.data.channel_id ?? ''),
                groupId: String(envelope.data.group_id ?? ''),
                pttSessionId: String(envelope.data.ptt_session_id ?? ''),
                speakerUserId: String(envelope.data.speaker_user_id ?? ''),
                speakerName: String(envelope.data.speaker_name ?? 'Anggota'),
                priority: String(envelope.data.priority ?? 'normal'),
                startedAt: envelope.sent_at,
                expiresAt: String(envelope.data.expires_at ?? envelope.sent_at),
                maxDurationSec: Number(envelope.data.max_duration_sec ?? 30),
              };
              setActiveFloors((prev) => [
                ...prev.filter((f) => f.channelId !== floor.channelId),
                floor,
              ]);
            } else if (envelope.event === 'ptt.stopped') {
              const chId = String(envelope.data.channel_id ?? '');
              setActiveFloors((prev) => prev.filter((f) => f.channelId !== chId));
            }

            for (const listener of listenersRef.current) {
              listener(envelope);
            }
          } catch {
            // Ignore malformed WS message
          }
        };

        ws.onclose = (ev) => {
          if (wsGenRef.current !== myGen) return;
          clearTimers();
          wsRef.current = null;
          if (!mountedRef.current) return;
          // 4003 = auth rejected (expired/invalid token or revoked tenant access).
          // Do not spin in a tight reconnect loop spamming the server with the same invalid token.
          if (ev.code === 4003) {
            setConnectionState('offline');
            return;
          }
          setConnectionState(navigator.onLine ? 'connecting' : 'offline');
          const delay = Math.min(15_000, 1500 * Math.pow(1.6, reconnectAttemptRef.current));
          reconnectAttemptRef.current += 1;
          reconnectTimerRef.current = window.setTimeout(() => {
            void connect();
          }, delay);
        };

        ws.onerror = () => {
          // Close handler manages reconnect
        };
      } catch {
        setConnectionState('offline');
      }
    };

    void connect();

    const handleOnline = () => {
      reconnectAttemptRef.current = 0;
      void flushOutbox();
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        void connect();
      }
    };
    const handleOffline = () => {
      setConnectionState('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      mountedRef.current = false;
      clearTimers();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [tenantId, deviceUuid, flushOutbox]);

  return {
    connectionState,
    onlineUsers,
    setOnlineUsers,
    activeFloors,
    setActiveFloors,
    deviceUuid,
    registeredDeviceId,
    queuedCount,
    setQueuedCount,
    syncingOutbox,
    flushOutbox,
    sendWsEvent,
    subscribe,
  };
}
