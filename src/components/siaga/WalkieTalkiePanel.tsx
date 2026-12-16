import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Mic,
  MicOff,
  Radio,
  ShieldAlert,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiJson } from '../../lib/firebase.ts';
import type { SiagaConnectionState } from '../../hooks/useSiagaRealtime.ts';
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
  activeFloors: SiagaActiveFloor[];
  sendWsEvent: (event: string, data?: Record<string, unknown>) => boolean;
  subscribe: (handler: (envelope: SiagaWsEnvelope) => void) => () => void;
  disableIncomingPlayback?: boolean;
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

export const WalkieTalkiePanel: React.FC<WalkieTalkiePanelProps> = ({
  groups,
  selectedGroupId,
  onSelectGroup,
  currentUserId,
  userRole,
  connectionState,
  activeFloors,
  sendWsEvent,
  subscribe,
  disableIncomingPlayback = false,
}) => {
  const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;
  const [selectedChannelId, setSelectedChannelId] = useState<string>(
    activeGroup?.channels[0]?.id ?? '',
  );
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [emergencyPriority, setEmergencyPriority] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [isTransmitting, setIsTransmitting] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [sessions, setSessions] = useState<PttSessionRecord[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [receivingAudioFrom, setReceivingAudioFrom] = useState<string | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const pcmPendingRef = useRef<number[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const seqRef = useRef<number>(0);
  const mutedRef = useRef(muted);
  const volumeRef = useRef(volume);
  const transmittingRef = useRef(false);
  const selectedChannelRef = useRef(selectedChannelId);
  const audioQueueRef = useRef<Array<{ blob: Blob }>>([]);
  const isPlayingQueueRef = useRef(false);
  const rxAudioCtxRef = useRef<AudioContext | null>(null);
  const rxGainRef = useRef<GainNode | null>(null);
  const rxNextTimeRef = useRef<number>(0);
  const rxTimeoutRef = useRef<number | null>(null);

  mutedRef.current = muted;
  volumeRef.current = volume;
  selectedChannelRef.current = selectedChannelId;

  useEffect(() => {
    if (rxGainRef.current && rxAudioCtxRef.current) {
      rxGainRef.current.gain.setValueAtTime(muted ? 0 : volume, rxAudioCtxRef.current.currentTime);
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

  const currentFloor = activeFloors.find((f) => f.channelId === selectedChannelId) ?? null;
  const isSomeoneElseSpeaking =
    Boolean(currentFloor) && currentFloor?.speakerUserId !== currentUserId;
  const isMeSpeakingFloor =
    Boolean(currentFloor) && currentFloor?.speakerUserId === currentUserId;

  const myMembership = activeGroup?.myMembership ?? null;
  const canPtt =
    userRole === 'rt_chair' ||
    (myMembership ? myMembership.canPtt && !myMembership.isMutedByAdmin && myMembership.groupRole !== 'listener_only' : true);
  const canOverride =
    userRole === 'rt_chair' ||
    Boolean(myMembership?.canOverridePtt) ||
    myMembership?.groupRole === 'group_admin' ||
    myMembership?.groupRole === 'coordinator';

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

  const stopTransmit = useCallback(() => {
    if (!transmittingRef.current && !isRequesting) return;
    transmittingRef.current = false;
    setIsTransmitting(false);
    setIsRequesting(false);
    stopLocalAudioCapture();
    playRadioChirp('end');

    const chId = selectedChannelRef.current;
    if (chId) {
      const sent = sendWsEvent('ptt.stopped', { channel_id: chId });
      if (!sent) {
        void apiJson('/api/v1/siaga/ptt/floor/release', {
          method: 'POST',
          body: JSON.stringify({ channelId: chId }),
        }).catch(() => {});
      }
    }
  }, [isRequesting, sendWsEvent, stopLocalAudioCapture]);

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
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (!transmittingRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;

        // Voice level meter & 16kHz PCM mono streamer via Web Audio API (cross-browser continuous playback)
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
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
          if (!transmittingRef.current || samples.length === 0) return;
          const int16 = new Int16Array(samples.length);
          for (let i = 0; i < samples.length; i += 1) {
            const clamped = Math.max(-1, Math.min(1, samples[i]));
            int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
          }
          const bytes = new Uint8Array(int16.buffer);
          let binary = '';
          for (let i = 0; i < bytes.length; i += 1) {
            binary += String.fromCharCode(bytes[i]);
          }
          const base64 = window.btoa(binary);
          seqRef.current += 1;
          sendWsEvent('ptt.audio_chunk', {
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
        setFeedback({
          kind: 'error',
          text: 'Izin mikrofon ditolak atau tidak tersedia. Hak bicara aktif tanpa audio.',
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

  // Listen to WS PTT events
  useEffect(() => {
    return subscribe((envelope) => {
      if (envelope.event === 'ptt.granted') {
        const chId = String(envelope.data.channel_id ?? '');
        if (chId === selectedChannelRef.current) {
          setIsRequesting(false);
          transmittingRef.current = true;
          setIsTransmitting(true);
          setFeedback(null);
          playRadioChirp('start');
          void startLocalAudioCapture(chId);
        }
      } else if (envelope.event === 'ptt.denied') {
        setIsRequesting(false);
        transmittingRef.current = false;
        setIsTransmitting(false);
        stopLocalAudioCapture();
        playRadioChirp('error');
        const reason = String(envelope.data.reason ?? '');
        const speaker = envelope.data.current_speaker_name
          ? String(envelope.data.current_speaker_name)
          : 'anggota lain';
        setFeedback({
          kind: 'error',
          text:
            reason === 'CHANNEL_BUSY'
              ? `Saluran sedang digunakan oleh ${speaker}. Tunggu hingga selesai.`
              : reason === 'PTT_MUTED_OR_FORBIDDEN'
                ? 'Akun Anda sedang dibatasi untuk berbicara di grup ini.'
                : 'Gagal mengambil hak bicara saluran.',
        });
      } else if (envelope.event === 'ptt.stopped') {
        const chId = String(envelope.data.channel_id ?? '');
        const speakerId = String(envelope.data.speaker_user_id ?? '');
        if (chId === selectedChannelRef.current && speakerId === currentUserId && transmittingRef.current) {
          transmittingRef.current = false;
          setIsTransmitting(false);
          stopLocalAudioCapture();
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
              gain.gain.value = mutedRef.current ? 0 : volumeRef.current;
              gain.connect(ctx.destination);
              rxAudioCtxRef.current = ctx;
              rxGainRef.current = gain;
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
            if (rxNextTimeRef.current < now - 0.5 || rxNextTimeRef.current < now) {
              rxNextTimeRef.current = now + 0.04;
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
  }, [currentUserId, loadSessions, playNextQueuedChunk, startLocalAudioCapture, stopLocalAudioCapture, subscribe]);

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

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rxTimeoutRef.current !== null) window.clearTimeout(rxTimeoutRef.current);
      if (rxAudioCtxRef.current) {
        void rxAudioCtxRef.current.close().catch(() => {});
        rxAudioCtxRef.current = null;
        rxGainRef.current = null;
      }
      stopLocalAudioCapture();
    };
  }, [stopLocalAudioCapture]);

  const startTransmit = useCallback(() => {
    if (!activeGroup || !selectedChannelId || isTransmitting || isRequesting) return;
    if (!canPtt) {
      setFeedback({ kind: 'error', text: 'Izin bicara PTT tidak aktif pada grup ini.' });
      return;
    }
    if (connectionState !== 'connected') {
      setFeedback({
        kind: 'error',
        text: 'Koneksi WebSocket sedang offline. PTT web membutuhkan koneksi internet aktif.',
      });
      return;
    }

    setFeedback(null);
    setIsRequesting(true);
    const sent = sendWsEvent('ptt.request', {
      group_id: activeGroup.id,
      channel_id: selectedChannelId,
      priority: emergencyPriority && canOverride ? 'emergency' : 'normal',
      client_session_id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}`,
    });

    if (!sent) {
      setIsRequesting(false);
      setFeedback({ kind: 'error', text: 'Saluran real-time belum tersambung.' });
    }
  }, [
    activeGroup,
    canOverride,
    canPtt,
    connectionState,
    emergencyPriority,
    isRequesting,
    isTransmitting,
    selectedChannelId,
    sendWsEvent,
  ]);

  // Spacebar Push-to-Talk support when focus is not in an input/textarea
  useEffect(() => {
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
  }, [startTransmit, stopTransmit]);

  const activeChannel = activeGroup?.channels.find((c) => c.id === selectedChannelId) ?? null;

  return (
    <div className="space-y-6">
      {/* Selector & Audio Controls Bar */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Grup Siaga</label>
              <select
                value={activeGroup?.id ?? ''}
                onChange={(e) => onSelectGroup(e.target.value)}
                disabled={isTransmitting}
                className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#1F2937] focus:outline-none focus:border-[#2E765D]"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Saluran Radio (Kanal)</label>
              <select
                value={selectedChannelId}
                onChange={(e) => setSelectedChannelId(e.target.value)}
                disabled={isTransmitting}
                className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#1F2937] focus:outline-none focus:border-[#2E765D]"
              >
                {(activeGroup?.channels ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.channelCode} · {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 lg:pt-5">
            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              className={`min-h-[42px] px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                muted
                  ? 'border-[#DC2626]/40 bg-red-50 text-[#DC2626]'
                  : 'border-[#E2E8F0] bg-white text-[#1F2937] hover:bg-[#F5F7F4]'
              }`}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{muted ? 'Speaker Bisu' : 'Speaker Aktif'}</span>
            </button>

            <div className="flex items-center gap-2 min-w-[130px]">
              <span className="text-xs text-[#64748B] whitespace-nowrap">Vol</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                disabled={muted}
                aria-label="Volume speaker walkie-talkie"
                className="w-24 accent-[#2E765D]"
              />
            </div>

            {canOverride && (
              <label className="inline-flex items-center gap-2 min-h-[42px] px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer text-xs font-medium text-[#1F2937] whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={emergencyPriority}
                  onChange={(e) => setEmergencyPriority(e.target.checked)}
                  className="accent-[#DC2626] w-4 h-4"
                />
                <ShieldAlert className="w-3.5 h-3.5 text-[#DC2626]" />
                <span>Prioritas Darurat</span>
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Main Walkie-Talkie Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-6 flex flex-col items-center text-center">
          {/* Channel Status Header */}
          <div className="w-full flex items-center justify-between gap-2 pb-4 border-b border-[#F1F5F9] text-xs">
            <div className="inline-flex items-center gap-2 text-[#173C35] font-semibold">
              <Radio className="w-4 h-4 text-[#2E765D]" />
              <span>{activeChannel ? `${activeChannel.channelCode} — ${activeChannel.name}` : 'Pilih Kanal'}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 font-medium">
              {connectionState === 'connected' ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-[#2E765D]" />
                  <span className="text-[#2E765D]">Online Real-time</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-[#DC2626]" />
                  <span className="text-[#DC2626]">
                    {connectionState === 'connecting' ? 'Menyambungkan...' : 'Offline'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Active Speaker / Idle Readout */}
          <div className="w-full mt-5 rounded-xl bg-[#F5F7F4] border border-[#E2E8F0] p-4 min-h-[84px] flex flex-col items-center justify-center">
            {isTransmitting || isMeSpeakingFloor ? (
              <>
                <p className="text-xs font-semibold text-[#DC2626] uppercase tracking-wider">
                  TRANSMISI AKTIF (TX) · BISA DIDENGAR GRUP
                </p>
                <p className="mt-1 text-base font-bold text-[#173C35]">
                  Anda sedang berbicara {emergencyPriority ? '(Prioritas Darurat)' : ''}
                </p>
                <p className="mt-1 text-xs text-[#475569] tabular-nums">
                  Sisa durasi saluran: <span className="font-semibold text-[#173C35]">{remainingSec} dtk</span>
                </p>
              </>
            ) : isSomeoneElseSpeaking && currentFloor ? (
              <>
                <p className="text-xs font-semibold text-[#2E765D] uppercase tracking-wider">
                  MENERIMA SUARA (RX){receivingAudioFrom ? ' · AUDIO MASUK' : ''}
                </p>
                <p className="mt-1 text-base font-bold text-[#173C35]">
                  {currentFloor.speakerName} sedang berbicara
                </p>
                <p className="mt-1 text-xs text-[#475569] tabular-nums">
                  Sisa slot bicara: {remainingSec} dtk
                  {currentFloor.priority === 'emergency' ? ' · Prioritas Darurat' : ''}
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-medium text-[#64748B]">SALURAN SIAP (STANDBY)</p>
                <p className="mt-1 text-sm font-semibold text-[#173C35]">
                  Tidak ada yang berbicara saat ini
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Maks. {activeGroup?.pttMaxDurationSec ?? 30} detik per transmisi · Tahan tombol atau tekan Spasi
                </p>
              </>
            )}
          </div>

          {/* Tactile Circular PTT Hold Button */}
          <div className="my-7 flex flex-col items-center">
            <div className="relative flex items-center justify-center">
              {isTransmitting && (
                <span
                  aria-hidden="true"
                  className="absolute inset-[-12px] rounded-full border-4 border-[#DC2626]/30 animate-ping"
                />
              )}
              {isSomeoneElseSpeaking && !isTransmitting && (
                <span
                  aria-hidden="true"
                  className="absolute inset-[-10px] rounded-full border-4 border-[#2E765D]/35 animate-pulse"
                />
              )}
              <button
                type="button"
                disabled={!canPtt || connectionState !== 'connected'}
                onMouseDown={startTransmit}
                onMouseUp={stopTransmit}
                onMouseLeave={() => {
                  if (isTransmitting || isRequesting) stopTransmit();
                }}
                onTouchStart={(e) => {
                  e.preventDefault();
                  startTransmit();
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  stopTransmit();
                }}
                onTouchCancel={stopTransmit}
                aria-label="Tekan dan tahan untuk berbicara di Walkie-Talkie"
                className={`relative z-10 select-none w-48 h-48 rounded-full flex flex-col items-center justify-center gap-2 transition-all border-4 focus:outline-none ${
                  !canPtt || connectionState !== 'connected'
                    ? 'bg-[#E2E8F0] border-[#CBD5E1] text-[#64748B] cursor-not-allowed ring-8 ring-[#F1F5F9]'
                    : isTransmitting
                      ? 'bg-[#DC2626] border-white text-white scale-95 shadow-xl ring-8 ring-[#FECACA]'
                      : isSomeoneElseSpeaking && !(emergencyPriority && canOverride)
                        ? 'bg-[#F8FAFC] border-[#CBD5E1] text-[#64748B] ring-8 ring-[#F1F5F9]'
                        : 'bg-[#173C35] hover:bg-[#1f5148] active:scale-95 border-[#A7F3D0] text-white shadow-lg ring-8 ring-[#2E765D]/15 cursor-pointer'
                }`}
              >
                {canPtt ? (
                  <Mic className="w-10 h-10" />
                ) : (
                  <MicOff className="w-10 h-10" />
                )}
                <span className="text-sm font-bold tracking-wide">
                  {isRequesting
                    ? 'MEMINTA...'
                    : isTransmitting
                      ? 'LEPAS SELESAI'
                      : 'TAHAN BICARA'}
                </span>
                <span className="text-[11px] opacity-80">
                  {isTransmitting ? `${remainingSec} dtk` : 'PTT / Spasi'}
                </span>
              </button>
            </div>

            {/* Real Microphone Signal Meter */}
            <div className="mt-5 w-56">
              <div className="flex items-center justify-between text-[11px] text-[#64748B] mb-1">
                <span>Level Mikrofon</span>
                <span className="tabular-nums">{isTransmitting ? `${micLevel}%` : 'Siaga'}</span>
              </div>
              <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    isTransmitting ? 'bg-[#2E765D]' : 'bg-[#CBD5E1]'
                  }`}
                  style={{ width: `${isTransmitting ? Math.max(8, micLevel) : 0}%` }}
                />
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={`w-full rounded-lg px-3.5 py-2.5 text-xs flex items-center gap-2 text-left ${
                feedback.kind === 'error'
                  ? 'bg-red-50 border border-[#DC2626]/25 text-[#DC2626]'
                  : 'bg-[#F5F7F4] border border-[#E2E8F0] text-[#475569]'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          <p className="mt-4 text-[11px] text-[#64748B] leading-relaxed">
            Audio walkie-talkie disiarkan secara real-time (efemeral) dan tidak direkam permanen demi privasi warga.
            Mode Wi-Fi Direct tanpa internet tersedia di aplikasi Android Rukunin Siaga.
          </p>
        </div>

        {/* Recent PTT Session Metadata */}
        <div className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
            <div>
              <h2 className="text-sm font-semibold text-[#173C35]">Riwayat Transmisi Saluran</h2>
              <p className="text-xs text-[#64748B]">Metadata waktu & pembicara terakhir (tanpa rekaman audio).</p>
            </div>
            <button
              type="button"
              onClick={() => void loadSessions()}
              className="text-xs font-medium text-[#2E765D] hover:underline whitespace-nowrap"
            >
              Muat Ulang
            </button>
          </div>

          <div className="mt-3 flex-1 overflow-y-auto max-h-[420px] divide-y divide-[#F1F5F9]">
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
                    <p className="font-medium text-[#173C35]">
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
      </div>
    </div>
  );
};
