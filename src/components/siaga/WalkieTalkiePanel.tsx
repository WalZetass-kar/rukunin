import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  History,
  Mic,
  MicOff,
  Radio,
  ShieldAlert,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiJson } from '../../lib/firebase.ts';
import type { SiagaConnectionState } from '../../hooks/useSiagaRealtime.ts';
import type { SiagaAudioControl } from '../../hooks/useGlobalSiagaAudio.ts';
import { Modal } from '../UIPrimitives.tsx';
import {
  formatRelativeTimeId,
  type SiagaActiveFloor,
  type SiagaGroup,
  type SiagaWsEnvelope,
} from './types.ts';

interface PttSessionRecord {
  id: string;
  groupId: string;
  channelId: string;
  channelName: string;
  speakerUserId: string;
  speakerName: string;
  transportMode: string;
  priority: string;
  startedAt: string;
  endedAt: string | null;
  durationMs: number | null;
  terminationReason: string | null;
}

interface WalkieTalkiePanelProps {
  groups: SiagaGroup[];
  selectedGroupId: string;
  onSelectGroup: (groupId: string) => void;
  currentUserId: string;
  userRole: string;
  connectionState: SiagaConnectionState;
  deviceUuid?: string;
  activeFloors: SiagaActiveFloor[];
  sendWsEvent: (event: string, data?: Record<string, unknown>) => boolean;
  subscribe: (handler: (envelope: SiagaWsEnvelope) => void) => () => void;
  disableIncomingPlayback?: boolean;
  audioControl?: SiagaAudioControl;
}

function playRadioChirp(type: 'start' | 'end' | 'error') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;

    if (type === 'start') {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === 'end') {
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.12);
    } else {
      osc.frequency.setValueAtTime(320, now);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 300);
  } catch {
    // Ignore autoplay restrictions
  }
}

type PttTxLifecycleState = 'IDLE' | 'REQUESTING' | 'TRANSMITTING' | 'STOPPING';

const FLOOR_REQUEST_TIMEOUT_MS = 5000;
const MAX_SEEN_PACKET_IDS = 512;

export const WalkieTalkiePanel: React.FC<WalkieTalkiePanelProps> = ({
  groups,
  selectedGroupId,
  onSelectGroup,
  currentUserId,
  userRole,
  connectionState,
  deviceUuid = '',
  activeFloors,
  sendWsEvent,
  subscribe,
  disableIncomingPlayback = false,
  audioControl,
}) => {
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;
  const [selectedChannelId, setSelectedChannelId] = useState<string>(
    activeGroup?.channels[0]?.id ?? '',
  );
  const [localMuted, setLocalMuted] = useState(false);
  const [localVolume, setLocalVolume] = useState(1.0);
  const muted = audioControl ? audioControl.muted : localMuted;
  const setMuted = audioControl ? audioControl.setMuted : setLocalMuted;
  const volume = audioControl ? audioControl.volume : localVolume;
  const setVolume = audioControl ? audioControl.setVolume : setLocalVolume;
  const [emergencyPriority, setEmergencyPriority] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isTransmitting, setIsTransmitting] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [sessions, setSessions] = useState<PttSessionRecord[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [receivingAudioFrom, setReceivingAudioFrom] = useState<string | null>(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const pcmPendingRef = useRef<number[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const preUnlockedTxCtxRef = useRef<AudioContext | null>(null);
  const awaitingMicPermissionRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const seqRef = useRef<number>(0);
  const mutedRef = useRef(muted);
  const volumeRef = useRef(volume);
  const txStateRef = useRef<PttTxLifecycleState>('IDLE');
  const isUserHoldingRef = useRef<boolean>(false);
  const activeClientSessionIdRef = useRef<string | null>(null);
  const activeServerSessionIdRef = useRef<string>('');
  const requestTimeoutRef = useRef<number | null>(null);
  const seenPacketIdsRef = useRef<Set<string>>(new Set());
  const transmittingRef = useRef(false);
  const selectedChannelRef = useRef(selectedChannelId);
  const audioQueueRef = useRef<Array<{ blob: Blob }>>([]);
  const isPlayingQueueRef = useRef(false);
  const rxAudioCtxRef = useRef<AudioContext | null>(null);
  const rxGainRef = useRef<GainNode | null>(null);
  const rxCompressorRef = useRef<DynamicsCompressorNode | null>(null);
  const rxNextTimeRef = useRef<number>(0);
  const rxTimeoutRef = useRef<number | null>(null);

  mutedRef.current = muted;
  volumeRef.current = volume;
  selectedChannelRef.current = selectedChannelId;

  const currentFloor = activeFloors.find((f) => f.channelId === selectedChannelId) ?? null;
  const isMeSpeakingFloor = isTransmitting;
  const isSomeoneElseSpeaking = Boolean(currentFloor) && !isTransmitting;
  const activeSpeakerReceiving = receivingAudioFrom || audioControl?.receivingFrom || null;

  useEffect(() => {
    if (rxGainRef.current && rxAudioCtxRef.current) {
      const target = muted || txStateRef.current !== 'IDLE' ? 0 : volume * 1.85;
      rxGainRef.current.gain.setValueAtTime(target, rxAudioCtxRef.current.currentTime);
    }
  }, [muted, volume]);

  useEffect(() => {
    if (!activeGroup) return;
    if (!activeGroup.channels.some((c) => c.id === selectedChannelId)) {
      setSelectedChannelId(activeGroup.channels[0]?.id ?? '');
    }
  }, [activeGroup, selectedChannelId]);

  const loadSessions = useCallback(async () => {
    if (!activeGroup) return;
    setLoadingSessions(true);
    try {
      const data = await apiJson<{ sessions: PttSessionRecord[] }>(
        `/api/v1/siaga/ptt/sessions?groupId=${encodeURIComponent(activeGroup.id)}`,
      );
      setSessions(data.sessions ?? []);
    } catch {
      // Non-fatal
    } finally {
      setLoadingSessions(false);
    }
  }, [activeGroup]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const activeChannel = activeGroup?.channels.find((c) => c.id === selectedChannelId) ?? null;
  const myMembership = activeGroup?.myMembership ?? null;
  const isBroadcastSpeaker =
    userRole === 'rt_chair' ||
    userRole === 'staff' ||
    userRole === 'treasurer' ||
    myMembership?.groupRole === 'group_admin' ||
    myMembership?.groupRole === 'coordinator';
  const isChannelAdminOnly = activeChannel ? activeChannel.pttAdminOnly !== false : true;
  const canPtt =
    (!isChannelAdminOnly || isBroadcastSpeaker) &&
    (isBroadcastSpeaker ||
      (myMembership
        ? myMembership.canPtt && !myMembership.isMutedByAdmin && myMembership.groupRole !== 'listener_only'
        : false));
  const canOverride =
    isBroadcastSpeaker ||
    Boolean(myMembership?.canOverridePtt);

  const stopLocalAudioCapture = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      processorRef.current = null;
    }
    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      silentGainRef.current = null;
    }
    pcmPendingRef.current = [];
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setMicLevel(0);
  }, []);

  const stopTransmit = useCallback(
    (reason = 'user_release', notifyServer = true) => {
      isUserHoldingRef.current = false;
      const prevState = txStateRef.current;
      if (prevState === 'IDLE' || prevState === 'STOPPING') {
        return;
      }

      txStateRef.current = 'STOPPING';
      const sessionId = activeClientSessionIdRef.current ?? '';
      activeClientSessionIdRef.current = null;
      activeServerSessionIdRef.current = '';

      if (requestTimeoutRef.current !== null) {
        window.clearTimeout(requestTimeoutRef.current);
        requestTimeoutRef.current = null;
      }

      console.info(`[Siaga PTT Web] State ${prevState} -> STOPPING reason=${reason} session=${sessionId}`);
      transmittingRef.current = false;
      setIsTransmitting(false);
      setIsRequesting(false);
      stopLocalAudioCapture();
      if (prevState === 'TRANSMITTING') {
        playRadioChirp('end');
      }

      const chId = selectedChannelRef.current;
      if (notifyServer && chId) {
        const sent = sendWsEvent('ptt.stopped', {
          channel_id: chId,
          ...(sessionId ? { client_session_id: sessionId } : {}),
        });
        if (!sent) {
          void apiJson('/api/v1/siaga/ptt/floor/release', {
            method: 'POST',
            body: JSON.stringify({ channelId: chId }),
          }).catch(() => {});
        }
      }

      txStateRef.current = 'IDLE';
      if (rxGainRef.current && rxAudioCtxRef.current) {
        rxGainRef.current.gain.setValueAtTime(
          mutedRef.current ? 0 : volumeRef.current * 1.85,
          rxAudioCtxRef.current.currentTime,
        );
      }
      console.info(`[Siaga PTT Web] State STOPPING -> IDLE reason=${reason}`);
    },
    [sendWsEvent, stopLocalAudioCapture],
  );

  const startLocalAudioCapture = useCallback(
    async (channelId: string) => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setFeedback({
          kind: 'info',
          text: 'Hak bicara aktif, namun browser tidak mendukung akses mikrofon langsung.',
        });
        return;
      }

      try {
        awaitingMicPermissionRef.current = true;
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        awaitingMicPermissionRef.current = false;
        if (!transmittingRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;

        // Voice level meter & 16kHz PCM mono streamer via Web Audio API.
        // Reuse the AudioContext pre-unlocked synchronously during pointerdown so Chrome/Android
        // never stalls ScriptProcessorNode in a suspended state!
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        let ctx = preUnlockedTxCtxRef.current;
        preUnlockedTxCtxRef.current = null;
        if (!ctx || ctx.state === 'closed') {
          ctx = new AudioCtx();
        }
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;
        const dataArr = new Uint8Array(analyser.frequencyBinCount);

        const updateLevel = () => {
          if (!analyserRef.current || !transmittingRef.current) return;
          analyserRef.current.getByteTimeDomainData(dataArr);
          let peak = 0;
          for (let i = 0; i < dataArr.length; i += 1) {
            const v = Math.abs((dataArr[i] - 128) / 128);
            if (v > peak) peak = v;
          }
          setMicLevel(Math.min(100, Math.round(peak * 180)));
          rafRef.current = window.requestAnimationFrame(updateLevel);
        };
        rafRef.current = window.requestAnimationFrame(updateLevel);

        const TARGET_RATE = 16000;
        const CHUNK_SAMPLES = 3200; // 200ms @ 16kHz
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        processorRef.current = processor;
        silentGainRef.current = silentGain;
        pcmPendingRef.current = [];
        seqRef.current = 0;

        const flushPcmChunk = (samples: number[]) => {
          if (
            !transmittingRef.current ||
            txStateRef.current !== 'TRANSMITTING' ||
            !isUserHoldingRef.current ||
            samples.length === 0
          ) {
            return;
          }
          const int16 = new Int16Array(samples.length);
          for (let i = 0; i < samples.length; i += 1) {
            // Soft-limited 1.45x capture speech boost prevents quiet mic & clipping
            const boosted = samples[i] * 1.45;
            const limited = Math.abs(boosted) > 0.75 ? Math.tanh(boosted) * 0.96 : boosted;
            const clamped = Math.max(-1, Math.min(1, limited));
            int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
          }
          const bytes = new Uint8Array(int16.buffer);
          let binary = '';
          for (let i = 0; i < bytes.length; i += 1) {
            binary += String.fromCharCode(bytes[i]);
          }
          const base64 = window.btoa(binary);
          seqRef.current += 1;
          const packetId = `${activeServerSessionIdRef.current || activeClientSessionIdRef.current || 'web'}:${seqRef.current}:${Math.random().toString(36).slice(2, 8)}`;
          sendWsEvent('ptt.audio_chunk', {
            packet_id: packetId,
            client_session_id: activeClientSessionIdRef.current ?? undefined,
            channel_id: channelId,
            mime_type: 'audio/pcm;rate=16000',
            chunk: base64,
            seq: seqRef.current,
          });
        };

        processor.onaudioprocess = (evt) => {
          if (!transmittingRef.current) return;
          const input = evt.inputBuffer.getChannelData(0);
          const ratio = ctx.sampleRate / TARGET_RATE;
          const outLen = Math.floor(input.length / ratio);
          for (let i = 0; i < outLen; i += 1) {
            const pos = i * ratio;
            const idx = Math.floor(pos);
            const frac = pos - idx;
            const s0 = input[idx] ?? 0;
            const s1 = input[idx + 1] ?? s0;
            pcmPendingRef.current.push(s0 + (s1 - s0) * frac);
          }
          while (pcmPendingRef.current.length >= CHUNK_SAMPLES) {
            const batch = pcmPendingRef.current.splice(0, CHUNK_SAMPLES);
            flushPcmChunk(batch);
          }
        };

        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(ctx.destination);
      } catch {
        awaitingMicPermissionRef.current = false;
        setFeedback({
          kind: 'error',
          text: 'Izin mikrofon ditolak atau tidak tersedia. Aktifkan izin mikrofon browser lalu tahan tombol lagi.',
        });
      }
    },
    [sendWsEvent],
  );

  const playNextQueuedChunk = useCallback(() => {
    if (isPlayingQueueRef.current) return;
    const next = audioQueueRef.current.shift();
    if (!next) return;
    if (mutedRef.current) {
      audioQueueRef.current = [];
      return;
    }

    isPlayingQueueRef.current = true;
    const url = URL.createObjectURL(next.blob);
    const audio = new Audio(url);
    audio.volume = volumeRef.current;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      isPlayingQueueRef.current = false;
      if (audioQueueRef.current.length > 0) {
        playNextQueuedChunk();
      }
    };

    audio.onended = cleanup;
    audio.onerror = cleanup;
    audio.play().catch(cleanup);
  }, []);

  // Listen to WS PTT events with strict state machine + packet dedup
  useEffect(() => {
    return subscribe((envelope) => {
      if (envelope.event === 'ptt.granted') {
        const chId = String(envelope.data.channel_id ?? '');
        const grantedClientSess = String(envelope.data.client_session_id ?? '');
        const serverSess = String(envelope.data.ptt_session_id ?? '');

        if (requestTimeoutRef.current !== null) {
          window.clearTimeout(requestTimeoutRef.current);
          requestTimeoutRef.current = null;
        }

        const sessionMatches =
          !grantedClientSess || grantedClientSess === activeClientSessionIdRef.current;

        // CRITICAL: Only open microphone if user is STILL holding button in REQUESTING state
        if (
          chId !== selectedChannelRef.current ||
          txStateRef.current !== 'REQUESTING' ||
          !isUserHoldingRef.current ||
          !sessionMatches
        ) {
          console.warn(
            `[Siaga PTT Web] Rejected stale ptt.granted session=${serverSess} state=${txStateRef.current} holding=${isUserHoldingRef.current}; releasing server floor`,
          );
          sendWsEvent('ptt.stopped', {
            channel_id: chId,
            ...(grantedClientSess ? { client_session_id: grantedClientSess } : {}),
          });
          return;
        }

        txStateRef.current = 'TRANSMITTING';
        activeServerSessionIdRef.current = serverSess;
        setIsRequesting(false);
        transmittingRef.current = true;
        setIsTransmitting(true);
        setFeedback(null);
        if (rxGainRef.current && rxAudioCtxRef.current) {
          rxGainRef.current.gain.setValueAtTime(0, rxAudioCtxRef.current.currentTime);
        }
        console.info(`[Siaga PTT Web] State REQUESTING -> TRANSMITTING session=${serverSess} channel=${chId}`);
        playRadioChirp('start');
        void startLocalAudioCapture(chId);
      } else if (envelope.event === 'ptt.denied') {
        const deniedClientSess = String(envelope.data.client_session_id ?? '');
        if (
          txStateRef.current !== 'REQUESTING' ||
          (deniedClientSess && deniedClientSess !== activeClientSessionIdRef.current)
        ) {
          return;
        }
        stopTransmit('floor_denied', false);
        playRadioChirp('error');
        const reason = String(envelope.data.reason ?? '');
        const speaker = envelope.data.current_speaker_name
          ? String(envelope.data.current_speaker_name)
          : 'anggota lain';
        setFeedback({
          kind: 'error',
          text:
            reason === 'DEMO_READ_ONLY'
              ? 'Mode Demo bersifat hanya-baca (Read-Only). Masuk dengan akun asli untuk menyiarkan Walkie-Talkie.'
              : reason === 'CHANNEL_BUSY'
                ? `Saluran sedang digunakan oleh ${speaker}. Tunggu hingga selesai.`
                : reason === 'PTT_ADMIN_ONLY_CHANNEL'
                  ? 'Kanal ini mode Siaran Pengurus RT. Hanya admin/pengurus yang dapat berbicara di Walkie-Talkie.'
                  : reason === 'PTT_MUTED_OR_FORBIDDEN'
                    ? 'Akun Anda sedang dibatasi untuk berbicara di grup ini.'
                    : 'Gagal mengambil hak bicara saluran.',
        });
      } else if (envelope.event === 'ptt.stopped') {
        const chId = String(envelope.data.channel_id ?? '');
        const speakerId = String(envelope.data.speaker_user_id ?? '');
        const stoppedClientSess = String(envelope.data.client_session_id ?? '');
        const matchesMine =
          chId === selectedChannelRef.current &&
          speakerId === currentUserId &&
          txStateRef.current !== 'IDLE' &&
          (!stoppedClientSess || stoppedClientSess === activeClientSessionIdRef.current);
        if (matchesMine) {
          stopTransmit('server_stopped', false);
          const reason = String(envelope.data.termination_reason ?? '');
          if (reason === 'max_duration') {
            setFeedback({ kind: 'info', text: 'Batas durasi transmisi otomatis tercapai.' });
          } else if (reason === 'preempted_sos') {
            setFeedback({
              kind: 'error',
              text: 'Transmisi dihentikan oleh prioritas darurat koordinator/pengurus.',
            });
          }
        }
        void loadSessions();
      } else if (envelope.event === 'ptt.audio_chunk') {
        const chId = String(envelope.data.channel_id ?? '');
        if (chId !== selectedChannelRef.current) return;
        const speakerUserId = String(envelope.data.speaker_user_id ?? '');
        const senderDeviceUuid = String(envelope.data.sender_device_uuid ?? '');
        // Strict anti-echo: block ONLY when THIS device is transmitting or same browser tab (deviceUuid)
        if (txStateRef.current !== 'IDLE') return;
        if (senderDeviceUuid && deviceUuid && senderDeviceUuid === deviceUuid) return;

        const packetId =
          String(envelope.data.packet_id ?? '').trim() ||
          String(envelope.event_id ?? '').trim() ||
          `${String(envelope.data.ptt_session_id ?? '')}:${chId}:${speakerUserId}:${String(envelope.data.seq ?? '')}`;

        if (seenPacketIdsRef.current.has(packetId)) {
          return;
        }
        seenPacketIdsRef.current.add(packetId);
        if (seenPacketIdsRef.current.size > MAX_SEEN_PACKET_IDS) {
          const oldest = seenPacketIdsRef.current.values().next().value;
          if (oldest) seenPacketIdsRef.current.delete(oldest);
        }

        const speakerName = String(envelope.data.speaker_name ?? 'Anggota');
        const b64 = String(envelope.data.chunk ?? '');
        const mime = String(envelope.data.mime_type ?? 'audio/webm');
        if (!b64) return;

        setReceivingAudioFrom(speakerName);
        if (rxTimeoutRef.current !== null) window.clearTimeout(rxTimeoutRef.current);
        rxTimeoutRef.current = window.setTimeout(() => setReceivingAudioFrom(null), 1500);

        if (mutedRef.current || disableIncomingPlayback) return;
        try {
          const binary = window.atob(b64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }

          if (mime.startsWith('audio/pcm')) {
            const rateMatch = /rate=(\d+)/i.exec(mime);
            const sampleRate = rateMatch ? Number(rateMatch[1]) : 16000;
            const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
            if (int16.length === 0) return;

            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;
            if (!rxAudioCtxRef.current || rxAudioCtxRef.current.state === 'closed') {
              const ctx = new AudioCtx();
              const gain = ctx.createGain();
              gain.gain.value = mutedRef.current ? 0 : volumeRef.current * 1.85;
              const comp = ctx.createDynamicsCompressor();
              comp.threshold.setValueAtTime(-18, ctx.currentTime);
              comp.knee.setValueAtTime(12, ctx.currentTime);
              comp.ratio.setValueAtTime(8, ctx.currentTime);
              comp.attack.setValueAtTime(0.004, ctx.currentTime);
              comp.release.setValueAtTime(0.14, ctx.currentTime);
              gain.connect(comp);
              comp.connect(ctx.destination);
              rxAudioCtxRef.current = ctx;
              rxGainRef.current = gain;
              rxCompressorRef.current = comp;
              rxNextTimeRef.current = 0;
            }
            const ctx = rxAudioCtxRef.current;
            if (ctx.state === 'suspended') {
              void ctx.resume().catch(() => {});
            }

            const audioBuf = ctx.createBuffer(1, int16.length, sampleRate);
            const channelData = audioBuf.getChannelData(0);
            for (let i = 0; i < int16.length; i += 1) {
              channelData[i] = int16[i] / 32768;
            }

            const src = ctx.createBufferSource();
            src.buffer = audioBuf;
            src.connect(rxGainRef.current ?? ctx.destination);

            const now = ctx.currentTime;
            if (rxNextTimeRef.current < now - 0.35 || rxNextTimeRef.current < now) {
              rxNextTimeRef.current = now + 0.03;
            }
            src.start(rxNextTimeRef.current);
            rxNextTimeRef.current += audioBuf.duration;
          } else {
            const blob = new Blob([bytes], { type: mime });
            audioQueueRef.current.push({ blob });
            if (audioQueueRef.current.length > 10) {
              audioQueueRef.current.shift();
            }
            playNextQueuedChunk();
          }
        } catch {
          // Ignore corrupted chunk
        }
      }
    });
  }, [currentUserId, deviceUuid, disableIncomingPlayback, loadSessions, playNextQueuedChunk, sendWsEvent, startLocalAudioCapture, stopTransmit, subscribe]);

  // Countdown timer for active floor
  useEffect(() => {
    if (!currentFloor) {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((new Date(currentFloor.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSec(rem);
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [currentFloor]);

  // Stop safely on connection drop, window blur, tab switch, or page unmount
  useEffect(() => {
    if (connectionState !== 'connected' && txStateRef.current !== 'IDLE') {
      stopTransmit('connection_lost', false);
    }
  }, [connectionState, stopTransmit]);

  useEffect(() => {
    const handleBlurOrHidden = () => {
      if (awaitingMicPermissionRef.current) return;
      if (txStateRef.current !== 'IDLE' || isUserHoldingRef.current) {
        stopTransmit('focus_lost', true);
      }
    };
    const handleVisibility = () => {
      if (document.hidden) handleBlurOrHidden();
    };
    window.addEventListener('blur', handleBlurOrHidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', handleBlurOrHidden);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [stopTransmit]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rxTimeoutRef.current !== null) window.clearTimeout(rxTimeoutRef.current);
      if (requestTimeoutRef.current !== null) window.clearTimeout(requestTimeoutRef.current);
      stopTransmit('unmount', true);
      if (preUnlockedTxCtxRef.current) {
        void preUnlockedTxCtxRef.current.close().catch(() => {});
        preUnlockedTxCtxRef.current = null;
      }
      if (rxAudioCtxRef.current) {
        void rxAudioCtxRef.current.close().catch(() => {});
        rxAudioCtxRef.current = null;
        rxGainRef.current = null;
        rxCompressorRef.current = null;
      }
    };
  }, [stopTransmit]);

  const startTransmit = useCallback(() => {
    // Synchronously unlock playback + capture AudioContext inside the user gesture!
    audioControl?.unlock();
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!preUnlockedTxCtxRef.current || preUnlockedTxCtxRef.current.state === 'closed') {
          preUnlockedTxCtxRef.current = new AudioCtx();
        }
        if (preUnlockedTxCtxRef.current.state === 'suspended') {
          void preUnlockedTxCtxRef.current.resume().catch(() => {});
        }
      }
    } catch {
      // Ignore AudioContext creation failure
    }

    if (!activeGroup || !selectedChannelId || txStateRef.current !== 'IDLE') return;
    if (!canPtt) {
      setFeedback({
        kind: 'error',
        text: isChannelAdminOnly && !isBroadcastSpeaker
          ? 'Mode Channel Pengurus aktif: hanya Admin/Pengurus RT yang dapat berbicara di Walkie-Talkie.'
          : 'Izin bicara PTT tidak aktif pada grup ini.',
      });
      return;
    }
    if (isSomeoneElseSpeaking && !(emergencyPriority && canOverride)) {
      setFeedback({
        kind: 'error',
        text: `Saluran sedang digunakan oleh ${currentFloor?.speakerName ?? 'anggota lain'}. Tunggu hingga selesai.`,
      });
      return;
    }
    if (connectionState !== 'connected') {
      setFeedback({
        kind: 'error',
        text: 'Koneksi WebSocket sedang offline. PTT web membutuhkan koneksi internet aktif.',
      });
      return;
    }

    const clientSessionId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    txStateRef.current = 'REQUESTING';
    isUserHoldingRef.current = true;
    activeClientSessionIdRef.current = clientSessionId;
    setFeedback(null);
    setIsRequesting(true);
    console.info(`[Siaga PTT Web] State IDLE -> REQUESTING session=${clientSessionId} channel=${selectedChannelId}`);

    const sent = sendWsEvent('ptt.request', {
      group_id: activeGroup.id,
      channel_id: selectedChannelId,
      priority: emergencyPriority && canOverride ? 'emergency' : 'normal',
      client_session_id: clientSessionId,
    });

    if (!sent) {
      stopTransmit('ws_send_failed', false);
      setFeedback({ kind: 'error', text: 'Saluran real-time belum tersambung.' });
      return;
    }

    if (requestTimeoutRef.current !== null) window.clearTimeout(requestTimeoutRef.current);
    requestTimeoutRef.current = window.setTimeout(() => {
      if (txStateRef.current === 'REQUESTING' && activeClientSessionIdRef.current === clientSessionId) {
        stopTransmit('request_timeout', true);
        setFeedback({ kind: 'error', text: 'Server tidak merespons permintaan bicara. Coba lagi.' });
      }
    }, FLOOR_REQUEST_TIMEOUT_MS);
  }, [
    activeGroup,
    audioControl,
    canOverride,
    canPtt,
    connectionState,
    currentFloor?.speakerName,
    emergencyPriority,
    isBroadcastSpeaker,
    isChannelAdminOnly,
    isSomeoneElseSpeaking,
    selectedChannelId,
    sendWsEvent,
    stopTransmit,
  ]);

  // Spacebar Push-to-Talk support when focus is not in an input/textarea
  useEffect(() => {
    if (!canPtt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      startTransmit();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      stopTransmit();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [canPtt, startTransmit, stopTransmit]);

  return (
    <div
      onPointerDown={() => audioControl?.unlock()}
      className="rukunin-card-action rukunin-motif-siaga rounded-2xl border bg-white h-[calc(100dvh-10.5rem)] lg:h-[calc(100dvh-8.5rem)] min-h-[420px] max-h-[720px] p-4 sm:p-6 flex flex-col justify-between overflow-hidden"
    >
      {/* Compact Top Bar: Channel Status + Icon Triggers (Mute, Settings, History) */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setSettingsModalOpen(true)}
          className="min-w-0 inline-flex items-center gap-2 rounded-xl border border-[#DCE6E1] bg-[#F6FAF8] hover:bg-[#ECF4F0] px-3 py-2 text-xs font-semibold text-[#173C35] transition-colors cursor-pointer"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              connectionState === 'connected' ? 'bg-[#3F826A]' : 'bg-[#D66D6D]'
            }`}
          />
          <Radio className="w-3.5 h-3.5 text-[#2E765D] shrink-0" />
          <span className="truncate">
            {activeChannel ? `${activeChannel.channelCode} · ${activeChannel.name}` : 'Pilih Kanal'}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {audioControl && !audioControl.unlocked && !muted && (
            <button
              type="button"
              onClick={() => audioControl.unlock()}
              className="min-h-[40px] px-2.5 inline-flex items-center gap-1.5 rounded-xl border border-[#2E7D5B]/35 bg-[#D6F7E8] text-[#0E3B2E] text-[11px] font-bold transition-colors animate-pulse cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>Aktifkan Suara</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              audioControl?.unlock();
              setMuted((prev) => !prev);
            }}
            title={muted ? 'Aktifkan Speaker' : 'Bisukan Speaker'}
            aria-label={muted ? 'Aktifkan Speaker' : 'Bisukan Speaker'}
            className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border transition-colors ${
              muted
                ? 'border-[#DC2626]/35 bg-red-50 text-[#DC2626]'
                : 'border-[#DCE6E1] bg-white text-[#173C35] hover:bg-[#F3F7F5]'
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            title="Pengaturan Kanal & Audio"
            aria-label="Pengaturan Kanal & Audio"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-[#DCE6E1] bg-white text-[#173C35] hover:bg-[#F3F7F5] transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setHistoryModalOpen(true);
              void loadSessions();
            }}
            title="Riwayat Transmisi"
            aria-label="Lihat Riwayat Transmisi"
            className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE6E1] bg-white text-[#173C35] hover:bg-[#F3F7F5] text-xs font-semibold transition-colors"
          >
            <History className="w-4 h-4 text-[#2E765D]" />
            <span className="hidden sm:inline">Riwayat</span>
          </button>
        </div>
      </div>

      {/* Pure Centered Walkie-Talkie Stage (No Scroll) */}
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-5 py-2">
        {/* Compact Status Pill */}
        <div className="inline-flex items-center gap-2 rounded-full border border-[#DCE6E1] bg-[#F5F9F7] px-3.5 py-1.5 text-xs font-semibold text-[#173C35]">
          {isTransmitting || isMeSpeakingFloor ? (
            <>
              <span className="w-2 h-2 rounded-full bg-[#DC2626] animate-pulse" />
              <span className="text-[#DC2626]">
                Sedang Menyiarkan · {remainingSec} dtk
              </span>
            </>
          ) : isSomeoneElseSpeaking && currentFloor ? (
            <>
              <span className="w-2 h-2 rounded-full bg-[#2E765D] animate-pulse" />
              <span className="text-[#2E765D]">
                {currentFloor.speakerName} berbicara ({remainingSec} dtk)
              </span>
            </>
          ) : connectionState !== 'connected' ? (
            <>
              <WifiOff className="w-3.5 h-3.5 text-[#DC2626]" />
              <span className="text-[#DC2626]">
                {connectionState === 'connecting' ? 'Menyambungkan...' : 'Offline'}
              </span>
            </>
          ) : !canPtt && isChannelAdminOnly && !isBroadcastSpeaker ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-[#2E765D]" />
              <span>Mode Dengar · Siaran Pengurus RT</span>
            </>
          ) : (
            <>
              <Wifi className="w-3.5 h-3.5 text-[#2E765D]" />
              <span>Saluran Siap · Tahan tombol untuk bicara</span>
            </>
          )}
        </div>

        {/* Big Circular Tactile Walkie-Talkie Button */}
        <div className="relative flex items-center justify-center my-1">
          {isTransmitting && (
            <span
              aria-hidden="true"
              className="absolute inset-[-14px] rounded-full border-4 border-[#DC2626]/30 animate-ping"
            />
          )}
          {isSomeoneElseSpeaking && !isTransmitting && (
            <span
              aria-hidden="true"
              className="absolute inset-[-12px] rounded-full border-4 border-[#2E765D]/35 animate-pulse"
            />
          )}
          <button
            type="button"
            disabled={!canPtt || connectionState !== 'connected'}
            onPointerDown={(e) => {
              e.preventDefault();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore capture failure on unsupported environments
              }
              startTransmit();
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              stopTransmit('pointer_up');
            }}
            onPointerCancel={() => stopTransmit('pointer_cancel')}
            onLostPointerCapture={() => stopTransmit('lost_pointer_capture')}
            onContextMenu={(e) => e.preventDefault()}
            aria-label="Tekan dan tahan untuk berbicara di Walkie-Talkie"
            className={`relative z-10 select-none touch-none w-52 h-52 sm:w-56 sm:h-56 rounded-full flex flex-col items-center justify-center gap-2 transition-all border-4 focus:outline-none ${
              !canPtt || connectionState !== 'connected'
                ? 'bg-[#E6EEEA] border-[#CBD8D1] text-[#64748B] cursor-not-allowed ring-8 ring-[#F1F6F3]'
                : isTransmitting
                  ? 'bg-[#DC2626] border-white text-white scale-95 shadow-xl ring-8 ring-[#FECACA]'
                  : isSomeoneElseSpeaking && !(emergencyPriority && canOverride)
                    ? 'bg-[#F4F8F6] border-[#CBD8D1] text-[#64748B] ring-8 ring-[#EFF5F2]'
                    : 'bg-[#173C35] hover:bg-[#1f5148] active:scale-95 border-[#C2E5D5] text-white shadow-lg ring-8 ring-[#2E765D]/15 cursor-pointer'
            }`}
          >
            {canPtt ? <Mic className="w-11 h-11" /> : <MicOff className="w-11 h-11" />}
            <span className="text-base font-bold tracking-wide">
              {!canPtt && isChannelAdminOnly && !isBroadcastSpeaker
                ? 'MODE DENGAR'
                : isRequesting
                  ? 'MEMINTA...'
                  : isTransmitting
                    ? 'LEPAS SELESAI'
                    : 'TAHAN BICARA'}
            </span>
            <span className="text-xs opacity-85 tabular-nums">
              {!canPtt && isChannelAdminOnly && !isBroadcastSpeaker
                ? activeSpeakerReceiving
                  ? `Menerima: ${activeSpeakerReceiving}`
                  : 'Khusus Pengurus'
                : isTransmitting
                  ? `${remainingSec} detik`
                  : activeSpeakerReceiving
                    ? `Menerima: ${activeSpeakerReceiving}`
                    : 'Tekan & Tahan'}
            </span>
          </button>
        </div>

        {/* Minimal Signal Meter */}
        <div className="w-44">
          <div className="h-1.5 rounded-full bg-[#E4ECE8] overflow-hidden">
            <div
              className={`h-full transition-all duration-75 ${
                isTransmitting ? 'bg-[#2E765D]' : 'bg-transparent'
              }`}
              style={{ width: `${isTransmitting ? Math.max(10, micLevel) : 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom Compact Feedback (only when error/info occurs) */}
      <div className="min-h-[24px] flex items-center justify-center">
        {feedback ? (
          <div
            className={`w-full max-w-md rounded-xl px-3 py-2 text-xs flex items-center justify-center gap-2 ${
              feedback.kind === 'error'
                ? 'bg-red-50 border border-[#DC2626]/25 text-[#DC2626]'
                : 'bg-[#F5F7F4] border border-[#E2E8F0] text-[#475569]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{feedback.text}</span>
          </div>
        ) : (
          <span className="text-[11px] text-[#64748B]">
            {isChannelAdminOnly ? 'Kanal Siaran Pengurus' : 'Kanal Terbuka Warga'}
            {emergencyPriority ? ' · Prioritas Darurat Aktif' : ''}
          </span>
        )}
      </div>

      {/* Modal: Riwayat Transmisi Saluran */}
      <Modal
        open={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        title="Riwayat Transmisi Walkie-Talkie"
        subtitle="Metadata waktu & pembicara terakhir (audio bersifat langsung dan tidak direkam)."
        maxWidth="max-w-lg"
      >
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void loadSessions()}
              className="text-xs font-semibold text-[#2E765D] hover:underline"
            >
              Muat Ulang
            </button>
          </div>

          <div className="divide-y divide-[#E8EFEA] max-h-[55dvh] overflow-y-auto">
            {loadingSessions ? (
              <p className="py-8 text-center text-xs text-[#64748B]">Memuat riwayat saluran...</p>
            ) : sessions.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#64748B]">
                Belum ada riwayat transmisi walkie-talkie di grup ini.
              </p>
            ) : (
              sessions.map((s) => (
                <div key={s.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1F2937] truncate">
                      {s.speakerName}
                      {s.priority === 'emergency' ? ' · Darurat' : ''}
                    </p>
                    <p className="text-[#64748B] mt-0.5 truncate">
                      {s.channelName} · {formatRelativeTimeId(s.startedAt)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="font-semibold text-[#173C35]">
                      {s.durationMs != null ? `${Math.max(1, Math.round(s.durationMs / 1000))} dtk` : 'Aktif'}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {s.terminationReason === 'preempted_sos'
                        ? 'Diambil alih darurat'
                        : s.terminationReason === 'max_duration'
                          ? 'Batas durasi'
                          : s.terminationReason === 'disconnected'
                            ? 'Terputus'
                            : s.endedAt
                              ? 'Selesai'
                              : 'Berbicara'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Modal: Pengaturan Kanal & Audio */}
      <Modal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        title="Pengaturan Kanal & Audio"
        subtitle="Pilih grup, saluran radio, dan volume speaker Walkie-Talkie."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1.5">Grup Siaga</label>
            <select
              value={activeGroup?.id ?? ''}
              onChange={(e) => onSelectGroup(e.target.value)}
              disabled={isTransmitting}
              className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#1F2937]"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#475569] mb-1.5">Saluran Radio (Kanal)</label>
            <select
              value={selectedChannelId}
              onChange={(e) => setSelectedChannelId(e.target.value)}
              disabled={isTransmitting}
              className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#1F2937]"
            >
              {(activeGroup?.channels ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.channelCode} · {c.name} ({c.pttAdminOnly !== false ? 'Channel Pengurus' : 'Terbuka'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-[#475569] mb-1.5">
              <span>Volume Speaker</span>
              <span className="tabular-nums">{muted ? 'Bisu' : `${Math.round(volume * 100)}%`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              disabled={muted}
              aria-label="Volume speaker walkie-talkie"
              className="w-full accent-[#2E765D]"
            />
          </div>

          {canOverride && (
            <label className="flex items-center gap-2.5 min-h-[44px] px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer text-xs font-semibold text-[#1F2937]">
              <input
                type="checkbox"
                checked={emergencyPriority}
                onChange={(e) => setEmergencyPriority(e.target.checked)}
                className="accent-[#DC2626] w-4 h-4"
              />
              <ShieldAlert className="w-4 h-4 text-[#DC2626]" />
              <span>Aktifkan Prioritas Darurat (Ambil Alih Saluran)</span>
            </label>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(false)}
              className="rukunin-btn-primary w-full sm:w-auto min-h-[42px] px-5 text-sm"
            >
              Selesai
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
