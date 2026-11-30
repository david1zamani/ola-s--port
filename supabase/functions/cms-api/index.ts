import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ADMIN_PASSWORD = Deno.env.get("ADMIN_PASSWORD") || "olar2026";
const AUTH_SECRET =
  Deno.env.get("CMS_AUTH_SECRET") ||
  SERVICE_ROLE_KEY ||
  "olar-cms-jwt-secret-2026";
const BUCKET = Deno.env.get("SUPABASE_BUCKET") || "portfolio-media";
const CMS_TABLE = Deno.env.get("SUPABASE_CMS_TABLE") || "cms_store";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-admin-token, x-admin-password, x-filename",
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
      "Cache-Control": "no-cache",
    },
  });
}

function supabaseHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    ...(extra || {}),
  };
}

async function computeSessionToken(): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(AUTH_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("admin-session"));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyAdmin(req: Request, url: URL): Promise<boolean> {
  const expectedToken = await computeSessionToken();

  const authHeader = req.headers.get("authorization") || "";
  if (authHeader) {
    const clean = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (constantTimeEqual(clean, expectedToken)) return true;
  }

  const xToken = (req.headers.get("x-admin-token") || "").trim();
  if (xToken && constantTimeEqual(xToken, expectedToken)) return true;

  const xPass = req.headers.get("x-admin-password") || "";
  if (xPass && constantTimeEqual(xPass, ADMIN_PASSWORD)) return true;

  const qToken = url.searchParams.get("token") || "";
  if (qToken && constantTimeEqual(qToken, expectedToken)) return true;

  const qPass = url.searchParams.get("password") || url.searchParams.get("key") || "";
  if (qPass && constantTimeEqual(qPass, ADMIN_PASSWORD)) return true;

  return false;
}

async function loadCmsData(): Promise<Record<string, any> | null> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/${encodeURIComponent(CMS_TABLE)}?id=eq.main&select=data`,
    {
      method: "GET",
      headers: supabaseHeaders({ Accept: "application/json" }),
    }
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Supabase DB read failed (${res.status}): ${txt}`);
  }
  const rows = (await res.json()) as Array<{ data?: Record<string, any> }>;
  return rows?.[0]?.data || null;
}

async function saveCmsData(db: Record<string, any>): Promise<void> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/${encodeURIComponent(CMS_TABLE)}?on_conflict=id`,
    {
      method: "POST",
      headers: supabaseHeaders({
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      }),
      body: JSON.stringify({
        id: "main",
        data: db,
        updated_at: new Date().toISOString(),
      }),
    }
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Supabase DB save failed (${res.status}): ${txt}`);
  }
}

function sortByOrder<T extends { order?: number }>(arr: T[] = []): T[] {
  return [...arr].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function filterPublished(db: Record<string, any>): Record<string, any> {
  return {
    ...db,
    brandProjects: sortByOrder(
      (db.brandProjects || []).filter((p: any) => p.status === "published")
    ),
    videoProjects: sortByOrder(
      (db.videoProjects || []).filter((v: any) => v.status === "published")
    ),
    tradingCategories: sortByOrder(
      (db.tradingCategories || []).filter((c: any) => c.status === "published")
    ),
    tradeRecords: sortByOrder(
      (db.tradeRecords || []).filter((t: any) => t.status === "published")
    ),
    siteSections: sortByOrder(
      (db.siteSections || []).filter((s: any) => s.visible !== false)
    ),
  };
}

function sortAll(db: Record<string, any>): Record<string, any> {
  return {
    ...db,
    brandProjects: sortByOrder(db.brandProjects || []),
    videoProjects: sortByOrder(db.videoProjects || []),
    tradingCategories: sortByOrder(db.tradingCategories || []),
    tradeRecords: sortByOrder(db.tradeRecords || []),
    siteSections: sortByOrder(db.siteSections || []),
  };
}

function detectExtension(filename: string, bytes: Uint8Array, mime?: string): string {
  const dotIdx = filename.lastIndexOf(".");
  let ext = dotIdx !== -1 ? filename.slice(dotIdx).toLowerCase() : "";
  if (ext && ext !== "." && ext !== ".bin") return ext;

  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return ".png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return ".jpg";
  }
  if (bytes.length >= 3 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return ".gif";
  }
  if (mime) {
    if (mime.includes("png")) return ".png";
    if (mime.includes("jpeg") || mime.includes("jpg")) return ".jpg";
    if (mime.includes("webp")) return ".webp";
    if (mime.includes("gif")) return ".gif";
    if (mime.includes("svg")) return ".svg";
    if (mime.includes("mp4")) return ".mp4";
    if (mime.includes("webm")) return ".webm";
    if (mime.includes("quicktime")) return ".mov";
  }
  return ".png";
}

function resolveMimeType(ext: string, fallback?: string): string {
  const map: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".avif": "image/avif",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
  };
  return map[ext] || fallback || "application/octet-stream";
}

async function uploadToStorage(
  filename: string,
  bytes: Uint8Array,
  providedMime?: string
): Promise<{ url: string; filename: string; size: number; mimeType: string; storage: string }> {
  const ext = detectExtension(filename, bytes, providedMime);
  const dotIdx = filename.lastIndexOf(".");
  const rawBase = dotIdx !== -1 ? filename.slice(0, dotIdx) : filename;
  const cleanBase = rawBase.replace(/[^a-zA-Z0-9_-]/g, "_") || "asset";
  const uniqueName = `${cleanBase}_${Date.now()}${ext}`;
  const mimeType = resolveMimeType(ext, providedMime);

  const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(
    BUCKET
  )}/${encodeURIComponent(uniqueName)}`;

  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: supabaseHeaders({
      "Content-Type": mimeType,
      "x-upsert": "true",
      "cache-control": "31536000",
    }),
    body: bytes,
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Supabase storage upload failed (${res.status}): ${txt}`);
  }

  const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(
    BUCKET
  )}/${encodeURIComponent(uniqueName)}`;

  return {
    url: publicUrl,
    filename: uniqueName,
    size: bytes.byteLength,
    mimeType,
    storage: "supabase",
  };
}

async function listStorageMedia(): Promise<
  Array<{ url: string; name: string; size: number; mtime: string }>
> {
  const res = await fetch(
    `${SUPABASE_URL}/storage/v1/object/list/${encodeURIComponent(BUCKET)}`,
    {
      method: "POST",
      headers: supabaseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        prefix: "",
        limit: 200,
        offset: 0,
        sortBy: { column: "created_at", order: "desc" },
      }),
    }
  );
  if (!res.ok) return [];
  const items = (await res.json()) as Array<{
    name?: string;
    updated_at?: string;
    created_at?: string;
    metadata?: { size?: number };
  }>;
  if (!Array.isArray(items)) return [];

  return items
    .filter((item) => item.name && item.name !== ".emptyFolderPlaceholder")
    .map((item) => ({
      url: `${SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(
        BUCKET
      )}/${encodeURIComponent(item.name!)}`,
      name: item.name!,
      size: item.metadata?.size || 0,
      mtime: item.updated_at || item.created_at || new Date().toISOString(),
    }));
}

function getSubPath(pathname: string): string {
  // Normalize "/functions/v1/cms-api/..." or "/cms-api/..." -> "/..."
  const marker = "/cms-api";
  const idx = pathname.indexOf(marker);
  const sub = idx !== -1 ? pathname.slice(idx + marker.length) : pathname;
  return sub.startsWith("/") ? sub : `/${sub}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  try {
    const url = new URL(req.url);
    const subPath = getSubPath(url.pathname);
    const isAuthed = await verifyAdmin(req, url);

    // 1. Auth Login
    if (subPath === "/auth/login" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const pwd = typeof body.password === "string" ? body.password : "";
      if (constantTimeEqual(pwd, ADMIN_PASSWORD)) {
        const token = await computeSessionToken();
        return jsonResponse({ success: true, token });
      }
      return jsonResponse({ success: false, error: "Invalid administrator credentials." }, 401);
    }

    // 2. Auth Verify
    if (subPath === "/auth/verify" && req.method === "GET") {
      if (isAuthed) return jsonResponse({ valid: true });
      return jsonResponse({ valid: false, error: "Unauthorized" }, 401);
    }

    // 3. Storage Status
    if (subPath === "/status" && req.method === "GET") {
      const data = await loadCmsData();
      return jsonResponse({
        provider: "supabase",
        configured: true,
        connected: Boolean(data),
        bucket: BUCKET,
        lastError: null,
      });
    }

    // 4. Get Content (Public or Draft Preview)
    if (subPath === "/content" && req.method === "GET") {
      const db = await loadCmsData();
      if (!db) {
        return jsonResponse({ error: "CMS database is empty." }, 404);
      }
      const includeDrafts =
        url.searchParams.get("all") === "true" ||
        url.searchParams.get("preview") === "true";
      if (includeDrafts && isAuthed) {
        return jsonResponse(sortAll(db));
      }
      return jsonResponse(filterPublished(db));
    }

    // 5. List Media Assets
    if (subPath === "/media" && req.method === "GET") {
      const media = await listStorageMedia();
      return jsonResponse({ success: true, media });
    }

    // --- All routes below require valid Admin Authentication ---
    if (!isAuthed) {
      return jsonResponse(
        { error: "Unauthorized: valid CMS session token or password required." },
        401
      );
    }

    // 6. Upload Media (Multipart, JSON Base64/dataUrl, or Raw Binary)
    if (
      (subPath === "/media/upload" || subPath === "/upload") &&
      req.method === "POST"
    ) {
      const contentType = req.headers.get("content-type") || "";

      if (contentType.includes("multipart/form-data")) {
        const formData = await req.formData();
        let fileEntry: File | null = null;
        for (const [, val] of formData.entries()) {
          if (val instanceof File) {
            fileEntry = val;
            break;
          }
        }
        if (!fileEntry) {
          return jsonResponse({ error: "No file found in multipart form-data." }, 400);
        }
        const bytes = new Uint8Array(await fileEntry.arrayBuffer());
        const uploaded = await uploadToStorage(fileEntry.name, bytes, fileEntry.type);
        return jsonResponse({ success: true, ...uploaded });
      }

      if (contentType.includes("application/json")) {
        const body = await req.json();
        const filename = body.filename || body.name || `upload_${Date.now()}.png`;
        const raw = body.dataUrl || body.base64 || body.file || body.image;
        if (!raw || typeof raw !== "string") {
          return jsonResponse({ error: "Missing dataUrl or base64 payload." }, 400);
        }
        let b64 = raw;
        let mime: string | undefined;
        const m = raw.match(/^data:([^;]+);base64,(.+)$/);
        if (m) {
          mime = m[1];
          b64 = m[2];
        }
        const binStr = atob(b64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const uploaded = await uploadToStorage(filename, bytes, mime);
        return jsonResponse({ success: true, ...uploaded });
      }

      const bytes = new Uint8Array(await req.arrayBuffer());
      const fallbackName =
        req.headers.get("x-filename") ||
        url.searchParams.get("filename") ||
        `upload_${Date.now()}`;
      const uploaded = await uploadToStorage(fallbackName, bytes, contentType);
      return jsonResponse({ success: true, ...uploaded });
    }

    // 7. Save CMS Draft / Patch
    if (subPath === "/save" && req.method === "POST") {
      const patch = await req.json();
      const existing = (await loadCmsData()) || {};
      const now = new Date().toISOString();
      const updated = {
        ...existing,
        ...patch,
        lastSavedAt: now,
      };
      await saveCmsData(updated);
      return jsonResponse({ success: true, database: sortAll(updated) });
    }

    // 8. Publish All or Single Item
    if (subPath === "/publish" && req.method === "POST") {
      const body = await req.json();
      const existing = (await loadCmsData()) || {};
      const now = new Date().toISOString();

      if (body.all) {
        const published = {
          ...existing,
          brandProjects: (existing.brandProjects || []).map((p: any) => ({
            ...p,
            status: "published",
          })),
          videoProjects: (existing.videoProjects || []).map((v: any) => ({
            ...v,
            status: "published",
          })),
          tradingCategories: (existing.tradingCategories || []).map((c: any) => ({
            ...c,
            status: "published",
          })),
          tradeRecords: (existing.tradeRecords || []).map((t: any) => ({
            ...t,
            status: "published",
          })),
          lastPublishedAt: now,
          lastSavedAt: now,
        };
        await saveCmsData(published);
        return jsonResponse({ success: true, database: sortAll(published) });
      }

      if (body.collection && body.id && Array.isArray(existing[body.collection])) {
        const updated = {
          ...existing,
          [body.collection]: existing[body.collection].map((item: any) =>
            item.id === body.id ? { ...item, status: "published" } : item
          ),
          lastPublishedAt: now,
          lastSavedAt: now,
        };
        await saveCmsData(updated);
        return jsonResponse({ success: true, database: sortAll(updated) });
      }

      return jsonResponse({ error: 'Specify "all: true" or collection & id.' }, 400);
    }

    // 9. Unpublish Single Item
    if (subPath === "/unpublish" && req.method === "POST") {
      const body = await req.json();
      const existing = (await loadCmsData()) || {};
      if (body.collection && body.id && Array.isArray(existing[body.collection])) {
        const updated = {
          ...existing,
          [body.collection]: existing[body.collection].map((item: any) =>
            item.id === body.id ? { ...item, status: "draft" } : item
          ),
          lastSavedAt: new Date().toISOString(),
        };
        await saveCmsData(updated);
        return jsonResponse({ success: true, database: sortAll(updated) });
      }
      return jsonResponse({ error: "Specify collection and id." }, 400);
    }

    // 10. Reorder Collection
    if (subPath === "/reorder" && req.method === "POST") {
      const body = await req.json();
      const existing = (await loadCmsData()) || {};
      if (
        body.collection &&
        Array.isArray(body.orderedIds) &&
        Array.isArray(existing[body.collection])
      ) {
        const map = new Map<string, any>(
          existing[body.collection].map((item: any) => [item.id, item])
        );
        const reordered: any[] = [];
        for (const id of body.orderedIds) {
          const found = map.get(id);
          if (found) {
            reordered.push({ ...found, order: reordered.length });
            map.delete(id);
          }
        }
        for (const leftover of map.values()) {
          reordered.push({ ...leftover, order: reordered.length });
        }
        const updated = {
          ...existing,
          [body.collection]: reordered,
          lastSavedAt: new Date().toISOString(),
        };
        await saveCmsData(updated);
        return jsonResponse({ success: true, database: sortAll(updated) });
      }
      return jsonResponse({ error: "Specify collection and orderedIds array." }, 400);
    }

    return jsonResponse({ error: `Unknown CMS endpoint: ${subPath}` }, 404);
  } catch (err: any) {
    console.error("[cms-api] Error:", err);
    return jsonResponse({ error: err?.message || "Internal CMS error." }, 500);
  }
});
