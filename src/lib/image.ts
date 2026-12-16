import { apiJson } from './firebase.ts';

/**
 * Compresses an uploaded image file client-side into a base64 Data URL
 * while preserving readability for QR codes and transfer receipts.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options: { maxDim?: number; quality?: number; preferPng?: boolean } = {},
): Promise<string> {
  const { maxDim = 960, quality = 0.78, preferPng = false } = options;

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Format gambar tidak didukung.'));
    image.src = rawDataUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  // Fill white background so transparent PNG QR codes stay crisp and scannable
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  if (preferPng) {
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= 650_000) return pngUrl;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses an uploaded image file and uploads it to the server
 * so it becomes a reusable image URL link (/uploads/...).
 */
export async function uploadImageAndGetUrl(
  file: File,
  options: { maxDim?: number; quality?: number; preferPng?: boolean; folder?: string } = {},
): Promise<string> {
  const dataUrl = await compressImageFileToDataUrl(file, options);
  const res = await apiJson<{ url: string }>('/api/v1/uploads/image', {
    method: 'POST',
    body: JSON.stringify({
      dataUrl,
      folder: options.folder ?? 'general',
    }),
  });
  return res.url;
}
