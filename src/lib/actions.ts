"use server";

import { revalidatePath } from "next/cache";
import { parseCoordsFromMapsUrl } from "./gmaps";
import { createPlace, deletePlace, updatePlace, type PlaceInput } from "./store";
import { PENGUSUL_OPTIONS, type PlaceStatus } from "./types";

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

function num(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function inputFromForm(fd: FormData): PlaceInput {
  const statusRaw = str(fd, "status");
  return {
    nama: str(fd, "nama"),
    kota: str(fd, "kota"),
    negara: str(fd, "negara"),
    lat: num(fd, "lat"),
    lng: num(fd, "lng"),
    mapsUrl: str(fd, "mapsUrl"),
    pengusul: (PENGUSUL_OPTIONS as readonly string[]).includes(str(fd, "pengusul"))
      ? str(fd, "pengusul")
      : "Khisan",
    status: (["wishlist", "planned", "visited"].includes(statusRaw)
      ? statusRaw
      : "wishlist") as PlaceStatus,
    rating: num(fd, "rating"),
    catatan: str(fd, "catatan"),
  };
}

function queryTextFromMapsUrl(url: string): string {
  try {
    const u = new URL(url);
    const q = u.searchParams.get("query") || u.searchParams.get("q") || u.searchParams.get("destination");
    if (q) return q;
    const m = u.pathname.match(/\/place\/([^/@]+)/);
    if (m) return decodeURIComponent(m[1]).replace(/\+/g, " ");
  } catch {
    // abaikan, pakai fallback teks kosong
  }
  return "";
}

async function geocodeByText(text: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const u = new URL("https://nominatim.openstreetmap.org/search");
    u.searchParams.set("format", "jsonv2");
    u.searchParams.set("limit", "1");
    u.searchParams.set("q", text);
    u.searchParams.set("accept-language", "id");
    u.searchParams.set("addressdetails", "1");
    const res = await fetch(u, {
      headers: { "User-Agent": "BonVoyage/0.1 (couple travel wishlist)" },
    });
    if (!res.ok) return null;
    const j = (await res.json()) as Array<{ lat: string; lon: string }>;
    if (!j?.[0]) return null;
    const lat = parseFloat(j[0].lat);
    const lng = parseFloat(j[0].lon);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  } catch {
    return null;
  }
}

/**
 * Parse koordinat langsung; kalau link pendek ikuti redirect-nya di server;
 * kalau URL-nya format search (?query=...) yang tidak me-redirect, geocode teksnya.
 */
async function resolveCoordsFromUrl(url: string): Promise<{ lat: number; lng: number } | null> {
  const direct = parseCoordsFromMapsUrl(url);
  if (direct) return direct;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 BonVoyage/0.1" },
    });
    const redirected = parseCoordsFromMapsUrl(res.url);
    if (redirected) return redirected;
  } catch {
    // lanjut ke fallback teks
  }
  const text = queryTextFromMapsUrl(url);
  return text ? geocodeByText(text) : null;
}

/** Reverse geocode (OpenStreetMap/Nominatim, gratis) -> kota + negara. Best effort. */
async function reverseGeocode(lat: number, lng: number): Promise<{ kota: string; negara: string }> {
  try {
    const u = new URL("https://nominatim.openstreetmap.org/reverse");
    u.searchParams.set("format", "jsonv2");
    u.searchParams.set("lat", String(lat));
    u.searchParams.set("lon", String(lng));
    u.searchParams.set("accept-language", "id");
    const res = await fetch(u, {
      headers: { "User-Agent": "BonVoyage/0.1 (couple travel wishlist)" },
    });
    if (!res.ok) return { kota: "", negara: "" };
    const j = (await res.json()) as { address?: Record<string, string> };
    const a = j.address ?? {};
    return {
      kota: a.city || a.town || a.village || a.municipality || a.county || a.state || "",
      negara: a.country || "",
    };
  } catch {
    return { kota: "", negara: "" };
  }
}

/** Dipanggil form saat URL Maps ditempel/diubah: resolve link + geocode. */
export async function resolveMapsAction(url: string) {
  const clean = (url ?? "").trim();
  const empty = { lat: null as number | null, lng: null as number | null, kota: "", negara: "" };
  if (!clean) return empty;
  const coords = await resolveCoordsFromUrl(clean);
  if (!coords) return empty;
  const geo = await reverseGeocode(coords.lat, coords.lng);
  return { lat: coords.lat, lng: coords.lng, kota: geo.kota, negara: geo.negara };
}

/** Isi koordinat/kota/negara yang kosong saat simpan (termasuk dari link pendek). */
async function enrichInput(input: PlaceInput): Promise<PlaceInput> {
  let { lat, lng, kota, negara, mapsUrl } = input;
  if ((lat == null || lng == null) && mapsUrl) {
    const c = await resolveCoordsFromUrl(mapsUrl);
    if (c) {
      lat = c.lat;
      lng = c.lng;
    }
  }
  if (lat != null && lng != null && (!kota || !negara)) {
    const geo = await reverseGeocode(lat, lng);
    if (!kota) kota = geo.kota;
    if (!negara) negara = geo.negara;
  }
  return { ...input, lat, lng, kota, negara };
}

export async function createPlaceAction(formData: FormData) {
  const input = await enrichInput(inputFromForm(formData));
  if (!input.nama) return;
  await createPlace(input);
  revalidatePath("/");
}

export async function updatePlaceAction(id: string, formData: FormData) {
  const input = await enrichInput(inputFromForm(formData));
  if (!input.nama) return;
  await updatePlace(id, input);
  revalidatePath("/");
}

export async function deletePlaceAction(id: string) {
  await deletePlace(id);
  revalidatePath("/");
}
