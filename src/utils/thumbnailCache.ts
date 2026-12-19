// Concurrency-limited, offscreen-downscaled thumbnail cache so multi-megabyte CMS assets
// (e.g. 5MB-16MB photos) never freeze the browser main thread or exhaust GPU memory.

const MAX_CACHE_ENTRIES = 200;
const MAX_CONCURRENT_LOADS = 2;
const FETCH_TIMEOUT_MS = 15000;

const thumbCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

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

async function downscaleBlobToObjectUrl(blob: Blob, maxWidth: number): Promise<string> {
  // Fast path: createImageBitmap with native browser resize (off main thread when supported)
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(blob, {
        resizeWidth: maxWidth,
        resizeQuality: 'medium',
      });
    } catch {
      try {
        bitmap = await createImageBitmap(blob);
      } catch {
        bitmap = null;
      }
    }

    if (bitmap) {
      try {
        const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
        const targetW = Math.max(1, Math.round(bitmap.width * scale));
        const targetH = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, targetW, targetH);
          const thumbBlob = await new Promise<Blob | null>((res) =>
            canvas.toBlob(res, 'image/webp', 0.78)
          );
          if (thumbBlob) {
            return URL.createObjectURL(thumbBlob);
          }
        }
      } finally {
        bitmap.close();
      }
    }
  }

  // Fallback: return direct blob URL if canvas/bitmap unavailable
  return URL.createObjectURL(blob);
}

export function getThumbnailUrl(src: string, maxWidth = 280): Promise<string> {
  const cleanSrc = (src || '').trim();
  if (!cleanSrc) return Promise.resolve('');
  if (cleanSrc.startsWith('data:') || cleanSrc.startsWith('blob:') || cleanSrc.endsWith('.svg')) {
    return Promise.resolve(cleanSrc);
  }
  if (isVideoAssetUrl(cleanSrc)) {
    return Promise.resolve('');
  }

  const cacheKey = `${maxWidth}:${cleanSrc}`;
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
        return cleanSrc;
      }
      const contentType = res.headers.get('content-type') || '';
      if (contentType.startsWith('video/')) {
        return '';
      }
      const blob = await res.blob();
      // Small images (< 120 KB) or SVGs don't need canvas re-encoding
      if (blob.size < 120 * 1024 || blob.type.includes('svg')) {
        const directUrl = URL.createObjectURL(blob);
        setCacheEntry(cacheKey, directUrl);
        return directUrl;
      }

      const thumbUrl = await downscaleBlobToObjectUrl(blob, maxWidth);
      setCacheEntry(cacheKey, thumbUrl);
      return thumbUrl;
    } catch {
      // Fallback to original URL if CORS or fetch fails
      return cleanSrc;
    } finally {
      window.clearTimeout(timer);
      inFlight.delete(cacheKey);
    }
  });

  inFlight.set(cacheKey, promise);
  return promise;
}

function setCacheEntry(key: string, objectUrl: string) {
  if (thumbCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = thumbCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = thumbCache.get(oldestKey);
      thumbCache.delete(oldestKey);
      if (oldUrl && oldUrl.startsWith('blob:')) {
        URL.revokeObjectURL(oldUrl);
      }
    }
  }
  thumbCache.set(key, objectUrl);
}
