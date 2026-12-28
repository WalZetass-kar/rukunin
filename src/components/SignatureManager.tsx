import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, Save, Trash2, Upload } from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { uploadImageAndGetUrl } from '../lib/image.ts';
import { FloatingToast, Modal } from './UIPrimitives.tsx';

/**
 * Reusable Signature Canvas + Upload Card available for ALL roles
 * (Ketua RT, Bendahara, Staf, Warga, Super Admin).
 * Always saves signatures as image links (/uploads/signatures/...), never raw base64 in DB.
 */
export const SignaturePadCard: React.FC<{
  compact?: boolean;
  onSaved?: (signatureUrl: string | null) => void;
}> = ({ compact = false, onSaved }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [savedUrl, setSavedUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const loadSignature = useCallback(async () => {
    try {
      const res = await apiJson<{ signatureUrl: string | null }>('/api/v1/profile/signature');
      setSavedUrl(res.signatureUrl ?? null);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadSignature();
  }, [loadSignature]);

  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 560;
    const height = 200;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#0B1A15';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    setHasStrokes(false);
  }, []);

  useEffect(() => {
    if (mode === 'draw') {
      initCanvas();
    }
  }, [mode, initCanvas]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = 560 / rect.width;
    const scaleY = 200 / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
    setHasStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleSaveDrawing = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokes) {
      setToast({ msg: 'Silakan goreskan tanda tangan di kotak terlebih dahulu.', tone: 'error' });
      return;
    }
    setBusy(true);
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const res = await apiJson<{ signatureUrl: string }>('/api/v1/profile/signature', {
        method: 'PUT',
        body: JSON.stringify({ dataUrl }),
      });
      setSavedUrl(res.signatureUrl);
      onSaved?.(res.signatureUrl);
      setToast({ msg: 'Tanda tangan berhasil disimpan dan otomatis dipakai di surat resmi!', tone: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Gagal menyimpan tanda tangan.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFile = async (file: File) => {
    setBusy(true);
    try {
      const uploadedUrl = await uploadImageAndGetUrl(file, {
        folder: 'signatures',
        maxDim: 800,
        preferPng: true,
      });
      const res = await apiJson<{ signatureUrl: string }>('/api/v1/profile/signature', {
        method: 'PUT',
        body: JSON.stringify({ signatureUrl: uploadedUrl }),
      });
      setSavedUrl(res.signatureUrl);
      onSaved?.(res.signatureUrl);
      setToast({ msg: 'Foto tanda tangan berhasil diunggah sebagai tautan gambar!', tone: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Gagal mengunggah tanda tangan.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await apiJson('/api/v1/profile/signature', { method: 'DELETE' });
      setSavedUrl(null);
      onSaved?.(null);
      setToast({ msg: 'Tanda tangan dihapus.', tone: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Gagal menghapus tanda tangan.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={compact ? 'space-y-3.5' : 'rukunin-card-info rounded-2xl border bg-white p-5 sm:p-6 space-y-4'}>
      <FloatingToast
        message={toast?.msg ?? null}
        tone={toast?.tone ?? 'success'}
        onClose={() => setToast(null)}
      />

      {!compact && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-[#D6F7E8] text-[#0E3B2E] flex items-center justify-center shrink-0">
              <PenTool className="w-4 h-4 text-[#2E7D5B]" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#173C35]">Tanda Tangan Digital Saya</h2>
              <p className="text-xs text-[#52605A] mt-0.5">
                Buat langsung dengan jari/mouse atau unggah foto tanda tangan bila belum memiliki tanda tangan elektronik.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Current Saved Signature Preview */}
      {savedUrl && (
        <div className="rukunin-panel-swap rounded-xl border border-[#CFEBD9] bg-[#F2FAF6] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="rukunin-sig-canvas h-14 w-36 rounded-lg border border-[#DCE6E1] bg-white p-1.5 flex items-center justify-center shrink-0">
              <img
                src={savedUrl}
                alt="Tanda tangan tersimpan"
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0E3B2E]">Tanda Tangan Tersimpan</p>
              <p className="text-[11px] text-[#52605A] truncate">Otomatis dipakai saat menandatangani surat.</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-[#DC2626]/30 text-xs font-semibold text-[#DC2626] hover:bg-red-50 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus</span>
          </button>
        </div>
      )}

      {/* Mode Switcher */}
      <div className="inline-flex p-1 rounded-xl bg-[#E8F1EE] border border-[#CFEBD9] gap-1">
        <button
          type="button"
          onClick={() => setMode('draw')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            mode === 'draw' ? 'bg-[#0E3B2E] text-white' : 'text-[#174D38]'
          }`}
        >
          Gambar Langsung
        </button>
        <button
          type="button"
          onClick={() => setMode('upload')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            mode === 'upload' ? 'bg-[#0E3B2E] text-white' : 'text-[#174D38]'
          }`}
        >
          Unggah Foto TTD
        </button>
      </div>

      {mode === 'draw' ? (
        <div key="sig-draw" className="rukunin-panel-swap space-y-2.5">
          <div className="rukunin-sig-canvas rounded-xl border-2 border-dashed border-[#A7D9C1] hover:border-[#2E7D5B] bg-white overflow-hidden transition-colors duration-200">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="rukunin-sig-canvas w-full h-[160px] sm:h-[180px] touch-none cursor-crosshair block bg-white"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={initCanvas}
              className="rukunin-btn-outline min-h-[38px] px-3.5 text-xs"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Bersihkan Kanvas</span>
            </button>
            <button
              type="button"
              disabled={busy || !hasStrokes}
              onClick={() => void handleSaveDrawing()}
              className="rukunin-btn-primary min-h-[38px] px-4 text-xs disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{busy ? 'Menyimpan...' : 'Simpan Tanda Tangan'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div key="sig-upload" className="rukunin-panel-swap rounded-xl border-2 border-dashed border-[#A7D9C1] hover:border-[#2E7D5B] bg-[#F7FAF8] p-5 text-center space-y-3 transition-colors duration-200">
          <p className="text-xs text-[#52605A]">
            Unggah foto tanda tangan di kertas putih polos (PNG/JPG). Gambar otomatis disimpan sebagai tautan ringan.
          </p>
          <label className="rukunin-btn-primary min-h-[40px] px-4 text-xs cursor-pointer inline-flex">
            <Upload className="w-4 h-4" />
            <span>{busy ? 'Mengunggah...' : 'Pilih Foto Tanda Tangan'}</span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadFile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      )}
    </div>
  );
};

export const SignatureModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSaved?: (url: string | null) => void;
}> = ({ open, onClose, onSaved }) => (
  <Modal
    open={open}
    title="Tanda Tangan Digital Saya"
    subtitle="Goreskan langsung dengan jari/mouse atau unggah foto tanda tangan. Tersedia untuk seluruh role akun."
    onClose={onClose}
  >
    <SignaturePadCard
      compact
      onSaved={(url) => {
        onSaved?.(url);
      }}
    />
  </Modal>
);
