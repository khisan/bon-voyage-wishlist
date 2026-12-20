/**
 * Store Fase 2 (Supabase Postgres) untuk tabel `places`.
 * Digunakan store.ts sebagai facade: kalau Supabase + service role dikonfigurasi,
 * data dibaca/ditulis ke Postgres. Kalau tidak, fallback ke file JSON lokal.
 */
import { createServiceClient, isServiceRoleConfigured } from "./server";
import type { Place } from "@/lib/types";
import type { PlaceInput } from "@/lib/store";

const TABLE = "places";

function normalizePlace(row: unknown): Place {
  const r = row as Record<string, unknown>;
  return {
    id: String(r.id ?? ""),
    urutan: Number(r.urutan ?? 0) || 0,
    nama: String(r.nama ?? ""),
    kota: String(r.kota ?? ""),
    negara: String(r.negara ?? ""),
    lat: r.lat == null ? null : Number(r.lat),
    lng: r.lng == null ? null : Number(r.lng),
    mapsUrl: String(r.mapsUrl ?? ""),
    pengusul: String(r.pengusul ?? ""),
    status: (r.status as Place["status"]) ?? "wishlist",
    rating: r.rating == null ? null : Number(r.rating),
    fotoUrl: r.fotoUrl == null ? undefined : String(r.fotoUrl) || undefined,
    catatan: String(r.catatan ?? ""),
    createdAt: String(r.createdAt ?? new Date().toISOString()),
  };
}

/** Kalau Supabase + service role aktif, gunakan Postgres. */
export function useSupabaseStore(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export async function listPlacesSupabase(): Promise<Place[]> {
  const supabase = await createServiceClient();
  const { data, error } = await supabase
    .from(TABLE)
    .select("*")
    .order("urutan", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(normalizePlace);
}

export async function replaceAllPlacesSupabase(places: Place[]): Promise<void> {
  const supabase = await createServiceClient();
  // Hapus semua lalu masukan ulang (transaksi sederhana untuk app pasangan).
  await supabase.from(TABLE).delete().neq("id", "");
  if (places.length > 0) {
    const { error } = await supabase.from(TABLE).insert(
      places.map((p) => ({
        id: p.id,
        urutan: p.urutan,
        nama: p.nama,
        kota: p.kota,
        negara: p.negara,
        lat: p.lat,
        lng: p.lng,
        mapsUrl: p.mapsUrl,
        pengusul: p.pengusul,
        status: p.status,
        rating: p.rating,
        fotoUrl: p.fotoUrl ?? null,
        catatan: p.catatan,
        createdAt: p.createdAt,
      }))
    );
    if (error) throw error;
  }
}

export async function createPlaceSupabase(input: PlaceInput): Promise<Place> {
  const supabase = await createServiceClient();
  const existing = await listPlacesSupabase();
  const place: Place = {
    ...input,
    id: `${(input.nama ? input.nama.toLowerCase().replace(/[^a-z0-9]+/g, "-") : "tempat")}-${Date.now().toString(36)}`,
    urutan:
      (existing.reduce((m, p) => Math.max(m, p.urutan), 0) + 1) * 10,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    fotoUrl: input.fotoUrl ?? undefined,
    catatan: input.catatan,
    createdAt: new Date().toISOString(),
  };
  const { error } = await supabase.from(TABLE).insert([
    {
      id: place.id,
      urutan: place.urutan,
      nama: place.nama,
      kota: place.kota,
      negara: place.negara,
      lat: place.lat,
      lng: place.lng,
      mapsUrl: place.mapsUrl,
      pengusul: place.pengusul,
      status: place.status,
      rating: place.rating,
      fotoUrl: place.fotoUrl ?? null,
      catatan: place.catatan,
      createdAt: place.createdAt,
    },
  ]);
  if (error) throw error;
  return place;
}

export async function updatePlaceSupabase(
  id: string,
  input: PlaceInput
): Promise<Place | null> {
  const supabase = await createServiceClient();
  const { data: before } = await supabase
    .from(TABLE)
    .select("*")
    .eq("id", id)
    .single();
  if (!before) return null;

  const { data, error } = await supabase
    .from(TABLE)
    .update({
      nama: input.nama,
      kota: input.kota,
      negara: input.negara,
      lat: input.lat,
      lng: input.lng,
      mapsUrl: input.mapsUrl,
      pengusul: input.pengusul,
      status: input.status,
      rating: input.rating,
      fotoUrl: input.fotoUrl ?? null,
      catatan: input.catatan,
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return normalizePlace(data);
}

export async function deletePlaceSupabase(id: string): Promise<boolean> {
  const supabase = await createServiceClient();
  const { data: before } = await supabase
    .from(TABLE)
    .select("id")
    .eq("id", id)
    .single();
  if (!before) return false;
  const { error } = await supabase.from(TABLE).delete().eq("id", id);
  if (error) throw error;
  return true;
}

export async function deleteManySupabase(ids: string[]): Promise<void> {
  if (!ids?.length) return;
  const supabase = await createServiceClient();
  const { error } = await supabase.from(TABLE).delete().in("id", ids);
  if (error) throw error;
}

export async function deleteAllSupabase(): Promise<void> {
  const supabase = await createServiceClient();
  await supabase.from(TABLE).delete().neq("id", "");
}
