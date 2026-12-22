"use server"

import { revalidatePath } from "next/cache"
import { promises as fs } from "fs"
import path from "path"
import { parseCoordsFromMapsUrl } from "./gmaps"
import {
  createPlace,
  deletePlace,
  listPlaces,
  replaceAllPlaces,
  slugify,
  updatePlace,
  type PlaceInput,
} from "./store"
import {
  PENGUSUL_OPTIONS,
  STATUS_FROM_SHEET,
  type Place,
  type PlaceStatus,
} from "./types"
import { read as xlsxRead, utils as xlsxUtils, type WorkSheet } from "xlsx"
import { saveCoupleName } from "./settings"
import { syncSheetToPlaces } from "./sheetSync"
import {
  deletePlaceInSheet,
  isSheetSyncConfigured,
  upsertPlaceInSheet,
} from "./sheets"
import { createServiceClient, isCoupleUser, isSupabaseConfigured } from "./supabase/server"
import { useSupabaseStore } from "./supabase/store"

async function assertCouple(): Promise<boolean> {
  if (!isSupabaseConfigured()) return true
  return isCoupleUser()
}

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim()
}

function num(fd: FormData, key: string): number | null {
  const v = str(fd, key)
  if (!v) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function inputFromForm(fd: FormData): PlaceInput {
  const statusRaw = str(fd, "status")
  return {
    nama: str(fd, "nama"),
    kota: str(fd, "kota"),
    negara: str(fd, "negara"),
    lat: num(fd, "lat"),
    lng: num(fd, "lng"),
    mapsUrl: str(fd, "mapsUrl"),
    pengusul: (PENGUSUL_OPTIONS as readonly string[]).includes(
      str(fd, "pengusul"),
    )
      ? str(fd, "pengusul")
      : "Khisan",
    status: (["wishlist", "planned", "visited"].includes(statusRaw)
      ? statusRaw
      : "wishlist") as PlaceStatus,
    rating: num(fd, "rating"),
    catatan: str(fd, "catatan"),
    fotoUrl: str(fd, "fotoUrl") || undefined,
  }
}

function queryTextFromMapsUrl(url: string): string {
  try {
    const u = new URL(url)
    const q =
      u.searchParams.get("query") ||
      u.searchParams.get("q") ||
      u.searchParams.get("destination")
    if (q) return q
    const m = u.pathname.match(/\/place\/([^/@]+)/)
    if (m) return decodeURIComponent(m[1]).replace(/\+/g, " ")
  } catch {
    // abaikan, pakai fallback teks kosong
  }
  return ""
}

let lastNominatimAt = 0

/** Semua panggilan Nominatim wajib berjarak >= 1,1 detik (kebijakan layanannya). */
async function nominatimFetch(url: URL): Promise<Response> {
  const wait = Math.max(0, 1100 - (Date.now() - lastNominatimAt))
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  lastNominatimAt = Date.now()
  return fetch(url, {
    headers: { "User-Agent": "BonVoyage/0.1 (couple travel wishlist)" },
  })
}

async function geocodeSearch(
  q: string,
  countrycodes?: string,
): Promise<{ lat: number; lng: number } | null> {
  try {
    const u = new URL("https://nominatim.openstreetmap.org/search")
    u.searchParams.set("format", "jsonv2")
    u.searchParams.set("limit", "1")
    u.searchParams.set("q", q)
    u.searchParams.set("accept-language", "id")
    u.searchParams.set("addressdetails", "1")
    if (countrycodes) u.searchParams.set("countrycodes", countrycodes)
    const res = await nominatimFetch(u)
    if (!res.ok) return null
    const j = (await res.json()) as Array<{ lat: string; lon: string }>
    if (!j?.[0]) return null
    const lat = parseFloat(j[0].lat)
    const lng = parseFloat(j[0].lon)
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
  } catch {
    return null
  }
}

async function geocodeByText(
  text: string,
): Promise<{ lat: number; lng: number } | null> {
  const cleaned = text.replace(/[.,]/g, "").replace(/\s+/g, " ").trim()
  const attempts: Array<{ q: string; cc?: string }> = [
    { q: text, cc: "id" },
    ...(cleaned && cleaned !== text
      ? [{ q: cleaned, cc: "id" as string }]
      : []),
    { q: text },
    ...(cleaned && cleaned !== text ? [{ q: cleaned }] : []),
  ]
  for (const a of attempts) {
    const hit = await geocodeSearch(a.q, a.cc)
    if (hit) return hit
  }
  return null
}

/**
 * Parse koordinat langsung; kalau link pendek ikuti redirect-nya di server;
 * kalau URL-nya format search (?query=...) yang tidak me-redirect, geocode teksnya.
 */
async function resolveMapsLink(
  url: string,
): Promise<{ coords: { lat: number; lng: number } | null; finalUrl: string }> {
  const direct = parseCoordsFromMapsUrl(url)
  if (direct) return { coords: direct, finalUrl: url }
  let finalUrl = url
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 BonVoyage/0.1" },
    })
    finalUrl = res.url
    const redirected = parseCoordsFromMapsUrl(res.url)
    if (redirected) return { coords: redirected, finalUrl }
  } catch {
    // lanjut ke fallback teks
  }
  const text =
    queryTextFromMapsUrl(finalUrl) ||
    queryTextFromMapsUrl(url) ||
    (/^https?:\/\//i.test(url.trim()) ? "" : url.trim())
  const coords = text ? await geocodeByText(text) : null
  return { coords, finalUrl }
}

async function resolveCoordsFromUrl(
  url: string,
): Promise<{ lat: number; lng: number } | null> {
  return (await resolveMapsLink(url)).coords
}

/**
 * Satu foto per tempat dari artikel Wikipedia hasil pencarian judul teratas.
 * Hanya thumbnail raster dari hasil pertama - kalau tidak ada, kembalikan "" (UI pakai placeholder).
 */
async function fetchWikipediaPhoto(name: string): Promise<string> {
  try {
    const u = new URL("https://id.wikipedia.org/w/api.php")
    u.searchParams.set("action", "query")
    u.searchParams.set("format", "json")
    u.searchParams.set("generator", "search")
    u.searchParams.set("gsrsearch", name)
    u.searchParams.set("gsrlimit", "3")
    u.searchParams.set("prop", "pageimages")
    u.searchParams.set("piprop", "thumbnail")
    u.searchParams.set("pithumbsize", "900")
    const res = await fetch(u, {
      headers: { "User-Agent": "BonVoyage/0.1 (couple travel wishlist)" },
    })
    if (!res.ok) return ""
    const j = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          { index?: number; thumbnail?: { source?: string } }
        >
      }
    }
    const pages = Object.values(j.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99),
    )
    const src = pages[0]?.thumbnail?.source ?? ""
    if (src && !/\.svg/i.test(src) && /\.(jpe?g|png|webp)(\?|$)/i.test(src))
      return src.split("?")[0]
    return ""
  } catch {
    return ""
  }
}

/** Satu foto dari Wikimedia Commons berdasarkan kueri nama tempat (hasil pertama berupa raster). */
async function fetchCommonsPhoto(query: string): Promise<string> {
  try {
    const u = new URL("https://commons.wikimedia.org/w/api.php")
    u.searchParams.set("action", "query")
    u.searchParams.set("format", "json")
    u.searchParams.set("generator", "search")
    u.searchParams.set("gsrsearch", `${query} filetype:bitmap`)
    u.searchParams.set("gsrnamespace", "6")
    u.searchParams.set("gsrlimit", "5")
    u.searchParams.set("prop", "imageinfo")
    u.searchParams.set("iiprop", "url|size")
    u.searchParams.set("iiurlwidth", "900")
    const res = await fetch(u, {
      headers: { "User-Agent": "BonVoyage/0.1 (couple travel wishlist)" },
    })
    if (!res.ok) return ""
    const j = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          { index?: number; imageinfo?: Array<{ thumburl?: string }> }
        >
      }
    }
    const pages = Object.values(j.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99),
    )
    for (const page of pages) {
      const src = page.imageinfo?.[0]?.thumburl ?? ""
      if (src && !/\.svg/i.test(src) && /\.(jpe?g|png|webp)(\?|$)/i.test(src))
        return src.split("?")[0]
    }
    return ""
  } catch {
    return ""
  }
}

/**
 * Rantai foto otomatis per tempat: Wikipedia (slug URL, lalu nama field),
 * lalu Wikimedia Commons (slug, lalu nama). Return "" kalau semua kosong.
 */
async function fetchPlacePhoto(
  names: Array<string | undefined>,
): Promise<string> {
  const unique = [
    ...new Set(names.map((n) => (n ?? "").trim()).filter(Boolean)),
  ]
  for (const name of unique) {
    const wiki = await fetchWikipediaPhoto(name)
    if (wiki) return wiki
  }
  for (const name of unique) {
    const commons = await fetchCommonsPhoto(name)
    if (commons) return commons
  }
  return ""
}

/** Reverse geocode (OpenStreetMap/Nominatim, gratis) -> kota + negara. Best effort. */
async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<{ kota: string; negara: string }> {
  // 1) Nominatim (OpenStreetMap)
  try {
    const u = new URL("https://nominatim.openstreetmap.org/reverse")
    u.searchParams.set("format", "jsonv2")
    u.searchParams.set("lat", String(lat))
    u.searchParams.set("lon", String(lng))
    u.searchParams.set("accept-language", "id")
    const res = await nominatimFetch(u)
    if (res.ok) {
      const j = (await res.json()) as { address?: Record<string, string> }
      const a = j.address ?? {}
      const kota =
        a.city ||
        a.town ||
        a.village ||
        a.municipality ||
        a.county ||
        a.state ||
        ""
      const negara = a.country || ""
      if (kota || negara) return { kota, negara }
    }
  } catch {
    // lanjut ke fallback di bawah
  }
  // 2) BigDataCloud reverse-geocode gratis tanpa API key (fallback saat Nominatim menolak)
  try {
    const u = new URL(
      "https://api.bigdatacloud.net/data/reverse-geocode-client",
    )
    u.searchParams.set("latitude", String(lat))
    u.searchParams.set("longitude", String(lng))
    u.searchParams.set("localityLanguage", "id")
    const res = await fetch(u, {
      headers: { "User-Agent": "BonVoyage/0.1 (couple travel wishlist)" },
    })
    if (res.ok) {
      const j = (await res.json()) as {
        city?: string
        locality?: string
        countryName?: string
      }
      return { kota: j.city || j.locality || "", negara: j.countryName || "" }
    }
  } catch {
    // abaikan, hasil kosong
  }
  return { kota: "", negara: "" }
}

/** Dipanggil form saat URL Maps ditempel/diubah: resolve link + geocode. */
export async function resolveMapsAction(url: string, nama?: string) {
  const clean = (url ?? "").trim()
  const empty = {
    lat: null as number | null,
    lng: null as number | null,
    kota: "",
    negara: "",
    fotoUrl: "",
  }
  if (!clean) return empty
  const link = await resolveMapsLink(clean)
  const slugName = queryTextFromMapsUrl(link.finalUrl)
  const [coords, fotoUrl] = await Promise.all([
    Promise.resolve(link.coords),
    fetchPlacePhoto([slugName, nama]),
  ])
  if (!coords) return { ...empty, fotoUrl }
  const geo = await reverseGeocode(coords.lat, coords.lng)
  return {
    lat: coords.lat,
    lng: coords.lng,
    kota: geo.kota,
    negara: geo.negara,
    fotoUrl,
  }
}

/** Isi koordinat/kota/negara yang kosong saat simpan (termasuk dari link pendek). */
async function enrichInput(
  input: PlaceInput,
  allowFotoFetch = true,
): Promise<PlaceInput> {
  let { lat, lng, kota, negara, mapsUrl } = input
  let slugName = queryTextFromMapsUrl(mapsUrl)
  if ((lat == null || lng == null) && mapsUrl) {
    const link = await resolveMapsLink(mapsUrl)
    if (link.coords) {
      lat = link.coords.lat
      lng = link.coords.lng
    }
    slugName = queryTextFromMapsUrl(link.finalUrl) || slugName
  }
  if (lat != null && lng != null && (!kota || !negara)) {
    const geo = await reverseGeocode(lat, lng)
    if (!kota) kota = geo.kota
    if (!negara) negara = geo.negara
  }
  const fotoUrl = input.fotoUrl?.trim()
    ? input.fotoUrl
    : allowFotoFetch
      ? await fetchPlacePhoto([slugName, input.nama])
      : ""
  return { ...input, lat, lng, kota, negara, fotoUrl }
}

const MAX_PHOTO_BYTES = 8 * 1024 * 1024

const PHOTO_BUCKET = "place-photos"

async function ensurePhotoBucketExists(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
): Promise<void> {
  const { data, error: listError } = await supabase.storage.listBuckets()
  if (listError) throw listError
  if (!data?.some((b) => b.name === PHOTO_BUCKET)) {
    const { error } = await supabase.storage.createBucket(PHOTO_BUCKET, {
      public: true,
    })
    if (error && !/already exists/i.test(error.message)) throw error
  }
}

async function saveUploadedPhoto(
  file: FormDataEntryValue | null,
  nama: string,
): Promise<string> {
  if (!(file instanceof File) || file.size === 0) return ""
  if (!file.type.startsWith("image/") || file.size > MAX_PHOTO_BYTES) return ""
  const ext =
    (file.name.split(".").pop() || "jpg")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "jpg"
  const filename = `${slugify(nama) || "tempat"}-${Date.now().toString(36)}.${ext}`
  if (useSupabaseStore()) {
    // Produksi (Cloudflare): simpan ke Supabase Storage, bukan filesystem lokal.
    const supabase = await createServiceClient()
    await ensurePhotoBucketExists(supabase)
    const bytes = Buffer.from(await file.arrayBuffer())
    let { error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(filename, bytes, { contentType: file.type, upsert: false })
    if (error && /bucket not found/i.test(error.message)) {
      // Bucket belum terdaftar di storage API: buat lalu coba sekali lagi.
      await ensurePhotoBucketExists(supabase)
      const retry = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(filename, bytes, { contentType: file.type, upsert: false })
      error = retry.error
    }
    if (error) throw error
    return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(filename).data.publicUrl
  }
  // Dev lokal tanpa Supabase: tetap ke folder publik lokal.
  const dir = path.join(process.cwd(), "public", "uploads")
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(
    path.join(dir, filename),
    Buffer.from(await file.arrayBuffer()),
  )
  return `/uploads/${filename}`
}

async function deleteStoredPhoto(fotoUrl?: string): Promise<void> {
  if (!fotoUrl) return
  const marker = `/storage/v1/object/public/${PHOTO_BUCKET}/`
  const idx = fotoUrl.indexOf(marker)
  if (idx >= 0 && useSupabaseStore()) {
    try {
      const objectPath = decodeURIComponent(fotoUrl.slice(idx + marker.length))
      const supabase = await createServiceClient()
      await supabase.storage.from(PHOTO_BUCKET).remove([objectPath])
    } catch {
      // best effort: abaikan kegagalan hapus objek lama
    }
    return
  }
  if (!fotoUrl.startsWith("/uploads/")) return
  try {
    await fs.unlink(path.join(process.cwd(), "public", fotoUrl))
  } catch {
    // sudah tidak ada, abaikan
  }
}

export async function createPlaceAction(formData: FormData) {
  if (!(await assertCouple())) return
  const base = inputFromForm(formData)
  const uploaded = await saveUploadedPhoto(formData.get("foto"), base.nama)
  const cleared = str(formData, "fotoDihapus") === "1"
  const input = await enrichInput(
    uploaded
      ? { ...base, fotoUrl: uploaded }
      : cleared
        ? { ...base, fotoUrl: "" }
        : base,
    !cleared,
  )
  if (!input.nama) return
  const created = await createPlace(input)
  await pushToSheetBestEffort(created, "upsert")
  revalidatePath("/")
}

export async function updatePlaceAction(id: string, formData: FormData) {
  if (!(await assertCouple())) return
  const base = inputFromForm(formData)
  const uploaded = await saveUploadedPhoto(formData.get("foto"), base.nama)
  const cleared = str(formData, "fotoDihapus") === "1"
  const input = await enrichInput(
    uploaded
      ? { ...base, fotoUrl: uploaded }
      : cleared
        ? { ...base, fotoUrl: "" }
        : base,
    !cleared,
  )
  if (!input.nama) return
  const existing = (await listPlaces()).find((p) => p.id === id)
  const updated = await updatePlace(id, input)
  if (existing && existing.fotoUrl && existing.fotoUrl !== input.fotoUrl) {
    await deleteStoredPhoto(existing.fotoUrl)
  }
  if (updated) await pushToSheetBestEffort(updated, "upsert")
  revalidatePath("/")
}

export async function deletePlaceAction(id: string) {
  if (!(await assertCouple())) return
  const existing = (await listPlaces()).find((p) => p.id === id)
  await deletePlace(id)
  if (existing?.fotoUrl) await deleteStoredPhoto(existing.fotoUrl)
  if (existing) await pushToSheetBestEffort(existing, "delete")
  revalidatePath("/")
}

export async function updateCoupleNameAction(formData: FormData) {
  if (!(await assertCouple())) return
  const name = str(formData, "coupleName").slice(0, 40)
  if (!name) return
  await saveCoupleName(name)
  revalidatePath("/", "layout")
  revalidatePath("/settings")
}

function normalizePengusul(value: string): string {
  const v = value.trim()
  const low = v.toLowerCase()
  if (low.includes("alya") || low === "pasangan") return "Alya"
  if (low.includes("khis") || low === "aku") return "Khisan"
  return v || "Khisan"
}

function cell(row: Record<string, unknown>, ...names: string[]): string {
  for (const name of names) {
    const key = Object.keys(row).find(
      (k) => k.trim().toLowerCase() === name.toLowerCase(),
    )
    if (key && String(row[key]).trim() !== "") return String(row[key]).trim()
  }
  return ""
}

async function importRows(
  rows: Record<string, unknown>[],
  hyperlinks?: Map<number, string>,
): Promise<Place[]> {
  const places: Place[] = []
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const nama = cell(row, "Nama Tempat", "Nama", "Tempat")
    if (!nama) continue
    const rawMaps =
      hyperlinks?.get(i) ||
      cell(row, "Maps Tempat", "Maps", "Google Maps", "Link Maps")
    const mapsUrl = /^https?:\/\//i.test(rawMaps ?? "")
      ? String(rawMaps)
      : rawMaps
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(rawMaps))}`
        : ""
    // Jangan panggil API eksternal (resolve maps, geocode, foto) saat import
    // agar tidak melebihi batas subrequest Cloudflare Workers.
    // Koordinat, kota, negara, dan foto bisa diisi nanti lewat form edit.
    let kota = cell(row, "Kota", "Daerah")
    let negara = cell(row, "Negara")
    const progressRaw = cell(row, "Progress", "Status")
    const ratingRaw = cell(row, "Rating")
    const noRaw = parseInt(cell(row, "No"), 10)
    places.push({
      id: `${slugify(nama) || "tempat"}-${i + 1}`,
      urutan: Number.isFinite(noRaw) ? noRaw * 10 : (i + 1) * 10,
      nama,
      kota,
      negara,
      lat: null,
      lng: null,
      mapsUrl,
      pengusul: normalizePengusul(
        cell(row, "Pemilih Tempat", "Pemilih", "Pengusul"),
      ),
      status: STATUS_FROM_SHEET[progressRaw.toLowerCase()] ?? "wishlist",
      rating:
        ratingRaw && !Number.isNaN(Number(ratingRaw))
          ? Number(ratingRaw)
          : null,
      catatan: cell(row, "Catatan"),
      fotoUrl: "",
      createdAt: new Date(
        Date.now() - (rows.length - i) * 86400000,
      ).toISOString(),
    })
  }
  return places
}

/** Peta baris -> target hyperlink sel kolom Maps (display text saja yang terbaca sheet_to_json). */
function mapsHyperlinksByRow(ws: WorkSheet): Map<number, string> {
  const map = new Map<number, string>()
  const ref = ws["!ref"]
  if (!ref) return map
  const range = xlsxUtils.decode_range(ref)
  let col = -1
  for (let c = range.s.c; c <= range.e.c; c++) {
    const cell = ws[xlsxUtils.encode_cell({ r: range.s.r, c })] as
      | { v?: unknown }
      | undefined
    const v = String(cell?.v ?? "")
      .trim()
      .toLowerCase()
    if (["maps tempat", "maps", "google maps", "link maps"].includes(v)) {
      col = c
      break
    }
  }
  if (col < 0) return map
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const cell = ws[xlsxUtils.encode_cell({ r, c: col })] as
      | { l?: { Target?: string } }
      | undefined
    const target = cell?.l?.Target?.trim()
    if (target) map.set(r - range.s.r - 1, target)
  }
  return map
}

export async function importSpreadsheetAction(formData: FormData) {
  if (!(await assertCouple())) return
  const file = formData.get("sheetFile")
  if (
    !(file instanceof File) ||
    file.size === 0 ||
    file.size > 10 * 1024 * 1024
  )
    return
  const wb = xlsxRead(Buffer.from(await file.arrayBuffer()), { type: "buffer" })
  const ws = wb.Sheets[wb.SheetNames[0]]
  if (!ws) return
  const rows = xlsxUtils.sheet_to_json(ws, { defval: "" }) as Record<
    string,
    unknown
  >[]
  const hyperlinks = mapsHyperlinksByRow(ws)
  const places = await importRows(rows, hyperlinks)
  if (places.length === 0) return
  await replaceAllPlaces(places)
  revalidatePath("/", "layout")
  revalidatePath("/settings")
}

/**
 * Fase 2 best-effort: tulis perubahan web ke Spreadsheet.
 * Kegagalan di sini tidak menggagalkan aksi utama (data web sudah tersimpan).
 */
async function pushToSheetBestEffort(place: Place, mode: "upsert" | "delete") {
  if (!isSheetSyncConfigured()) return
  try {
    if (mode === "upsert") await upsertPlaceInSheet(place)
    else await deletePlaceInSheet(place)
  } catch (e) {
    // Mirror ke Sheet gagal, data web tetap yang utama — tapi catat di log.
    console.error("[sheet-push] gagal", place.id, e)
  }
}

/** Fase 1: tarik perubahan terbaru dari Spreadsheet ke web (khusus couple). */
export async function syncSheetNowAction() {
  if (!(await assertCouple())) return
  try {
    await syncSheetToPlaces()
  } catch {
    // Kredensial belum lengkap / Sheets API error: biarkan UI tetap tampil,
    // percobaan berikutnya akan mencatat error lewat endpoint cron.
    return
  }
  revalidatePath("/", "layout")
  revalidatePath("/settings")
  revalidatePath("/kelola")
}

export async function deleteManyAction(ids: string[]) {
  if (!(await assertCouple())) return
  if (!ids?.length) return
  const places = await listPlaces()
  const removed = places.filter((p) => ids.includes(p.id))
  await replaceAllPlaces(places.filter((p) => !ids.includes(p.id)))
  for (const p of removed) {
    if (p.fotoUrl) await deleteStoredPhoto(p.fotoUrl)
    await pushToSheetBestEffort(p, "delete")
  }
  revalidatePath("/", "layout")
  revalidatePath("/kelola")
}

export async function deleteAllAction() {
  if (!(await assertCouple())) return
  const places = await listPlaces()
  await replaceAllPlaces([])
  for (const p of places) {
    if (p.fotoUrl) await deleteStoredPhoto(p.fotoUrl)
    await pushToSheetBestEffort(p, "delete")
  }
  revalidatePath("/", "layout")
  revalidatePath("/kelola")
}

export async function createPlaceFromSuggestion(input: {
  nama: string
  kota?: string
  negara?: string
  catatan?: string
}): Promise<{ ok: boolean; error?: string }> {
  if (!(await assertCouple()))
    return {
      ok: false,
      error: "Hanya Khisan & Alya yang bisa menambahkan tempat.",
    }
  const nama = (input?.nama ?? "").trim().slice(0, 120)
  if (!nama) return { ok: false, error: "Nama tempat kosong." }
  const kotaIn = (input?.kota ?? "").trim().slice(0, 80)
  const negaraIn = (input?.negara ?? "").trim().slice(0, 80)
  const catatanIn = (input?.catatan ?? "").trim().slice(0, 300)
  let lat: number | null = null
  let lng: number | null = null
  const query = `${nama} ${kotaIn}`.trim()
  if (query) {
    const hit = await geocodeByText(query)
    if (hit) {
      lat = hit.lat
      lng = hit.lng
    }
  }
  const base: PlaceInput = {
    nama,
    kota: kotaIn,
    negara: negaraIn,
    lat,
    lng,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || nama)}`,
    pengusul: "Khisan",
    status: "wishlist",
    rating: null,
    catatan: catatanIn ? `Saran AI:\n${catatanIn}` : "Saran AI",
    fotoUrl: undefined,
  }
  const enriched = await enrichInput(base)
  const created = await createPlace(enriched)
  await pushToSheetBestEffort(created, "upsert")
  revalidatePath("/", "layout")
  return { ok: true }
}
