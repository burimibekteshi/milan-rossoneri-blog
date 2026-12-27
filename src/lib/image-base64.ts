export interface CompressedBase64Result {
  dataUrl: string;
  width: number;
  height: number;
  byteSize: number;
  mimeType: string;
}

/**
 * Compresses a browser File into an optimized WebP (or JPEG fallback) Base64
 * Data URI suitable for storage inside Firebase Firestore's 1 MiB document
 * limit on the Spark free tier.
 */
export async function compressFileToBase64(
  file: File,
  options: { maxWidth?: number; maxBytes?: number; quality?: number } = {}
): Promise<CompressedBase64Result> {
  const maxWidth = options.maxWidth ?? 1200;
  const maxBytes = options.maxBytes ?? 190 * 1024; // ~190 KB safe per image in Firestore
  let quality = options.quality ?? 0.82;

  const bitmap = await loadImageFromFile(file);
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

  let mimeType = 'image/webp';
  let dataUrl = canvas.toDataURL(mimeType, quality);

  // Fallback to JPEG if browser lacks WebP canvas encoding
  if (!dataUrl.startsWith('data:image/webp')) {
    mimeType = 'image/jpeg';
    dataUrl = canvas.toDataURL(mimeType, quality);
  }

  // Iteratively step down quality until under maxBytes
  while (estimateDataUrlBytes(dataUrl) > maxBytes && quality > 0.42) {
    quality = Number((quality - 0.08).toFixed(2));
    dataUrl = canvas.toDataURL(mimeType, quality);
  }

  return {
    dataUrl,
    width: targetWidth,
    height: targetHeight,
    byteSize: estimateDataUrlBytes(dataUrl),
    mimeType,
  };
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return dataUrl.length;
  const base64Length = dataUrl.length - comma - 1;
  return Math.ceil((base64Length * 3) / 4);
}

export function formatKilobytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
