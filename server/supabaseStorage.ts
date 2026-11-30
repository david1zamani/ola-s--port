import fs from 'node:fs';
import path from 'node:path';
import type { CMSDatabase } from '../src/types';

export interface CloudStorageStatus {
  provider: 'supabase' | 'local';
  configured: boolean;
  connected: boolean;
  bucket?: string;
  lastError?: string | null;
}

function readMergedEnv(projectRoot: string): Record<string, string> {
  const fromFile: Record<string, string> = {};
  const envPath = path.join(projectRoot, '.env');
  if (fs.existsSync(envPath)) {
    try {
      const content = fs.readFileSync(envPath, 'utf-8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        fromFile[key] = val;
      }
    } catch {
      // Ignore malformed .env
    }
  }
  return { ...fromFile, ...(process.env as Record<string, string>) };
}

export class SupabaseCMSStorage {
  private url: string;
  private serviceKey: string;
  private bucket: string;
  private table: string;
  private bucketReady = false;
  private connected = false;
  private lastError: string | null = null;

  constructor(projectRoot: string) {
    const env = readMergedEnv(projectRoot);
    this.url = (env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    this.serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_KEY || '').trim();
    this.bucket = (env.SUPABASE_BUCKET || 'portfolio-media').trim();
    this.table = (env.SUPABASE_CMS_TABLE || 'cms_store').trim();
  }

  public isConfigured(): boolean {
    return Boolean(this.url && this.serviceKey);
  }

  public getStatus(): CloudStorageStatus {
    if (!this.isConfigured()) {
      return {
        provider: 'local',
        configured: false,
        connected: false,
        lastError: null,
      };
    }
    return {
      provider: 'supabase',
      configured: true,
      connected: this.connected,
      bucket: this.bucket,
      lastError: this.lastError,
    };
  }

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      apikey: this.serviceKey,
      Authorization: `Bearer ${this.serviceKey}`,
      ...(extra || {}),
    };
  }

  public async ensureBucket(): Promise<void> {
    if (!this.isConfigured() || this.bucketReady) return;

    try {
      const checkRes = await fetch(
        `${this.url}/storage/v1/bucket/${encodeURIComponent(this.bucket)}`,
        {
          method: 'GET',
          headers: this.authHeaders(),
        }
      );

      if (checkRes.ok) {
        this.bucketReady = true;
        return;
      }

      // Create public storage bucket automatically if it doesn't exist yet
      const createRes = await fetch(`${this.url}/storage/v1/bucket`, {
        method: 'POST',
        headers: this.authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id: this.bucket,
          name: this.bucket,
          public: true,
        }),
      });

      if (createRes.ok || createRes.status === 409) {
        this.bucketReady = true;
        return;
      }

      const errText = await createRes.text().catch(() => '');
      this.lastError = `Failed to ensure Supabase bucket "${this.bucket}" (${createRes.status}): ${errText}`;
      console.error('[CMS Supabase]', this.lastError);
    } catch (err: any) {
      this.lastError = err?.message || 'Network error checking Supabase storage bucket.';
      console.error('[CMS Supabase]', this.lastError);
    }
  }

  public async loadDatabase(): Promise<{ found: boolean; data: Partial<CMSDatabase> | null }> {
    if (!this.isConfigured()) {
      return { found: false, data: null };
    }

    try {
      const res = await fetch(
        `${this.url}/rest/v1/${encodeURIComponent(this.table)}?id=eq.main&select=data`,
        {
          method: 'GET',
          headers: this.authHeaders({ Accept: 'application/json' }),
        }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        this.connected = false;
        this.lastError = `Supabase load failed (${res.status}): ${errText}`;
        console.error('[CMS Supabase]', this.lastError);
        return { found: false, data: null };
      }

      const rows = (await res.json()) as Array<{ data?: Partial<CMSDatabase> }>;
      this.connected = true;
      this.lastError = null;

      if (Array.isArray(rows) && rows.length > 0 && rows[0]?.data) {
        return { found: true, data: rows[0].data };
      }

      return { found: false, data: null };
    } catch (err: any) {
      this.connected = false;
      this.lastError = err?.message || 'Failed to connect to Supabase database.';
      console.error('[CMS Supabase]', this.lastError);
      return { found: false, data: null };
    }
  }

  public async saveDatabase(db: CMSDatabase): Promise<{ ok: boolean; error?: string }> {
    if (!this.isConfigured()) {
      return { ok: false, error: 'Supabase not configured.' };
    }

    try {
      const res = await fetch(
        `${this.url}/rest/v1/${encodeURIComponent(this.table)}?on_conflict=id`,
        {
          method: 'POST',
          headers: this.authHeaders({
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal',
          }),
          body: JSON.stringify({
            id: 'main',
            data: db,
            updated_at: new Date().toISOString(),
          }),
        }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        this.connected = false;
        this.lastError = `Supabase save failed (${res.status}): ${errText}`;
        console.error('[CMS Supabase]', this.lastError);
        return { ok: false, error: this.lastError || 'Failed to save database to Supabase.' };
      }

      this.connected = true;
      this.lastError = null;
      return { ok: true };
    } catch (err: any) {
      this.connected = false;
      this.lastError = err?.message || 'Failed to save database to Supabase.';
      console.error('[CMS Supabase]', this.lastError);
      return { ok: false, error: this.lastError || 'Failed to save database to Supabase.' };
    }
  }

  public async uploadFile(
    uniqueName: string,
    buffer: Buffer,
    mimeType: string
  ): Promise<{ url: string; filename: string; size: number; mimeType: string }> {
    await this.ensureBucket();

    const uploadUrl = `${this.url}/storage/v1/object/${encodeURIComponent(
      this.bucket
    )}/${encodeURIComponent(uniqueName)}`;

    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: this.authHeaders({
        'Content-Type': mimeType,
        'x-upsert': 'true',
        'cache-control': '31536000',
      }),
      body: new Uint8Array(buffer),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      this.lastError = `Supabase media upload failed (${res.status}): ${errText}`;
      console.error('[CMS Supabase]', this.lastError);
      throw new Error(this.lastError);
    }

    this.connected = true;
    this.lastError = null;

    const publicUrl = `${this.url}/storage/v1/object/public/${encodeURIComponent(
      this.bucket
    )}/${encodeURIComponent(uniqueName)}`;

    return {
      url: publicUrl,
      filename: uniqueName,
      size: buffer.length,
      mimeType,
    };
  }

  public async listMedia(): Promise<
    Array<{ url: string; name: string; size: number; mtime: string }>
  > {
    if (!this.isConfigured()) return [];
    await this.ensureBucket();

    try {
      const res = await fetch(
        `${this.url}/storage/v1/object/list/${encodeURIComponent(this.bucket)}`,
        {
          method: 'POST',
          headers: this.authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            prefix: '',
            limit: 200,
            offset: 0,
            sortBy: { column: 'created_at', order: 'desc' },
          }),
        }
      );

      if (!res.ok) {
        return [];
      }

      const items = (await res.json()) as Array<{
        name?: string;
        updated_at?: string;
        created_at?: string;
        metadata?: { size?: number };
      }>;

      if (!Array.isArray(items)) return [];

      return items
        .filter((item) => item.name && item.name !== '.emptyFolderPlaceholder')
        .map((item) => ({
          url: `${this.url}/storage/v1/object/public/${encodeURIComponent(
            this.bucket
          )}/${encodeURIComponent(item.name!)}`,
          name: item.name!,
          size: item.metadata?.size || 0,
          mtime: item.updated_at || item.created_at || new Date().toISOString(),
        }));
    } catch (err) {
      console.error('[CMS Supabase] Failed to list cloud media:', err);
      return [];
    }
  }
}
