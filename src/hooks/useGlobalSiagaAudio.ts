import { useCallback, useEffect, useRef, useState } from 'react';
import { useSiagaRealtime } from './useSiagaRealtime.ts';

const MAX_SEEN_PACKETS = 512;
const PLAYBACK_MAKEUP_GAIN = 1.85;

export function useGlobalSiagaAudio(tenantId: string) {
  const realtime = useSiagaRealtime(tenantId);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [receivingFrom, setReceivingFrom] = useState<string | null>(null);
  const [activeSosBanner, setActiveSosBanner] = useState<{ title: string; senderName: string } | null>(null);

  const mutedRef = useRef(audioMuted);
  mutedRef.current = audioMuted;

  const myUserIdRef = useRef<string>('');
  const localTxActiveRef = useRef<boolean>(false);
  const seenPacketIdsRef = useRef<Set<string>>(new Set());

  const rxAudioCtxRef = useRef<AudioContext | null>(null);
  const rxGainRef = useRef<GainNode | null>(null);
  const rxCompressorRef = useRef<DynamicsCompressorNode | null>(null);
  const rxNextTimeRef = useRef<number>(0);
  const rxTimerRef = useRef<number | null>(null);
  const sosAudioRef = useRef<HTMLAudioElement | null>(null);

  const ensureRxGraph = useCallback((): { ctx: AudioContext; inputNode: AudioNode } | null => {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!rxAudioCtxRef.current || rxAudioCtxRef.current.state === 'closed') {
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.value = mutedRef.current ? 0 : PLAYBACK_MAKEUP_GAIN;

      // Speech limiter/compressor boosts quiet voices clearly without digital clipping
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
    return { ctx: rxAudioCtxRef.current, inputNode: rxGainRef.current ?? rxAudioCtxRef.current.destination };
  }, []);

  const unlockAudio = useCallback(() => {
    try {
      const graph = ensureRxGraph();
      if (!graph) return;
      const { ctx } = graph;
      if (ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => {
            if (rxAudioCtxRef.current?.state === 'running') {
              setAudioUnlocked(true);
            }
          })
          .catch(() => {});
      } else if (ctx.state === 'running') {
        setAudioUnlocked(true);
      }
    } catch {
      // Ignore autoplay errors
    }
  }, [ensureRxGraph]);

  useEffect(() => {
    const onFirstGesture = () => unlockAudio();
    window.addEventListener('pointerdown', onFirstGesture, { passive: true, once: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, [unlockAudio]);

  useEffect(() => {
    if (rxGainRef.current && rxAudioCtxRef.current) {
      const target = audioMuted || localTxActiveRef.current ? 0 : PLAYBACK_MAKEUP_GAIN;
      rxGainRef.current.gain.setValueAtTime(target, rxAudioCtxRef.current.currentTime);
    }
  }, [audioMuted]);

  const playSosAlarm = useCallback(() => {
    try {
      if (sosAudioRef.current) {
        sosAudioRef.current.pause();
        sosAudioRef.current.currentTime = 0;
      }
      const audio = new Audio('/assets/sos-warning.mp3');
      audio.volume = 1.0;
      sosAudioRef.current = audio;
      void audio.play().catch(() => {});
    } catch {
      // Ignore playback error
    }
  }, []);

  useEffect(() => {
    return realtime.subscribe((envelope) => {
      if (envelope.event === 'auth.ok') {
        const uid = String(envelope.data.user_id ?? '');
        if (uid) myUserIdRef.current = uid;
        localTxActiveRef.current = false;
        return;
      }

      // Half-duplex: mute global receiver whenever local user is granted floor
      if (envelope.event === 'ptt.granted') {
        localTxActiveRef.current = true;
        if (rxGainRef.current && rxAudioCtxRef.current) {
          rxGainRef.current.gain.setValueAtTime(0, rxAudioCtxRef.current.currentTime);
        }
        return;
      }

      if (envelope.event === 'ptt.stopped' || envelope.event === 'ptt.denied') {
        const speakerId = String(envelope.data.speaker_user_id ?? '');
        if (!speakerId || !myUserIdRef.current || speakerId === myUserIdRef.current) {
          localTxActiveRef.current = false;
          if (rxGainRef.current && rxAudioCtxRef.current) {
            rxGainRef.current.gain.setValueAtTime(
              mutedRef.current ? 0 : PLAYBACK_MAKEUP_GAIN,
              rxAudioCtxRef.current.currentTime,
            );
          }
        }
        return;
      }

      if (envelope.event === 'ptt.audio_chunk') {
        const speakerUserId = String(envelope.data.speaker_user_id ?? '');
        // Never play own audio back or play while actively transmitting (half-duplex / anti-echo)
        if (localTxActiveRef.current) return;
        if (myUserIdRef.current && speakerUserId && speakerUserId === myUserIdRef.current) return;

        const packetId =
          String(envelope.data.packet_id ?? '').trim() ||
          String(envelope.event_id ?? '').trim() ||
          `${String(envelope.data.ptt_session_id ?? '')}:${String(envelope.data.channel_id ?? '')}:${speakerUserId}:${String(envelope.data.seq ?? '')}`;

        if (seenPacketIdsRef.current.has(packetId)) {
          console.info(`[Siaga Audio] Dropped duplicate packet_id=${packetId}`);
          return;
        }
        seenPacketIdsRef.current.add(packetId);
        if (seenPacketIdsRef.current.size > MAX_SEEN_PACKETS) {
          const oldest = seenPacketIdsRef.current.values().next().value;
          if (oldest) seenPacketIdsRef.current.delete(oldest);
        }

        const speakerName = String(envelope.data.speaker_name ?? 'Warga');
        const b64 = String(envelope.data.chunk ?? '');
        const mime = String(envelope.data.mime_type ?? '');
        if (!b64) return;

        setReceivingFrom(speakerName);
        if (rxTimerRef.current !== null) window.clearTimeout(rxTimerRef.current);
        rxTimerRef.current = window.setTimeout(() => setReceivingFrom(null), 1600);

        if (mutedRef.current) return;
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

            const graph = ensureRxGraph();
            if (!graph) return;
            const { ctx, inputNode } = graph;
            if (ctx.state === 'suspended') {
              void ctx
                .resume()
                .then(() => {
                  if (rxAudioCtxRef.current?.state === 'running') {
                    setAudioUnlocked(true);
                  }
                })
                .catch(() => {});
              setAudioUnlocked(false);
              rxNextTimeRef.current = 0;
              return;
            }

            const audioBuf = ctx.createBuffer(1, int16.length, sampleRate);
            const chData = audioBuf.getChannelData(0);
            for (let i = 0; i < int16.length; i += 1) {
              chData[i] = int16[i] / 32768;
            }

            const src = ctx.createBufferSource();
            src.buffer = audioBuf;
            src.connect(inputNode);

            const now = ctx.currentTime;
            if (rxNextTimeRef.current < now - 0.35 || rxNextTimeRef.current < now) {
              rxNextTimeRef.current = now + 0.03;
            }
            src.start(rxNextTimeRef.current);
            rxNextTimeRef.current += audioBuf.duration;
          } else {
            const blob = new Blob([bytes], { type: mime || 'audio/webm' });
            const url = URL.createObjectURL(blob);
            const el = new Audio(url);
            el.volume = 1.0;
            el.onended = () => URL.revokeObjectURL(url);
            el.onerror = () => URL.revokeObjectURL(url);
            void el.play().catch(() => URL.revokeObjectURL(url));
          }
        } catch {
          // Ignore malformed chunk
        }
      } else if (envelope.event === 'sos.triggered') {
        const title = String(envelope.data.title ?? 'Sinyal SOS Darurat');
        const senderName = String(envelope.data.senderName ?? 'Warga');
        setActiveSosBanner({ title, senderName });
        playSosAlarm();
        if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
          try {
            new window.Notification(`SOS DARURAT: ${title}`, {
              body: `Dilaporkan oleh ${senderName}`,
            });
          } catch {
            // Ignore notification errors
          }
        }
      } else if (envelope.event === 'chat.message') {
        if (
          typeof document !== 'undefined' &&
          document.hidden &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted'
        ) {
          try {
            new window.Notification('Pesan Baru RuangRT Siaga', {
              body: String(envelope.data.content ?? 'Ada pesan baru di grup lingkungan.'),
            });
          } catch {
            // Ignore notification errors
          }
        }
      }
    });
  }, [ensureRxGraph, playSosAlarm, realtime]);

  useEffect(() => {
    return () => {
      if (rxTimerRef.current !== null) window.clearTimeout(rxTimerRef.current);
      if (rxAudioCtxRef.current) {
        void rxAudioCtxRef.current.close().catch(() => {});
        rxAudioCtxRef.current = null;
        rxGainRef.current = null;
        rxCompressorRef.current = null;
      }
    };
  }, []);

  return {
    realtime,
    audioMuted,
    setAudioMuted,
    audioUnlocked,
    unlockAudio,
    receivingFrom,
    activeSosBanner,
    dismissSosBanner: () => setActiveSosBanner(null),
  };
}
