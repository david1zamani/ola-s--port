import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { CMSDatabase } from '../src/types';
import { SupabaseCMSStorage, type CloudStorageStatus } from './supabaseStorage';

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'olar2026';
const AUTH_SECRET = process.env.CMS_AUTH_SECRET || 'olar-cms-jwt-secret-2026';

import {
  INITIAL_HERO_CONFIG,
  INITIAL_BRAND_PROJECTS,
  INITIAL_VIDEO_PROJECTS,
  INITIAL_TRADING_CATEGORIES,
  INITIAL_TRADE_RECORDS,
  INITIAL_SITE_SECTIONS,
  INITIAL_SITE_CONTENT,
  mergeSiteContent,
} from '../src/data/initialCmsData';

export {
  INITIAL_HERO_CONFIG,
  INITIAL_BRAND_PROJECTS,
  INITIAL_VIDEO_PROJECTS,
  INITIAL_TRADING_CATEGORIES,
  INITIAL_TRADE_RECORDS,
  INITIAL_SITE_SECTIONS,
  INITIAL_SITE_CONTENT,
};

function hydrateDatabase(parsed?: Partial<CMSDatabase> | null): CMSDatabase {
  return {
    heroConfig: parsed?.heroConfig || INITIAL_HERO_CONFIG,
    brandProjects: parsed?.brandProjects || INITIAL_BRAND_PROJECTS,
    videoProjects: parsed?.videoProjects || INITIAL_VIDEO_PROJECTS,
    tradingCategories: parsed?.tradingCategories || INITIAL_TRADING_CATEGORIES,
    tradeRecords: parsed?.tradeRecords || INITIAL_TRADE_RECORDS,
    siteSections: parsed?.siteSections || INITIAL_SITE_SECTIONS,
    siteContent: mergeSiteContent(parsed?.siteContent),
    lastPublishedAt: parsed?.lastPublishedAt || new Date().toISOString(),
    lastSavedAt: parsed?.lastSavedAt || new Date().toISOString(),
  };
}

export class CMSManager {
  private dbPath: string;
  private uploadsDir: string;
  private database: CMSDatabase;
  private cloud: SupabaseCMSStorage;
  private initPromise: Promise<void> | null = null;

  constructor(private projectRoot: string) {
    const customDataDir = (process.env.CMS_DATA_DIR || '').trim();
    this.dbPath = customDataDir
      ? path.join(customDataDir, 'cms-database.json')
      : path.join(projectRoot, 'server', 'data', 'cms-database.json');
    this.uploadsDir = customDataDir
      ? path.join(customDataDir, 'uploads')
      : path.join(projectRoot, 'public', 'uploads');

    this.cloud = new SupabaseCMSStorage(projectRoot);
    this.ensureDirectories();
    this.database = this.loadLocalDatabase();
  }

  private ensureDirectories() {
    try {
      const dataDir = path.dirname(this.dbPath);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      if (!fs.existsSync(this.uploadsDir)) {
        fs.mkdirSync(this.uploadsDir, { recursive: true });
      }
    } catch (err) {
      console.error('[CMS] Failed to create local directories:', err);
    }
  }

  private loadLocalDatabase(): CMSDatabase {
    const fallbackRepoDb = path.join(this.projectRoot, 'server', 'data', 'cms-database.json');
    const sourcePath = fs.existsSync(this.dbPath)
      ? this.dbPath
      : fs.existsSync(fallbackRepoDb)
      ? fallbackRepoDb
      : null;

    if (sourcePath) {
      try {
        const raw = fs.readFileSync(sourcePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<CMSDatabase>;
        return hydrateDatabase(parsed);
      } catch (err) {
        console.error('[CMS] Failed to read database JSON, initializing defaults:', err);
      }
    }

    const initial = hydrateDatabase(null);
    this.persistLocal(initial);
    return initial;
  }

  private persistLocal(db: CMSDatabase) {
    this.database = db;
    try {
      fs.writeFileSync(this.dbPath, JSON.stringify(db, null, 2), 'utf-8');
    } catch (err) {
      console.error('[CMS] Failed to save local database JSON:', err);
    }
  }

  private async persist(db: CMSDatabase): Promise<void> {
    this.persistLocal(db);
    if (this.cloud.isConfigured()) {
      const res = await this.cloud.saveDatabase(db);
      if (!res.ok) {
        throw new Error(res.error || 'Failed to persist changes to Supabase.');
      }
    }
  }

  /**
   * Hydrate CMS data from Supabase once on cold boot.
   * If Supabase is configured and empty, automatically seeds it with the committed local DB.
   */
  public async ensureInitialized(): Promise<void> {
    if (!this.cloud.isConfigured()) return;

    if (!this.initPromise) {
      this.initPromise = (async () => {
        await this.cloud.ensureBucket();
        const remote = await this.cloud.loadDatabase();
        if (remote.found && remote.data) {
          const hydrated = hydrateDatabase(remote.data);
          this.persistLocal(hydrated);
          console.log('[CMS Supabase] Hydrated live CMS state from cloud database.');
        } else if (this.cloud.getStatus().connected) {
          // Table exists and is empty -> seed Supabase with current database
          await this.cloud.saveDatabase(this.database);
          console.log('[CMS Supabase] Seeded empty cloud cms_store table from local database.');
        }
      })().catch((err) => {
        console.error('[CMS Supabase] Cloud init warning:', err);
        // Allow retry on a subsequent request if transient boot error occurred
        this.initPromise = null;
      });
    }

    await this.initPromise;
  }

  public async getStorageStatus(): Promise<CloudStorageStatus> {
    await this.ensureInitialized();
    return this.cloud.getStatus();
  }

  public verifyToken(token?: string): boolean {
    if (!token) return false;
    const cleanToken = token.replace(/^Bearer\s+/i, '').trim();
    const expected = crypto.createHmac('sha256', AUTH_SECRET).update('admin-session').digest('hex');
    return cleanToken === expected;
  }

  public authenticate(password: string): { success: boolean; token?: string; error?: string } {
    if (password === ADMIN_PASSWORD) {
      const token = crypto.createHmac('sha256', AUTH_SECRET).update('admin-session').digest('hex');
      return { success: true, token };
    }
    return { success: false, error: 'Invalid administrator credentials.' };
  }

  public async getPublishedContent(): Promise<CMSDatabase> {
    await this.ensureInitialized();
    const db = this.database;
    return {
      heroConfig: db.heroConfig,
      brandProjects: db.brandProjects
        .filter((p) => p.status === 'published')
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      videoProjects: db.videoProjects
        .filter((p) => p.status === 'published')
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      tradingCategories: db.tradingCategories
        .filter((c) => c.status === 'published')
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      tradeRecords: db.tradeRecords
        .filter((t) => t.status === 'published')
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      siteSections: db.siteSections
        .filter((s) => s.visible)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      siteContent: mergeSiteContent(db.siteContent),
      lastPublishedAt: db.lastPublishedAt,
      lastSavedAt: db.lastSavedAt,
    };
  }

  public async getAllContent(): Promise<CMSDatabase> {
    await this.ensureInitialized();
    return {
      heroConfig: this.database.heroConfig,
      brandProjects: [...this.database.brandProjects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      videoProjects: [...this.database.videoProjects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      tradingCategories: [...this.database.tradingCategories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      tradeRecords: [...this.database.tradeRecords].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      siteSections: [...this.database.siteSections].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      siteContent: mergeSiteContent(this.database.siteContent),
      lastPublishedAt: this.database.lastPublishedAt,
      lastSavedAt: this.database.lastSavedAt,
    };
  }

  public async saveContent(patch: Partial<CMSDatabase>): Promise<CMSDatabase> {
    await this.ensureInitialized();
    const now = new Date().toISOString();
    const updated: CMSDatabase = {
      ...this.database,
      ...patch,
      siteContent: patch.siteContent
        ? mergeSiteContent(patch.siteContent)
        : mergeSiteContent(this.database.siteContent),
      lastSavedAt: now,
    };
    await this.persist(updated);
    return updated;
  }

  public async publishAll(): Promise<CMSDatabase> {
    await this.ensureInitialized();
    const now = new Date().toISOString();
    const db = this.database;
    const published: CMSDatabase = {
      ...db,
      brandProjects: db.brandProjects.map((p) => ({ ...p, status: 'published' })),
      videoProjects: db.videoProjects.map((p) => ({ ...p, status: 'published' })),
      tradingCategories: db.tradingCategories.map((c) => ({ ...c, status: 'published' })),
      tradeRecords: db.tradeRecords.map((t) => ({ ...t, status: 'published' })),
      lastPublishedAt: now,
      lastSavedAt: now,
    };
    await this.persist(published);
    return published;
  }

  public async setItemStatus(
    collection: 'brandProjects' | 'videoProjects' | 'tradingCategories' | 'tradeRecords',
    id: string,
    status: 'draft' | 'published'
  ): Promise<CMSDatabase> {
    await this.ensureInitialized();
    const db = { ...this.database };
    const items = (db[collection] as Array<{ id: string; status: 'draft' | 'published' }>).map(
      (item) => (item.id === id ? { ...item, status } : item)
    );
    (db as any)[collection] = items;
    if (status === 'published') {
      db.lastPublishedAt = new Date().toISOString();
    }
    db.lastSavedAt = new Date().toISOString();
    await this.persist(db);
    return db;
  }

  public async reorderCollection(
    collection: 'brandProjects' | 'videoProjects' | 'tradingCategories' | 'tradeRecords' | 'siteSections',
    orderedIds: string[]
  ): Promise<CMSDatabase> {
    await this.ensureInitialized();
    const db = { ...this.database };
    const items = db[collection] as Array<{ id: string; order: number }>;
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const reordered: any[] = [];

    orderedIds.forEach((id, index) => {
      const found = itemMap.get(id);
      if (found) {
        reordered.push({ ...found, order: index });
        itemMap.delete(id);
      }
    });

    itemMap.forEach((item) => {
      reordered.push({ ...item, order: reordered.length });
    });

    (db as any)[collection] = reordered;
    db.lastSavedAt = new Date().toISOString();
    await this.persist(db);
    return db;
  }

  public async saveUploadedFile(
    filename: string,
    buffer: Buffer,
    providedMime?: string
  ): Promise<{ url: string; filename: string; size: number; mimeType: string; storage?: 'supabase' | 'local' }> {
    await this.ensureInitialized();
    let ext = path.extname(filename).toLowerCase();

    // Auto-detect extension from magic bytes if missing or generic
    if (!ext || ext === '.' || ext === '.bin') {
      if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
        ext = '.png';
      } else if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        ext = '.jpg';
      } else if (buffer.length >= 4 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
        ext = '.gif';
      } else if (buffer.length >= 12 && buffer.toString('utf-8', 0, 4) === 'RIFF' && buffer.toString('utf-8', 8, 12) === 'WEBP') {
        ext = '.webp';
      } else if (buffer.length >= 4 && (buffer.toString('utf-8', 0, 5) === '<?xml' || buffer.toString('utf-8', 0, 4) === '<svg')) {
        ext = '.svg';
      } else if (providedMime) {
        if (providedMime.includes('png')) ext = '.png';
        else if (providedMime.includes('jpeg') || providedMime.includes('jpg')) ext = '.jpg';
        else if (providedMime.includes('webp')) ext = '.webp';
        else if (providedMime.includes('gif')) ext = '.gif';
        else if (providedMime.includes('svg')) ext = '.svg';
        else if (providedMime.includes('mp4')) ext = '.mp4';
        else if (providedMime.includes('webm')) ext = '.webm';
        else if (providedMime.includes('quicktime')) ext = '.mov';
        else ext = '.png';
      } else {
        ext = '.png';
      }
    }

    const cleanBase =
      path.basename(filename, path.extname(filename)).replace(/[^a-zA-Z0-9_-]/g, '_') || 'asset';
    const uniqueName = `${cleanBase}_${Date.now()}${ext}`;

    const mimeMap: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.mov': 'video/quicktime',
    };
    const resolvedMime = mimeMap[ext] || providedMime || 'application/octet-stream';

    // When Supabase is configured, upload directly to permanent public Supabase Storage CDN
    if (this.cloud.isConfigured()) {
      const uploaded = await this.cloud.uploadFile(uniqueName, buffer, resolvedMime);
      return { ...uploaded, storage: 'supabase' };
    }

    // Local fallback (development without Supabase credentials)
    const targetPath = path.join(this.uploadsDir, uniqueName);
    fs.writeFileSync(targetPath, buffer);

    return {
      url: `/uploads/${uniqueName}`,
      filename: uniqueName,
      size: buffer.length,
      mimeType: resolvedMime,
      storage: 'local',
    };
  }

  public async listMedia(): Promise<
    Array<{ url: string; name: string; size: number; mtime: string }>
  > {
    await this.ensureInitialized();
    const files: Array<{ url: string; name: string; size: number; mtime: string }> = [];

    // 1. Include permanent Supabase Storage assets when configured
    if (this.cloud.isConfigured()) {
      const cloudFiles = await this.cloud.listMedia();
      files.push(...cloudFiles);
    }

    // 2. Include local public/uploads (for local dev or pre-committed uploads)
    if (fs.existsSync(this.uploadsDir)) {
      const names = fs.readdirSync(this.uploadsDir);
      for (const name of names) {
        const full = path.join(this.uploadsDir, name);
        const st = fs.statSync(full);
        if (st.isFile()) {
          files.push({
            url: `/uploads/${name}`,
            name,
            size: st.size,
            mtime: st.mtime.toISOString(),
          });
        }
      }
    }

    // 3. Include curated public/images
    const imagesDir = path.join(this.projectRoot, 'public', 'images');
    if (fs.existsSync(imagesDir)) {
      const names = fs.readdirSync(imagesDir);
      for (const name of names) {
        const full = path.join(imagesDir, name);
        const st = fs.statSync(full);
        if (st.isFile()) {
          files.push({
            url: `/images/${name}`,
            name,
            size: st.size,
            mtime: st.mtime.toISOString(),
          });
        }
      }
    }

    return files.sort((a, b) => (a.mtime > b.mtime ? -1 : 1));
  }
}
