import jsQR from 'jsqr';
import { normalizeStaticQris, type ParsedQrisInfo } from './qris.ts';

export interface DecodedQrisImageResult {
  payload: string;
  info: ParsedQrisInfo;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal membaca gambar QRIS.'));
    img.src = src;
  });
}

function scanCanvasRegion(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  maxDim: number,
  boostContrast: boolean,
): string | null {
  const scale = Math.min(1, maxDim / Math.max(sw, sh, 1));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  if (boostContrast) {
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = lum > 145 ? 255 : 0;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
  }

  const decoded = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
  return decoded?.data?.trim() || null;
}

/**
 * Decodes an Indonesian EMVCo QRIS payload from an uploaded image File or image URL/data URL.
 * Runs native BarcodeDetector when available plus multi-pass jsQR (full, scaled, center crop,
 * lower-center poster crop, and high-contrast pass) so standee/DANA/GoPay posters decode reliably.
 */
export async function decodeQrisFromImageSource(
  source: File | string,
): Promise<DecodedQrisImageResult | null> {
  const objectUrl = typeof source === 'string' ? null : URL.createObjectURL(source);
  try {
    const img = await loadImageElement(objectUrl ?? (source as string));
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return null;

    // Pass 0: Browser native BarcodeDetector fast path (Chrome / Edge / Android WebView)
    const DetectorCtor = (globalThis as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
    if (typeof DetectorCtor === 'function') {
      try {
        const detector = new DetectorCtor({ formats: ['qr_code'] });
        const hits = await detector.detect(img);
        for (const hit of hits) {
          if (hit.rawValue) {
            const normalized = normalizeStaticQris(hit.rawValue);
            if (normalized) return normalized;
          }
        }
      } catch {
        // Fall through to jsQR
      }
    }

    // Multi-pass jsQR strategy handles clean QR screenshots, DANA/GoPay posters, and photographed prints
    const passes: Array<[number, number, number, number, number, boolean]> = [
      [0, 0, iw, ih, 1200, false],
      [0, 0, iw, ih, 720, false],
      [iw * 0.1, ih * 0.15, iw * 0.8, ih * 0.72, 1000, false],
      [iw * 0.12, ih * 0.22, iw * 0.76, ih * 0.65, 900, false],
      [0, 0, iw, ih, 1000, true],
      [iw * 0.1, ih * 0.15, iw * 0.8, ih * 0.72, 900, true],
    ];

    for (const [sx, sy, sw, sh, maxDim, contrast] of passes) {
      const candidate = scanCanvasRegion(img, sx, sy, sw, sh, maxDim, contrast);
      if (candidate) {
        const normalized = normalizeStaticQris(candidate);
        if (normalized) return normalized;
      }
    }

    return null;
  } catch {
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
