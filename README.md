# Bon Voyage — Couple Travel Wishlist

Web daftar tempat yang mau dikunjungi berdua: wishlist, rencana, dan riwayat kunjungan lengkap dengan peta.

- **Desain:** Stitch project “Bon Voyage Travel Dashboard” (`1038008638127643843`), screen _Bon Voyage — Wishlist_ (`node_3421390939669364828`) — sidebar, hero “My Wishlist”, kartu tempat, panel promo Mochi. Font Raleway + Rubik, warna primary `#FA9164`.
- **Stack:** Next.js (App Router) + TypeScript + Tailwind CSS + Leaflet/OpenStreetMap.

## Menjalankan

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # verifikasi produksi
```

## Data

Fase 1 memakai store lokal `data/places.json` (lapisan di `src/lib/store.ts`) supaya bisa jalan tanpa kredensial cloud. Isi awal adalah 6 tempat contoh dari desain.

### Import dari spreadsheet kamu

Export spreadsheet Google Sheets sebagai **.xlsx** atau **File → Download → CSV**, lalu:

```bash
npm run import:sheet -- <path-file.xlsx|csv>
```

Header yang dipetakan persis seperti sheet kamu: `No, Nama Tempat, Maps Tempat, Pemilih Tempat, Progress, Catatan`. Kolom Review dan Link Dokumentasi di spreadsheet diabaikan. Nilai Progress yang dikenal: `Belum visit` → wishlist, `Rencana visit` → planned, `Sudah visit` → visited. Link Google Maps di-resolve otomatis untuk mengambil koordinat pin peta; yang gagal ter-parse akan dilaporkan dan bisa diisi manual lewat form **Ubah Tempat**.

## Fase berikutnya (belum dikerjakan)

- [ ] Migrasi store dari JSON lokal ke **Supabase/Postgres** + deploy Vercel
- [ ] Login Google + allowlist dua email (CRUD hanya untuk berdua; publik hanya melihat)
- [ ] AI chat scoped rekomendasi tempat (tool-only, grounding dari data, rate-limit harian + auto-block)

## AI Chat (Fase AI)

Widget chat publik di kanan bawah. Server hanya menjawab soal tempat yang ada di
daftar (grounding dari `data/places.json`), pertanyaan di luar tema ditolak
template, dan pengunjung anonim dibatasi 30 pesan/hari per IP (burst 10/menit
kena jeda 60 detik; kuota harian habis terkunci sampai reset tengah malam UTC).
Token bypass opsional untuk kalian berdua lewat `AI_CHAT_BYPASS_TOKEN`.

Konfigurasi lewat environment server (lihat `.env.example`):

```bash
# contoh: FreeLLMAPI lokal (server yang sama dengan OpenCode kamu)
AI_BASE_URL=http://localhost:3001/v1
AI_API_KEY=<key-freellmapi-kamu>
AI_MODEL=auto
```

Tanpa `AI_API_KEY`, endpoint chat membalas 503 — UI tetap tampil.

## Login Google + Allowlist (Fase Auth)

- Pengunjung tanpa login dan akun Google lain: hanya bisa **melihat** halaman
  Wishlist (read-only) dan bertanya ke AI publik. Tombol CRUD disembunyikan
  dan server action-nya menolak.
- **Kelola Tempat, Catur Berdua, dan Settings khusus berdua**: dibuka hanya
  untuk email yang terdaftar di `COUPLE_EMAILS`.
- Setup sekali: buat project Supabase → Authentication → Providers → Google
  (pakai OAuth client dari Google Cloud, redirect URL
  `https://<project-ref>.supabase.co/auth/v1/callback` dan
  `<domain-kamu>/auth/callback`) → set env di `.env.local` / Vercel:
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `COUPLE_EMAILS=email-khisan,email-alya`.
- Tanpa env Supabase, app tetap jalan mode lokal tanpa login (semua menu terbuka).

- Di halaman `/login` ada pilihan **Masuk sebagai Tamu** (langsung ke
  wishlist read-only) di samping Login Google — akun Google lain yang login
  pun tetap read-only, hanya `COUPLE_EMAILS` yang bisa CRUD.
