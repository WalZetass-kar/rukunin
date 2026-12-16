import { useCallback, useEffect, useRef, useState } from 'react';
import { useSiagaRealtime } from './useSiagaRealtime.ts';

export function useGlobalSiagaAudio(tenantId: string) {
  const realtime = useSiagaRealtime(tenantId);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [receivingFrom, setReceivingFrom] = useState<string | null>(null);
  const [activeSosBanner, setActiveSosBanner] = useState<{ title: string; senderName: string } | null>(null);

  const mutedRef = useRef(audioMuted);
  mutedRef.current = audioMuted;

  const rxAudioCtxRef = useRef<AudioContext | null>(null);
  const rxGainRef = useRef<GainNode | null>(null);
  const rxNextTimeRef = useRef<number>(0);
  const rxTimerRef = useRef<number | null>(null);
  const sosAudioRef = useRef<HTMLAudioElement | null>(null);

  const unlockAudio = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!rxAudioCtxRef.current || rxAudioCtxRef.current.state === 'closed') {
          const ctx = new AudioCtx();
          const gain = ctx.createGain();
          gain.gain.value = mutedRef.current ? 0 : 0.9;
          gain.connect(ctx.destination);
          rxAudioCtxRef.current = ctx;
          rxGainRef.current = gain;
        }
        if (rxAudioCtxRef.current.state === 'suspended') {
          void rxAudioCtxRef.current
            .resume()
            .then(() => {
              if (rxAudioCtxRef.current?.state === 'running') {
                setAudioUnlocked(true);
              }
            })
            .catch(() => {});
        } else if (rxAudioCtxRef.current.state === 'running') {
          setAudioUnlocked(true);
        }
      }
    } catch {
      // Ignore autoplay errors
    }
  }, []);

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
      rxGainRef.current.gain.setValueAtTime(audioMuted ? 0 : 0.9, rxAudioCtxRef.current.currentTime);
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
      if (envelope.event === 'ptt.audio_chunk') {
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

            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;
            if (!rxAudioCtxRef.current || rxAudioCtxRef.current.state === 'closed') {
              const ctx = new AudioCtx();
              const gain = ctx.createGain();
              gain.gain.value = mutedRef.current ? 0 : 0.9;
              gain.connect(ctx.destination);
              rxAudioCtxRef.current = ctx;
              rxGainRef.current = gain;
              rxNextTimeRef.current = 0;
            }
            const ctx = rxAudioCtxRef.current;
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
            src.connect(rxGainRef.current ?? ctx.destination);

            const now = ctx.currentTime;
            if (rxNextTimeRef.current < now - 0.5 || rxNextTimeRef.current < now) {
              rxNextTimeRef.current = now + 0.04;
            }
            src.start(rxNextTimeRef.current);
            rxNextTimeRef.current += audioBuf.duration;
          } else {
            const blob = new Blob([bytes], { type: mime || 'audio/webm' });
            const url = URL.createObjectURL(blob);
            const el = new Audio(url);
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
            new window.Notification('Pesan Baru Rukunin Siaga', {
              body: 'Ada pesan baru di grup koordinasi warga.',
            });
          } catch {
            // Ignore
          }
        }
      }
    });
  }, [realtime.subscribe, playSosAlarm]);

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
