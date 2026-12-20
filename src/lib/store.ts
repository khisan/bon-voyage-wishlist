import { promises as fs } from "fs";
import path from "path";
import type { Place } from "./types";
import { parseCoordsFromMapsUrl } from "./gmaps";
import {
  useSupabaseStore,
  listPlacesSupabase,
  replaceAllPlacesSupabase,
  createPlaceSupabase,
  updatePlaceSupabase,
  deletePlaceSupabase,
  deleteManySupabase,
  deleteAllSupabase,
} from "@/lib/supabase/store";

/**
 * Store facade — Fase 2 (Supabase Postgres + fallback JSON lokal).
 *
 * Kalau Supabase URL/ANON_KEY + SUPABASE_SERVICE_ROLE_KEY semua di-set,
 * data dibaca/ditulis ke tabel `places` di Postgres (berjalan di Cloudflare Pages).
 * Kalau tidak, fallback ke file JSON lokal (dev lokal tanpa Supabase).
 */
const DATA_FILE = path.join(process.cwd(), "data", "places.json");

async function savePlaces(places: Place[]): Promise<void> {
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  await fs.writeFile(tmp, JSON.stringify(places, null, 2) + "\n", "utf-8");
  await fs.rename(tmp, DATA_FILE);
}

export async function listPlaces(): Promise<Place[]> {
  if (useSupabaseStore()) return listPlacesSupabase();
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Place[];
    return [...parsed].sort((a, b) => a.urutan - b.urutan);
  } catch {
    return [];
  }
}

export async function replaceAllPlaces(places: Place[]): Promise<void> {
  if (useSupabaseStore()) {
    await replaceAllPlacesSupabase(places);
    return;
  }
  await savePlaces(places);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export type PlaceInput = Omit<Place, "id" | "urutan" | "createdAt">;

export async function createPlace(input: PlaceInput): Promise<Place> {
  if (useSupabaseStore()) return createPlaceSupabase(input);
  const places = await listPlaces();
  const coords = parseCoordsFromMapsUrl(input.mapsUrl);
  const place: Place = {
    ...input,
    id: `${slugify(input.nama) || "tempat"}-${Date.now().toString(36)}`,
    urutan: (places.reduce((m, p) => Math.max(m, p.urutan), 0) + 1) * 10,
    lat: input.lat ?? coords?.lat ?? null,
    lng: input.lng ?? coords?.lng ?? null,
    createdAt: new Date().toISOString(),
  };
  places.push(place);
  await savePlaces(places);
  return place;
}

export async function updatePlace(id: string, input: PlaceInput): Promise<Place | null> {
  if (useSupabaseStore()) return updatePlaceSupabase(id, input);
  const places = await listPlaces();
  const idx = places.findIndex((p) => p.id === id);
  if (idx < 0) return null;
  const coords = parseCoordsFromMapsUrl(input.mapsUrl);
  const updated: Place = {
    ...places[idx],
    ...input,
    lat: input.lat ?? coords?.lat ?? places[idx].lat,
    lng: input.lng ?? coords?.lng ?? places[idx].lng,
  };
  places[idx] = updated;
  await savePlaces(places);
  return updated;
}

export async function deletePlace(id: string): Promise<boolean> {
  if (useSupabaseStore()) return deletePlaceSupabase(id);
  const places = await listPlaces();
  const next = places.filter((p) => p.id !== id);
  if (next.length === places.length) return false;
  await savePlaces(next);
  return true;
}

export async function deleteMany(ids: string[]): Promise<void> {
  if (useSupabaseStore()) {
    await deleteManySupabase(ids);
    return;
  }
  const places = await listPlaces();
  await savePlaces(places.filter((p) => !ids.includes(p.id)));
}

export async function deleteAll(): Promise<void> {
  if (useSupabaseStore()) {
    await deleteAllSupabase();
    return;
  }
  await savePlaces([]);
}
