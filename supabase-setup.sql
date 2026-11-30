-- ============================================================================
-- ODS Visual Editorial CMS — One-Time Supabase Setup
-- Run this once in your Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

create table if not exists public.cms_store (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (only the server's service_role key can read/write)
alter table public.cms_store enable row level security;

-- Note: Your public media storage bucket ("portfolio-media") is created
-- automatically by the backend when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
-- are set on Render.
