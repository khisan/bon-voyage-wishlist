import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * Supabase Auth (Google) — hanya untuk login + allowlist di fase ini.
 * Database masih store lokal JSON; migrasi ke Postgres Supabase menyusul.
 * Kalau env belum diset, auth dianggap nonaktif (mode dev lokal semua terbuka).
 */
export function isSupabaseConfigured(): boolean {
  // `next dev` selalu bebas login walau env Supabase terisi (data tetap bisa
  // ke Supabase lewat store). Set BONVOYAGE_FORCE_AUTH=1 untuk menguji login lokal.
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BONVOYAGE_FORCE_AUTH !== "1"
  ) {
    return false;
  }
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function coupleEmails(): string[] {
  return (process.env.COUPLE_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }>
        ) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Dipanggil dari Server Component: abaikan, middleware yang me-refresh sesi.
          }
        },
      },
    }
  );
}

export async function getUserEmail(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user?.email ?? null;
  } catch {
    return null;
  }
}

/**
 * True kalau user yang login adalah salah satu dari COUPLE_EMAILS.
 * Kalau Supabase belum dikonfigurasi, kembalikan true (mode dev lokal terbuka seperti sebelumnya).
 * Untuk UI: gunakan isSupabaseConfigured() terpisah bila perlu membedakan mode lokal vs login asli.
 */
export async function isCoupleUser(): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  const email = await getUserEmail();
  return Boolean(email && coupleEmails().includes(email.toLowerCase()));
}

/**
 * Supabase client dengan service role key.
 * Bypass RLS, dipakai di server action untuk menulis data places ke Postgres
 * dan Storage. Sengaja pakai client polos (tanpa cookie sesi): client SSR akan
 * menimpa Authorization dengan token user yang login, sehingga request gagal
 * RLS di Storage walau key-nya service role.
 */
export async function createServiceClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.SUPABASE_SERVICE_ROLE_KEY as string,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

export function isServiceRoleConfigured(): boolean {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}
