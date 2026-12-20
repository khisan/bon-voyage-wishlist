-- Migrasi tabel places untuk Bon Voyage (Supabase Postgres)
-- Jalankan di Supabase SQL Editor.
-- Pastikan SUPABASE_SERVICE_ROLE_KEY di-set di .env / Cloudflare Pages env
-- agar server action bisa menulis ke tabel ini (bypass RLS).

CREATE TABLE IF NOT EXISTS public.places (
  id text PRIMARY KEY,
  urutan integer NOT NULL DEFAULT 0,
  nama text NOT NULL,
  kota text NOT NULL DEFAULT '',
  negara text NOT NULL DEFAULT '',
  lat double precision,
  lng double precision,
  "mapsUrl" text NOT NULL DEFAULT '',
  pengusul text NOT NULL DEFAULT 'Khisan',
  status text NOT NULL DEFAULT 'wishlist',
  rating double precision,
  "fotoUrl" text,
  catatan text NOT NULL DEFAULT '',
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

-- Index untuk urutan dan status (bisa dibantu pagination di masa depan)
CREATE INDEX IF NOT EXISTS idx_places_urutan ON public.places (urutan);
CREATE INDEX IF NOT EXISTS idx_places_status ON public.places (status);

-- RLS di-off karena pakai service role key (bypass RLS).
-- Kalau ingin pakai RLS + anon key, aktifkan di sini dan atur policy.
ALTER TABLE public.places DISABLE ROW LEVEL SECURITY;

-- Berikan hak akses penuh ke tabel places (service role dan authenticated)
GRANT ALL ON public.places TO authenticated;
GRANT ALL ON public.places TO service_role;
