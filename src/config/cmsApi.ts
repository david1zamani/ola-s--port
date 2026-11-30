/**
 * Supabase Edge Function CMS API configuration.
 * All portfolio content and uploaded media are persisted permanently in Supabase
 * (Postgres `public.cms_store` + Storage bucket `portfolio-media`), so the frontend
 * runs as a 100% static SPA with zero dependency on Render or an ephemeral Node server.
 */
export const CMS_API_BASE = (
  import.meta.env.VITE_CMS_API_URL ||
  'https://wkeaoogkezfxaoaluhhw.supabase.co/functions/v1/cms-api'
).replace(/\/+$/, '');

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_PvwnfwfrYsaCaw7ugILgsw_c-Yv0owy';

export function cmsUrl(subPath: string): string {
  const normalized = subPath.startsWith('/') ? subPath : `/${subPath}`;
  return `${CMS_API_BASE}${normalized}`;
}

export function cmsBaseHeaders(
  adminToken?: string | null,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    ...(extra || {}),
  };
  if (adminToken) {
    headers['Authorization'] = `Bearer ${adminToken}`;
  }
  return headers;
}
