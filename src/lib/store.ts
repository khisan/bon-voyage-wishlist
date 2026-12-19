import { promises as fs } from "fs";
import path from "path";
import type { Place } from "./types";
import { parseCoordsFromMapsUrl } from "./gmaps";

/**
 * Store lokal Fase 1 (file JSON). Lapisan ini sengaja tipis:
 * nanti tinggal ditukar implementasinya ke Supabase tanpa mengubah UI/action.
 * Hanya dipakai di server (Server Component / Server Action).
 */
const DATA_FILE = path.join(process.cwd(), "data", "places.json");

export async function listPlaces(): Promise<Place[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Place[];
    return [...parsed].sort((a, b) => a.urutan - b.urutan);
  } catch {
    return [];
  }
}

async function savePlaces(places: Place[]): Promise<void> {
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  await fs.writeFile(tmp, JSON.stringify(places, null, 2) + "\n", "utf-8");
  await fs.rename(tmp, DATA_FILE);
}

export async function replaceAllPlaces(places: Place[]): Promise<void> {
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
  const places = await listPlaces();
  const next = places.filter((p) => p.id !== id);
  if (next.length === places.length) return false;
  await savePlaces(next);
  return true;
}

