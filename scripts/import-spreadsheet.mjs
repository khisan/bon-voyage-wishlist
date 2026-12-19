#!/usr/bin/env node
/**
 * Import spreadsheet wishlist -> data/places.json
 *
 * Pakai:
 *   node scripts/import-spreadsheet.mjs <file.xlsx|csv|sheets-export.csv>
 *   node scripts/import-spreadsheet.mjs tempat.csv --out data/places.json --dry-run
 *
 * Header yang dikenal (persis spreadsheet kamu):
 *   No | Nama Tempat | Maps Tempat | Pemilih Tempat | Progress | Catatan
 *   (Kolom Review dan Link Dokumentasi di spreadsheet diabaikan — field-nya dihapus dari app.)
 * Header opsional tambahan kalau ada: Kota, Negara, Rating
 *
 * Progress dipetakan: "Belum visit" -> wishlist, "Rencana visit" -> planned, "Sudah visit" -> visited.
 * Link Google Maps pendek (goo.gl) akan di-resolve redirect-nya untuk mengambil koordinat.
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import * as XLSX from "xlsx"

const args = process.argv.slice(2)
const file = args.find((a) => !a.startsWith("--"))
const outIdx = args.indexOf("--out")
const outPath =
  outIdx >= 0
    ? args[outIdx + 1]
    : path.join(
        path.dirname(fileURLToPath(import.meta.url)),
        "..",
        "data",
        "places.json",
      )
const dryRun = args.includes("--dry-run")

if (!file) {
  console.error(
    "Pakai: node scripts/import-spreadsheet.mjs <file.xlsx|csv> [--out data/places.json] [--dry-run]",
  )
  process.exit(1)
}

const STATUS_MAP = {
  "belum visit": "wishlist",
  belum: "wishlist",
  wishlist: "wishlist",
  "rencana visit": "planned",
  rencana: "planned",
  planned: "planned",
  "sudah visit": "visited",
  sudah: "visited",
  visited: "visited",
}

function parseCoords(input) {
  if (!input) return null
  const patterns = [
    /@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/,
    /!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /[?&](?:q|query|ll|destination|center)=(-?\d{1,3}\.\d+)(?:%2C|,)(-?\d{1,3}\.\d+)/i,
    /^\s*(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/,
  ]
  for (const re of patterns) {
    const m = String(input).match(re)
    if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) }
  }
  return null
}

async function resolveShortLink(url) {
  if (!/goo\.gl|maps\.app\.goo\.gl/i.test(url)) return url
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0" },
    })
    return res.url || url
  } catch {
    return url
  }
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
}

function normalizePengusul(value) {
  const v = String(value || "").trim()
  const low = v.toLowerCase()
  if (low.includes("alya") || low === "pasangan") return "Alya"
  if (low.includes("khis") || low === "aku") return "Khisan"
  return v || "Khisan"
}

const wb = XLSX.read(fs.readFileSync(file), { type: "buffer" })
const ws = wb.Sheets[wb.SheetNames[0]]
const rows = XLSX.utils.sheet_to_json(ws, { defval: "" })
const get = (row, ...names) => {
  for (const name of names) {
    const key = Object.keys(row).find(
      (k) => k.trim().toLowerCase() === name.toLowerCase(),
    )
    if (key && String(row[key]).trim() !== "") return String(row[key]).trim()
  }
  return ""
}

const places = []
let unresolved = []

for (let i = 0; i < rows.length; i++) {
  const row = rows[i]
  const nama = get(row, "Nama Tempat", "Nama", "Tempat")
  if (!nama) continue

  let mapsUrl = get(row, "Maps Tempat", "Maps", "Google Maps", "Link Maps")
  const resolvedUrl = mapsUrl ? await resolveShortLink(mapsUrl) : ""
  let coords = parseCoords(resolvedUrl) || parseCoords(mapsUrl)

  const progressRaw = get(row, "Progress", "Status")
  const status = STATUS_MAP[progressRaw.toLowerCase()] || "wishlist"
  if (progressRaw && !STATUS_MAP[progressRaw.toLowerCase()]) {
    console.warn(
      `Baris ${i + 2} (${nama}): Progress "${progressRaw}" tidak dikenal, memakai "Belum visit".`,
    )
  }

  const ratingCol = get(row, "Rating")
  const rating =
    ratingCol && !Number.isNaN(Number(ratingCol)) ? Number(ratingCol) : null

  const noRaw = parseInt(get(row, "No"), 10)
  const place = {
    id: `${slugify(nama) || "tempat"}-${i + 1}`,
    urutan: Number.isFinite(noRaw) ? noRaw * 10 : (i + 1) * 10,
    nama,
    kota: get(row, "Kota", "Daerah"),
    negara: get(row, "Negara"),
    lat: coords?.lat ?? null,
    lng: coords?.lng ?? null,
    mapsUrl,
    pengusul: normalizePengusul(
      get(row, "Pemilih Tempat", "Pemilih", "Pengusul"),
    ),
    status,
    rating,
    catatan: get(row, "Catatan"),
    createdAt: new Date(
      Date.now() - (rows.length - i) * 86400000,
    ).toISOString(),
  }
  places.push(place)
  if (!coords) unresolved.push(nama)
}

console.log(`Terbaca ${places.length} tempat dari ${file}`)
for (const s of ["wishlist", "planned", "visited"]) {
  console.log(`  ${s}: ${places.filter((p) => p.status === s).length}`)
}
if (unresolved.length) {
  console.log(
    `Koordinat belum ter-parse dari link Maps (${unresolved.length}): ${unresolved.join(", ")}`,
  )
  console.log(
    "Isi Lat/Lng manual lewat form Ubah Tempat, atau perbaiki link-nya di sheet lalu import ulang.",
  )
}

if (dryRun) {
  console.log("Dry-run: file tidak ditulis.")
} else {
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, JSON.stringify(places, null, 2) + "\n", "utf-8")
  console.log(`Ditulis ke ${outPath}`)
}
