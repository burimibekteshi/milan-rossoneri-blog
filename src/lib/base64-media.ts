import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { MediaImage } from '../types/content';

const GENERATED_DIR = path.resolve(process.cwd(), 'public', 'media', 'generated');

const MIME_TO_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/avif': 'avif',
  'image/gif': 'gif',
};

/**
 * Materializes a Firestore-stored Base64 Data URI into a real static file in
 * `public/media/generated/` during `astro build` so search engines, Google Images,
 * OpenGraph crawlers, and Core Web Vitals receive fast, cacheable HTTPS image URLs
 * instead of inline base64 strings.
 */
export function resolveBuildTimeImage(
  image: MediaImage,
  seoSlugPrefix: string
): MediaImage {
  const src = image.dataUrl?.trim() || '';
  if (!src.startsWith('data:image/')) {
    return image;
  }

  const match = src.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    return image;
  }

  const mime = match[1].toLowerCase();
  const ext = MIME_TO_EXT[mime] || 'webp';
  const rawBase64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(rawBase64, 'base64');
  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 10);
  const safeSlug = seoSlugPrefix
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'media';

  const fileName = `${safeSlug}-${hash}.${ext}`;
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const targetPath = path.join(GENERATED_DIR, fileName);

  if (!fs.existsSync(targetPath)) {
    fs.writeFileSync(targetPath, buffer);
  }

  return {
    ...image,
    dataUrl: `/media/generated/${fileName}`,
  };
}

/**
 * Returns an OpenGraph-safe JPEG/WebP path. For built-in WebP assets that also
 * have a companion `.jpg` in `public/media/`, returns `.jpg` for maximum
 * compatibility across WhatsApp, X/Twitter, and older social scrapers.
 */
export function resolveSocialImageUrl(imagePath: string, siteUrl: string): string {
  const base = siteUrl.replace(/\/+$/, '');
  if (!imagePath) {
    return `${base}/media/san-siro-twilight-milan.jpg`;
  }
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  if (imagePath.startsWith('data:')) {
    return `${base}/media/san-siro-twilight-milan.jpg`;
  }
  if (imagePath.endsWith('.webp') && imagePath.startsWith('/media/') && !imagePath.startsWith('/media/generated/')) {
    const jpgCandidate = imagePath.replace(/\.webp$/, '.jpg');
    const diskPath = path.resolve(process.cwd(), 'public', jpgCandidate.replace(/^\//, ''));
    if (fs.existsSync(diskPath)) {
      return `${base}${jpgCandidate}`;
    }
  }
  const normalized = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${base}${normalized}`;
}
