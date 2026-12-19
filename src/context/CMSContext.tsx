import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import type { CMSDatabase } from '../types';
import {
  INITIAL_HERO_CONFIG,
  INITIAL_BRAND_PROJECTS,
  INITIAL_VIDEO_PROJECTS,
  INITIAL_TRADING_CATEGORIES,
  INITIAL_TRADE_RECORDS,
  INITIAL_SITE_SECTIONS,
  INITIAL_SITE_CONTENT,
  mergeSiteContent,
} from '../data/initialCmsData';
import { cmsUrl, cmsBaseHeaders } from '../config/cmsApi';

const DEFAULT_FETCH_TIMEOUT_MS = 15000;
const UPLOAD_FETCH_TIMEOUT_MS = 60000;

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

const DEFAULT_DATABASE: CMSDatabase = {
  heroConfig: INITIAL_HERO_CONFIG,
  brandProjects: INITIAL_BRAND_PROJECTS,
  videoProjects: INITIAL_VIDEO_PROJECTS,
  tradingCategories: INITIAL_TRADING_CATEGORIES,
  tradeRecords: INITIAL_TRADE_RECORDS,
  siteSections: INITIAL_SITE_SECTIONS,
  siteContent: INITIAL_SITE_CONTENT,
};

export interface CMSContextType {
  database: CMSDatabase;
  isLoading: boolean;
  isSaving: boolean;
  hasUnsavedChanges: boolean;
  isAdmin: boolean;
  adminToken: string | null;
  previewMode: 'published' | 'draft';
  setPreviewMode: (mode: 'published' | 'draft') => void;
  login: (password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  saveDraft: (patch: Partial<CMSDatabase>, options?: { immediate?: boolean }) => Promise<boolean>;
  flushSave: () => Promise<boolean>;
  publishAll: () => Promise<boolean>;
  setItemStatus: (
    collection: 'brandProjects' | 'videoProjects' | 'tradingCategories' | 'tradeRecords',
    id: string,
    status: 'draft' | 'published'
  ) => Promise<boolean>;
  reorder: (
    collection: 'brandProjects' | 'videoProjects' | 'tradingCategories' | 'tradeRecords' | 'siteSections',
    orderedIds: string[]
  ) => Promise<boolean>;
  uploadMedia: (
    fileOrName: File | string,
    dataUrl?: string
  ) => Promise<{ url: string; filename: string; size?: number; mimeType?: string } | null>;
  fetchMediaList: () => Promise<Array<{ url: string; name: string; size: number; mtime: string }>>;
  refreshContent: () => Promise<void>;
  selectedComponentId: string | null;
  setSelectedComponentId: (id: string | null) => void;
}

export const CMSContext = createContext<CMSContextType | null>(null);

export const CMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [database, setDatabase] = useState<CMSDatabase>(DEFAULT_DATABASE);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(() => {
    return localStorage.getItem('ods_admin_token');
  });
  const [isAdmin, setIsAdmin] = useState(false);
  const [previewMode, setPreviewMode] = useState<'published' | 'draft'>('draft');
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>('site-branding');

  // Refs to eliminate rapid-typing network race conditions
  const databaseRef = useRef<CMSDatabase>(DEFAULT_DATABASE);
  const pendingPatchRef = useRef<Partial<CMSDatabase>>({});
  const pendingResolversRef = useRef<Array<(ok: boolean) => void>>([]);
  const debounceTimerRef = useRef<number | null>(null);
  const saveSeqRef = useRef<number>(0);

  useEffect(() => {
    databaseRef.current = database;
  }, [database]);

  const resolvePendingWaiters = useCallback((ok: boolean) => {
    const waiters = pendingResolversRef.current;
    if (waiters.length === 0) return;
    pendingResolversRef.current = [];
    waiters.forEach((resolve) => resolve(ok));
  }, []);

  // Keep browser favicon & Apple touch icon synced to the CMS brand logo
  const brandLogoHref = database.siteContent?.branding?.logoImage || '/images/ods-logo.png';
  useEffect(() => {
    if (typeof document === 'undefined' || !brandLogoHref) return;
    const ids = ['app-favicon', 'app-shortcut-icon', 'app-apple-icon'];
    ids.forEach((id) => {
      const linkEl = document.getElementById(id) as HTMLLinkElement | null;
      if (linkEl && linkEl.getAttribute('href') !== brandLogoHref) {
        linkEl.setAttribute('href', brandLogoHref);
      }
    });
  }, [brandLogoHref]);

  // Verify stored token on boot
  useEffect(() => {
    if (!adminToken) {
      setIsAdmin(false);
      return;
    }
    const controller = new AbortController();
    fetchWithTimeout(
      cmsUrl('/auth/verify'),
      {
        headers: cmsBaseHeaders(adminToken),
        signal: controller.signal,
      },
      10000
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.ok) {
          setIsAdmin(true);
        } else {
          setIsAdmin(false);
          setAdminToken(null);
          localStorage.removeItem('ods_admin_token');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIsAdmin(false);
        }
      });
    return () => controller.abort();
  }, [adminToken]);

  const refreshContent = useCallback(async () => {
    try {
      setIsLoading(true);
      const headers = cmsBaseHeaders(adminToken, { Accept: 'application/json' });
      const url =
        adminToken && previewMode === 'draft'
          ? cmsUrl('/content?all=true')
          : cmsUrl('/content');

      const res = await fetchWithTimeout(url, { headers });
      if (res.ok) {
        const data = (await res.json()) as CMSDatabase;
        const normalized: CMSDatabase = {
          ...DEFAULT_DATABASE,
          ...data,
          siteSections:
            data.siteSections && data.siteSections.length > 0
              ? data.siteSections
              : INITIAL_SITE_SECTIONS,
          siteContent: mergeSiteContent(data.siteContent),
        };
        databaseRef.current = normalized;
        setDatabase(normalized);
      }
    } catch (err) {
      console.error('[CMS Context] Failed to fetch content:', err);
    } finally {
      setIsLoading(false);
    }
  }, [adminToken, previewMode]);

  useEffect(() => {
    void refreshContent();
  }, [refreshContent]);

  const sendPatchToServer = useCallback(
    async (patchToSend: Partial<CMSDatabase>): Promise<boolean> => {
      if (!adminToken || Object.keys(patchToSend).length === 0) return true;
      const mySeq = ++saveSeqRef.current;
      setIsSaving(true);
      try {
        const res = await fetchWithTimeout(cmsUrl('/save'), {
          method: 'POST',
          headers: cmsBaseHeaders(adminToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify(patchToSend),
        });
        if (res.ok) {
          const data = await res.json();
          // Only hydrate from server if no newer local edits happened while in-flight
          if (mySeq === saveSeqRef.current) {
            if (data.database) {
              const normalized: CMSDatabase = {
                ...DEFAULT_DATABASE,
                ...data.database,
                siteSections:
                  data.database.siteSections && data.database.siteSections.length > 0
                    ? data.database.siteSections
                    : databaseRef.current.siteSections,
                siteContent: mergeSiteContent(data.database.siteContent),
              };
              databaseRef.current = normalized;
              setDatabase(normalized);
            }
            if (Object.keys(pendingPatchRef.current).length === 0) {
              setHasUnsavedChanges(false);
            }
          }
          return true;
        }
        return false;
      } catch (err) {
        console.error('[CMS] Save failed:', err);
        return false;
      } finally {
        if (mySeq === saveSeqRef.current) {
          setIsSaving(false);
        }
      }
    },
    [adminToken]
  );

  const flushSave = useCallback(async (): Promise<boolean> => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const patch = pendingPatchRef.current;
    pendingPatchRef.current = {};
    let ok: boolean;
    if (Object.keys(patch).length === 0) {
      // Explicitly persist current full database snapshot if user clicked Save Draft
      const snapshot: Partial<CMSDatabase> = {
        heroConfig: databaseRef.current.heroConfig,
        brandProjects: databaseRef.current.brandProjects,
        videoProjects: databaseRef.current.videoProjects,
        tradingCategories: databaseRef.current.tradingCategories,
        tradeRecords: databaseRef.current.tradeRecords,
        siteSections: databaseRef.current.siteSections,
        siteContent: databaseRef.current.siteContent,
      };
      ok = await sendPatchToServer(snapshot);
    } else {
      ok = await sendPatchToServer(patch);
    }
    resolvePendingWaiters(ok);
    return ok;
  }, [sendPatchToServer, resolvePendingWaiters]);

  const login = useCallback(async (password: string) => {
    try {
      const res = await fetchWithTimeout(cmsUrl('/auth/login'), {
        method: 'POST',
        headers: cmsBaseHeaders(null, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.token) {
        setAdminToken(data.token);
        localStorage.setItem('ods_admin_token', data.token);
        setIsAdmin(true);
        return { success: true };
      }
      return { success: false, error: data.error || 'Authentication failed' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error during login' };
    }
  }, []);

  const logout = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingPatchRef.current = {};
    resolvePendingWaiters(false);
    setHasUnsavedChanges(false);
    setAdminToken(null);
    setIsAdmin(false);
    localStorage.removeItem('ods_admin_token');
  }, [resolvePendingWaiters]);

  const saveDraft = useCallback(
    async (
      patch: Partial<CMSDatabase>,
      options?: { immediate?: boolean }
    ): Promise<boolean> => {
      if (!adminToken) return false;

      // 1. Apply immediately to local state so typing feels instantaneous
      const nextDb: CMSDatabase = {
        ...databaseRef.current,
        ...patch,
        lastSavedAt: new Date().toISOString(),
      };
      databaseRef.current = nextDb;
      setDatabase(nextDb);
      setHasUnsavedChanges(true);

      // 2. Accumulate patch
      pendingPatchRef.current = {
        ...pendingPatchRef.current,
        ...patch,
      };

      // Invalidate any older in-flight response
      saveSeqRef.current++;

      if (options?.immediate) {
        if (debounceTimerRef.current !== null) {
          window.clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
        }
        const toSend = pendingPatchRef.current;
        pendingPatchRef.current = {};
        const ok = await sendPatchToServer(toSend);
        resolvePendingWaiters(ok);
        return ok;
      }

      // 3. Debounce rapid keystrokes into clean single network sync (350ms)
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      return new Promise<boolean>((resolve) => {
        pendingResolversRef.current.push(resolve);
        debounceTimerRef.current = window.setTimeout(async () => {
          debounceTimerRef.current = null;
          const toSend = pendingPatchRef.current;
          pendingPatchRef.current = {};
          const ok = await sendPatchToServer(toSend);
          resolvePendingWaiters(ok);
        }, 350);
      });
    },
    [adminToken, sendPatchToServer, resolvePendingWaiters]
  );

  const publishAll = useCallback(async (): Promise<boolean> => {
    if (!adminToken) return false;
    setIsSaving(true);
    try {
      // Ensure any debounced draft edits are saved to Supabase before publishing
      if (debounceTimerRef.current !== null || Object.keys(pendingPatchRef.current).length > 0) {
        await flushSave();
      }

      const res = await fetchWithTimeout(cmsUrl('/publish'), {
        method: 'POST',
        headers: cmsBaseHeaders(adminToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ all: true }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.database) {
          const normalized: CMSDatabase = {
            ...DEFAULT_DATABASE,
            ...data.database,
            siteContent: mergeSiteContent(data.database.siteContent),
          };
          databaseRef.current = normalized;
          setDatabase(normalized);
        }
        setHasUnsavedChanges(false);
        return true;
      }
      return false;
    } catch (err) {
      console.error('[CMS] Publish all failed:', err);
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [adminToken, flushSave]);

  const setItemStatus = useCallback(
    async (
      collection: 'brandProjects' | 'videoProjects' | 'tradingCategories' | 'tradeRecords',
      id: string,
      status: 'draft' | 'published'
    ): Promise<boolean> => {
      if (!adminToken) return false;
      try {
        const endpoint = status === 'draft' ? '/unpublish' : '/publish';
        const res = await fetchWithTimeout(cmsUrl(endpoint), {
          method: 'POST',
          headers: cmsBaseHeaders(adminToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ collection, id }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.database) {
            const normalized: CMSDatabase = {
              ...DEFAULT_DATABASE,
              ...data.database,
              siteContent: mergeSiteContent(data.database.siteContent),
            };
            databaseRef.current = normalized;
            setDatabase(normalized);
          }
          return true;
        }
        return false;
      } catch (err) {
        console.error('[CMS] Set status failed:', err);
        return false;
      }
    },
    [adminToken]
  );

  const reorder = useCallback(
    async (
      collection: 'brandProjects' | 'videoProjects' | 'tradingCategories' | 'tradeRecords' | 'siteSections',
      orderedIds: string[]
    ): Promise<boolean> => {
      if (!adminToken) return false;
      try {
        // Optimistic local reorder
        setDatabase((prev) => {
          const items = prev[collection] as any[];
          const map = new Map(items.map((i) => [i.id, i]));
          const reordered: any[] = [];
          orderedIds.forEach((id, idx) => {
            const item = map.get(id);
            if (item) {
              reordered.push({ ...item, order: idx });
              map.delete(id);
            }
          });
          map.forEach((item) => reordered.push({ ...item, order: reordered.length }));
          const next = { ...prev, [collection]: reordered };
          databaseRef.current = next;
          return next;
        });

        const res = await fetchWithTimeout(cmsUrl('/reorder'), {
          method: 'POST',
          headers: cmsBaseHeaders(adminToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ collection, orderedIds }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.database) {
            const normalized: CMSDatabase = {
              ...DEFAULT_DATABASE,
              ...data.database,
              siteContent: mergeSiteContent(data.database.siteContent),
            };
            databaseRef.current = normalized;
            setDatabase(normalized);
          }
          return true;
        }
        return false;
      } catch (err) {
        console.error('[CMS] Reorder failed:', err);
        return false;
      }
    },
    [adminToken]
  );

  const uploadMedia = useCallback(
    async (
      fileOrName: File | string,
      dataUrl?: string
    ): Promise<{ url: string; filename: string; size?: number; mimeType?: string } | null> => {
      try {
        const headers = cmsBaseHeaders(adminToken);

        let res: Response;
        if (fileOrName instanceof File) {
          const formData = new FormData();
          formData.append('file', fileOrName, fileOrName.name);
          res = await fetchWithTimeout(
            cmsUrl('/media/upload'),
            {
              method: 'POST',
              headers,
              body: formData,
            },
            UPLOAD_FETCH_TIMEOUT_MS
          );
        } else {
          headers['Content-Type'] = 'application/json';
          res = await fetchWithTimeout(
            cmsUrl('/media/upload'),
            {
              method: 'POST',
              headers,
              body: JSON.stringify({ filename: fileOrName, dataUrl }),
            },
            UPLOAD_FETCH_TIMEOUT_MS
          );
        }

        if (res.ok) {
          const data = await res.json();
          return {
            url: data.url,
            filename: data.filename,
            size: data.size,
            mimeType: data.mimeType,
          };
        }
        return null;
      } catch (err) {
        console.error('[CMS] Media upload error:', err);
        return null;
      }
    },
    [adminToken]
  );

  const fetchMediaList = useCallback(async (): Promise<
    Array<{ url: string; name: string; size: number; mtime: string }>
  > => {
    try {
      const res = await fetchWithTimeout(cmsUrl('/media'), {
        headers: cmsBaseHeaders(adminToken),
      });
      if (res.ok) {
        const data = await res.json();
        return data.media || [];
      }
    } catch (err) {
      console.error('[CMS] Failed to fetch media list:', err);
    }
    return [];
  }, [adminToken]);

  const contextValue = useMemo<CMSContextType>(
    () => ({
      database,
      isLoading,
      isSaving,
      hasUnsavedChanges,
      isAdmin,
      adminToken,
      previewMode,
      setPreviewMode,
      login,
      logout,
      saveDraft,
      flushSave,
      publishAll,
      setItemStatus,
      reorder,
      uploadMedia,
      fetchMediaList,
      refreshContent,
      selectedComponentId,
      setSelectedComponentId,
    }),
    [
      database,
      isLoading,
      isSaving,
      hasUnsavedChanges,
      isAdmin,
      adminToken,
      previewMode,
      login,
      logout,
      saveDraft,
      flushSave,
      publishAll,
      setItemStatus,
      reorder,
      uploadMedia,
      fetchMediaList,
      refreshContent,
      selectedComponentId,
    ]
  );

  return <CMSContext.Provider value={contextValue}>{children}</CMSContext.Provider>;
};

export function useCMS() {
  const ctx = useContext(CMSContext);
  if (!ctx) {
    throw new Error('useCMS must be used within a CMSProvider');
  }
  return ctx;
}
