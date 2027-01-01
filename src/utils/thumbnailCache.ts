// Concurrency-limited, offscreen-downscaled thumbnail cache so multi-megabyte CMS assets
// (e.g. 5MB-16MB photos) never freeze the browser main thread or exhaust GPU memory.
// Optionally auto-trims uniform outer letterbox/pillarbox borders baked into images.

const MAX_CACHE_ENTRIES = 200;
const MAX_CONCURRENT_LOADS = 2;
const FETCH_TIMEOUT_MS = 15000;

export interface ThumbnailInfo {
  url: string;
  aspectRatio?: number;
  trimmed?: boolean;
}

export interface ThumbnailOptions {
  autoTrim?: boolean;
}

interface NormalizedCrop {
  x: number;
  y: number;
  w: number;
  h: number;
  trimmed: boolean;
}

const thumbCache = new Map<string, ThumbnailInfo>();
const inFlight = new Map<string, Promise<ThumbnailInfo>>();

interface QueueTask {
  run: () => void;
}

const taskQueue: QueueTask[] = [];
let activeLoads = 0;

function pumpQueue() {
  while (activeLoads < MAX_CONCURRENT_LOADS && taskQueue.length > 0) {
    const task = taskQueue.shift();
    if (!task) break;
    activeLoads++;
    task.run();
  }
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    taskQueue.push({
      run: () => {
        fn()
          .then(resolve, reject)
          .finally(() => {
            activeLoads = Math.max(0, activeLoads - 1);
            pumpQueue();
          });
      },
    });
    pumpQueue();
  });
}

export function isVideoAssetUrl(url: string): boolean {
  if (!url) return false;
  return /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(url.trim());
}

/**
 * Samples a small version of the bitmap to detect uniform outer letterbox/pillarbox
 * padding (e.g. pure black or solid-color canvas borders baked inside uploaded images).
 * Only trims opposite-edge pairs symmetrically so real artwork edge gradients are untouched.
 */
function detectSymmetricBorderCrop(bitmap: ImageBitmap): NormalizedCrop {
  const full: NormalizedCrop = { x: 0, y: 0, w: 1, h: 1, trimmed: false };
  const sampleMax = 240;
  const scale = Math.min(1, sampleMax / Math.max(bitmap.width, bitmap.height));
  const sw = Math.max(8, Math.round(bitmap.width * scale));
  const sh = Math.max(8, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return full;

  ctx.drawImage(bitmap, 0, 0, sw, sh);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, sw, sh).data;
  } catch {
    return full;
  }

  const getPixel = (x: number, y: number): [number, number, number, number] => {
    const idx = (y * sw + x) * 4;
    return [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]];
  };

  // Sample border reference color from all 4 corners
  const corners = [
    getPixel(0, 0),
    getPixel(sw - 1, 0),
    getPixel(0, sh - 1),
    getPixel(sw - 1, sh - 1),
  ];

  // Check if corners share roughly the same solid color (or are transparent)
  const isTransparentBorder = corners.every((c) => c[3] <= 12);
  const ref = corners[0];
  const colorDist = (a: [number, number, number, number], b: [number, number, number, number]) =>
    Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

  const cornersMatch =
    isTransparentBorder || corners.every((c) => c[3] > 200 && colorDist(c, ref) <= 18);

  if (!cornersMatch) return full;

  // For JPEG compression artifacts near pure black/white/solid bars, allow small channel drift
  const tolerance = 16;
  const matchesBorder = (x: number, y: number): boolean => {
    const p = getPixel(x, y);
    if (isTransparentBorder) return p[3] <= 16;
    if (p[3] <= 16) return true;
    return colorDist(p, ref) <= tolerance;
  };

  const isUniformCol = (x: number): boolean => {
    let matched = 0;
    for (let y = 0; y < sh; y++) {
      if (matchesBorder(x, y)) matched++;
    }
    return matched / sh >= 0.985;
  };

  const isUniformRow = (y: number): boolean => {
    let matched = 0;
    for (let x = 0; x < sw; x++) {
      if (matchesBorder(x, y)) matched++;
    }
    return matched / sw >= 0.985;
  };

  const maxTrimX = Math.floor(sw * 0.42);
  const maxTrimY = Math.floor(sh * 0.42);

  let left = 0;
  while (left < maxTrimX && isUniformCol(left)) left++;

  let right = sw - 1;
  while (sw - 1 - right < maxTrimX && right > left && isUniformCol(right)) right--;

  let top = 0;
  while (top < maxTrimY && isUniformRow(top)) top++;

  let bottom = sh - 1;
  while (sh - 1 - bottom < maxTrimY && bottom > top && isUniformRow(bottom)) bottom--;

  // Require symmetric opposite-edge padding (>= 3% on BOTH left & right, or BOTH top & bottom)
  // so single-side dark gradients (like a photo fading to black at the bottom) are never cropped.
  const minMarginX = Math.max(2, Math.floor(sw * 0.03));
  const minMarginY = Math.max(2, Math.floor(sh * 0.03));

  const rightMargin = sw - 1 - right;
  const bottomMargin = sh - 1 - bottom;

  const trimX = left >= minMarginX && rightMargin >= minMarginX;
  const trimY = top >= minMarginY && bottomMargin >= minMarginY;

  if (!trimX && !trimY) return full;

  const x0 = trimX ? Math.min(sw - 1, left + 1) : 0;
  const x1 = trimX ? Math.max(x0 + 1, right) : sw;
  const y0 = trimY ? Math.min(sh - 1, top + 1) : 0;
  const y1 = trimY ? Math.max(y0 + 1, bottom) : sh;

  const cropW = (x1 - x0) / sw;
  const cropH = (y1 - y0) / sh;

  // Safety guard: never crop away more than ~75% of either axis
  if (cropW < 0.25 || cropH < 0.25) return full;

  return {
    x: x0 / sw,
    y: y0 / sh,
    w: cropW,
    h: cropH,
    trimmed: true,
  };
}

async function processBlobToThumbnailInfo(
  blob: Blob,
  maxWidth: number,
  autoTrim: boolean
): Promise<ThumbnailInfo> {
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      if (autoTrim) {
        // Cap decode size on multi-megabyte uploads so trimming stays fast and crisp
        const decodeOpts: ImageBitmapOptions =
          blob.size > 4 * 1024 * 1024
            ? { resizeWidth: Math.min(1800, Math.max(960, maxWidth * 2)), resizeQuality: 'medium' }
            : {};
        try {
          bitmap = await createImageBitmap(blob, decodeOpts);
        } catch {
          bitmap = await createImageBitmap(blob);
        }
      } else {
        try {
          bitmap = await createImageBitmap(blob, {
            resizeWidth: maxWidth,
            resizeQuality: 'medium',
          });
        } catch {
          bitmap = await createImageBitmap(blob);
        }
      }
    } catch {
      bitmap = null;
    }

    if (bitmap) {
      try {
        const crop = autoTrim
          ? detectSymmetricBorderCrop(bitmap)
          : { x: 0, y: 0, w: 1, h: 1, trimmed: false };

        const sx = Math.floor(crop.x * bitmap.width);
        const sy = Math.floor(crop.y * bitmap.height);
        const sWidth = Math.max(1, Math.round(crop.w * bitmap.width));
        const sHeight = Math.max(1, Math.round(crop.h * bitmap.height));
        const aspectRatio = sWidth / sHeight;

        const maxDim = Math.max(sWidth, sHeight);
        const targetCap = autoTrim ? Math.max(maxWidth, Math.round(maxWidth * 1.15)) : maxWidth;
        const scale = autoTrim
          ? maxDim > targetCap
            ? targetCap / maxDim
            : 1
          : sWidth > maxWidth
          ? maxWidth / sWidth
          : 1;

        const targetW = Math.max(1, Math.round(sWidth * scale));
        const targetH = Math.max(1, Math.round(sHeight * scale));

        // If untrimmed and already small, return direct blob URL without re-encoding
        if (!crop.trimmed && blob.size < 120 * 1024) {
          return {
            url: URL.createObjectURL(blob),
            aspectRatio,
            trimmed: false,
          };
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, sx, sy, sWidth, sHeight, 0, 0, targetW, targetH);
          const thumbBlob = await new Promise<Blob | null>((res) =>
            canvas.toBlob(res, 'image/webp', autoTrim ? 0.86 : 0.78)
          );
          if (thumbBlob) {
            return {
              url: URL.createObjectURL(thumbBlob),
              aspectRatio,
              trimmed: crop.trimmed,
            };
          }
        }

        return {
          url: URL.createObjectURL(blob),
          aspectRatio,
          trimmed: false,
        };
      } finally {
        bitmap.close();
      }
    }
  }

  return {
    url: URL.createObjectURL(blob),
    trimmed: false,
  };
}

export function getThumbnailInfo(
  src: string,
  maxWidth = 280,
  options?: ThumbnailOptions
): Promise<ThumbnailInfo> {
  const cleanSrc = (src || '').trim();
  const autoTrim = Boolean(options?.autoTrim);

  if (!cleanSrc) return Promise.resolve({ url: '' });
  if (cleanSrc.startsWith('data:') || cleanSrc.startsWith('blob:') || cleanSrc.endsWith('.svg')) {
    return Promise.resolve({ url: cleanSrc });
  }
  if (isVideoAssetUrl(cleanSrc)) {
    return Promise.resolve({ url: '' });
  }

  const cacheKey = `${autoTrim ? 'trim:' : ''}${maxWidth}:${cleanSrc}`;
  const cached = thumbCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const pending = inFlight.get(cacheKey);
  if (pending) return pending;

  const promise = enqueue(async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(cleanSrc, {
        mode: 'cors',
        credentials: 'omit',
        signal: controller.signal,
      });
      if (!res.ok) {
        return { url: cleanSrc };
      }
      const contentType = res.headers.get('content-type') || '';
      if (contentType.startsWith('video/')) {
        return { url: '' };
      }
      const blob = await res.blob();
      // Small untrimmed images (< 120 KB) or SVGs don't need canvas re-encoding
      if (blob.type.includes('svg') || (!autoTrim && blob.size < 120 * 1024)) {
        const directInfo: ThumbnailInfo = { url: URL.createObjectURL(blob) };
        setCacheEntry(cacheKey, directInfo);
        return directInfo;
      }

      const info = await processBlobToThumbnailInfo(blob, maxWidth, autoTrim);
      setCacheEntry(cacheKey, info);
      return info;
    } catch {
      // Fallback to original URL if CORS or fetch fails
      return { url: cleanSrc };
    } finally {
      window.clearTimeout(timer);
      inFlight.delete(cacheKey);
    }
  });

  inFlight.set(cacheKey, promise);
  return promise;
}

export function getThumbnailUrl(src: string, maxWidth = 280): Promise<string> {
  return getThumbnailInfo(src, maxWidth).then((info) => info.url);
}

function setCacheEntry(key: string, info: ThumbnailInfo) {
  if (thumbCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = thumbCache.keys().next().value;
    if (oldestKey) {
      const old = thumbCache.get(oldestKey);
      thumbCache.delete(oldestKey);
      if (old?.url && old.url.startsWith('blob:')) {
        URL.revokeObjectURL(old.url);
      }
    }
  }
  thumbCache.set(key, info);
}
