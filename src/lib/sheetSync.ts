/**
 * Fase 1 sync: Spreadsheet -> web (satu arah, polling/manual).
 *
 * Aturan merge:
 * - Pencocokan baris: kolom BV_ID (id tempat) > No (-> urutan) > nama.
 * - Hanya kolom milik Sheet yang ditimpa: nama, kota, negara, mapsUrl,
 *   pengusul, status, rating, catatan.
 * - lat/lng/fotoUrl/createdAt/id/urutan dari web TIDAK pernah ditimpa.
 * - Hapus dari Sheet ikut terhapus di web HANYA bila kolom BV_ID sudah
 *   terisi untuk >=90% baris yang cocok (penanda adopsi BV_ID selesai);
 *   sebelum itu tempat yang tidak ada di Sheet dipertahankan.
 */
import { listPlaces, replaceAllPlaces, slugify } from "./store";
import { STATUS_FROM_SHEET, type Place } from "./types";
import {
  applyLexendCenterFormatting,
  applyReviewStarDropdown,
  fetchSheetRows,
  isSheetSyncConfigured,
  writeBvIdsToSheet,
  writeMapsLinksToSheet,
} from "./sheets";

export interface SyncSummary {
  rows: number;
  created: number;
  updated: number;
  unchanged: number;
  deleted: number;
  skippedDuplicates: number;
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeUrl(url: string): string {
  return url.trim().toLowerCase();
}

/** Teks kunci dari URL Maps: parameter query / segmen /place/, atau string apa adanya. */
function mapsTextKey(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    const q = u.searchParams.get("query") || u.searchParams.get("q") || u.searchParams.get("destination");
    if (q) return normalizeName(q);
    const m = u.pathname.match(/\/place\/([^/@]+)/);
    if (m) return normalizeName(decodeURIComponent(m[1]).replace(/\+/g, " "));
  } catch {
    // bukan URL: pakai teks apa adanya
  }
  return normalizeName(s);
}

function cell(row: Record<string, string>, ...names: string[]): string {
  for (const name of names) {
    const key = Object.keys(row).find(
      (k) => k.trim().toLowerCase() === name.toLowerCase(),
    );
    if (key && row[key].trim() !== "") return row[key].trim();
  }
  return "";
}

function normalizePengusul(value: string): string {
  const v = value.trim();
  const low = v.toLowerCase();
  if (low.includes("alya") || low === "pasangan") return "Alya";
  if (low.includes("khis") || low === "aku") return "Khisan";
  return v || "Khisan";
}

export async function syncSheetToPlaces(): Promise<SyncSummary> {
  if (!isSheetSyncConfigured()) {
    throw new Error("Kredensial Google Sheets belum dikonfigurasi.");
  }
  const rows = await fetchSheetRows();
  const summary: SyncSummary = {
    rows: rows.filter((r) => cell(r, "Nama Tempat", "Nama", "Tempat") !== "").length,
    created: 0,
    updated: 0,
    unchanged: 0,
    deleted: 0,
    skippedDuplicates: 0,
  };
  if (rows.length === 0) return summary;

  const existing = await listPlaces();
  const byId = new Map(existing.map((p) => [p.id, p]));
  const byUrutan = new Map(existing.map((p) => [p.urutan, p]));
  const byNama = new Map<string, Place>();
  const byMaps = new Map<string, Place>();
  const byMapsText = new Map<string, Place>();
  for (const p of existing) {
    const nameKey = normalizeName(p.nama);
    if (!byNama.has(nameKey)) byNama.set(nameKey, p);
    const mapsKey = normalizeUrl(p.mapsUrl);
    if (mapsKey && !byMaps.has(mapsKey)) byMaps.set(mapsKey, p);
    const textKey = mapsTextKey(p.mapsUrl);
    if (textKey && !textKey.startsWith("http") && !byMapsText.has(textKey)) {
      byMapsText.set(textKey, p);
    }
  }
  const matchedIds = new Set<string>();
  let matchedCount = 0;
  let bvCorrectCount = 0;
  const matchedMaps = new Map<string, string>(); // mapsUrl ternormalisasi -> id tempat yang sudah cocok
  const bvBackfill: Array<{ rowNumber: number; id: string }> = [];
  const mapsBackfill: Array<{ rowNumber: number; mapsUrl: string; label?: string }> = [];
  const result: Place[] = [];
  let maxUrutan = existing.reduce((m, p) => Math.max(m, p.urutan), 0);

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const nama = cell(row, "Nama Tempat", "Nama", "Tempat");
    if (!nama) continue;

    const bvId = cell(row, "BV_ID", "ID");
    const noRaw = parseInt(cell(row, "No"), 10);
    const rawMaps = cell(row, "Maps Tempat", "Maps", "Google Maps", "Link Maps");
    const mapsUrlBasic = /^https?:\/\//i.test(rawMaps)
      ? rawMaps
      : rawMaps
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(rawMaps)}`
        : "";
    let candidate: Place | undefined;
    if (bvId && byId.has(bvId) && !matchedIds.has(bvId)) candidate = byId.get(bvId);
    if (!candidate && Number.isFinite(noRaw)) {
      const c = byUrutan.get(noRaw * 10);
      if (c && !matchedIds.has(c.id)) candidate = c;
    }
    if (!candidate && mapsUrlBasic) {
      const c = byMaps.get(normalizeUrl(mapsUrlBasic));
      if (c && !matchedIds.has(c.id)) candidate = c;
    }
    if (!candidate && mapsUrlBasic) {
      // Kolom Maps di sheet berisi teks nama, bukan URL.
      const c = byMapsText.get(mapsTextKey(mapsUrlBasic));
      if (c && !matchedIds.has(c.id)) candidate = c;
    }
    if (!candidate) {
      const c = byNama.get(normalizeName(nama));
      if (c && !matchedIds.has(c.id)) candidate = c;
    }

    // Sel Maps di sheet ini berisi teks nama, bukan URL: jangan timpa URL asli
    // di web (mis. goo.gl) dengan URL pencarian hasil konversi teks tersebut.
    // URL pencarian yang terlanjur tertulis di sheet juga tidak boleh menimpa
    // goo.gl asli di web.
    const candidateGoo = candidate ? /goo\.gl/.test(candidate.mapsUrl) : false;
    const basicIsSearch = mapsUrlBasic.includes("/maps/search");
    const mapsUrl =
      candidate &&
      mapsUrlBasic &&
      (!/^https?:\/\//i.test(rawMaps) || (candidateGoo && basicIsSearch))
        ? candidate.mapsUrl || mapsUrlBasic
        : mapsUrlBasic || candidate?.mapsUrl || "";
    const ratingRaw = cell(row, "Rating", "Review");
    // Gambar bintang =IMAGE(".../stars-4.png") dibaca dari nomor filenya;
    // teks "★★★★☆" sebagai jumlah ★; angka polos tetap didukung.
    const imgMatch = ratingRaw.match(/stars-([0-5])\.png/);
    const starCount = (ratingRaw.match(/★/g) ?? []).length;
    let parsedRating: number | null = null;
    if (imgMatch) parsedRating = Number(imgMatch[1]) || null;
    else if (starCount > 0) parsedRating = starCount;
    else if (ratingRaw && !Number.isNaN(Number(ratingRaw))) parsedRating = Number(ratingRaw);
    const sheetFields = {
      nama,
      kota: cell(row, "Kota", "Daerah") || candidate?.kota || "",
      negara: cell(row, "Negara") || candidate?.negara || "",
      mapsUrl,
      pengusul: normalizePengusul(cell(row, "Pemilih Tempat", "Pemilih", "Pengusul")),
      status: STATUS_FROM_SHEET[cell(row, "Progress", "Status").toLowerCase()] ?? candidate?.status ?? "wishlist",
      rating: parsedRating ?? candidate?.rating ?? null,
      catatan: cell(row, "Catatan"),
    };

    if (candidate) {
      matchedIds.add(candidate.id);
      matchedCount++;
      if (bvId && bvId === candidate.id) bvCorrectCount++;
      bvBackfill.push({ rowNumber: i + 2, id: candidate.id });
      mapsBackfill.push({
        rowNumber: i + 2,
        mapsUrl: sheetFields.mapsUrl,
        // Label sel: teks Maps asli dari sheet kalau ada, fallback nama tempat.
        label:
          rawMaps && !/^https?:\/\//i.test(rawMaps) ? rawMaps : sheetFields.nama,
      });
      for (const u of [candidate.mapsUrl, sheetFields.mapsUrl]) {
        const k = normalizeUrl(u);
        if (k) matchedMaps.set(k, candidate.id);
      }
      const merged: Place = { ...candidate, ...sheetFields };
      const changed = (Object.keys(sheetFields) as Array<keyof typeof sheetFields>).some(
        (k) => merged[k] !== candidate[k],
      );
      if (changed) summary.updated++;
      else summary.unchanged++;
      result.push(merged);
    } else {
      // Baris duplikat dari Sheet (BV_ID/Maps sama dengan yang sudah cocok)
      // jangan dibuatkan tempat baru — cukup dilewati.
      const mapsKey = normalizeUrl(mapsUrlBasic);
      if ((bvId && matchedIds.has(bvId)) || (mapsKey && matchedMaps.has(mapsKey))) {
        summary.skippedDuplicates++;
        continue;
      }
      maxUrutan += 10;
      summary.created++;
      result.push({
        id: `${slugify(nama) || "tempat"}-${Date.now().toString(36)}-${i + 1}`,
        urutan: Number.isFinite(noRaw) ? noRaw * 10 : maxUrutan,
        ...sheetFields,
        lat: null,
        lng: null,
        fotoUrl: "",
        createdAt: new Date().toISOString(),
      });
    }
  }

  // Tempat yang tidak ada di Sheet: hapus ikut Sheet hanya bila adopsi
  // BV_ID sudah selesai (>=90% baris cocok sudah punya BV_ID yang benar
  // sebelum sync ini). Sebelum itu pertahankan semua tempat.
  const deletionEnabled =
    matchedCount > 0 && bvCorrectCount / matchedCount >= 0.9;
  for (const p of existing) {
    if (!matchedIds.has(p.id)) {
      if (deletionEnabled) summary.deleted++;
      else result.push(p);
    }
  }

  if (summary.created > 0 || summary.updated > 0 || summary.deleted > 0) {
    result.sort((a, b) => a.urutan - b.urutan);
    await replaceAllPlaces(result);
  }
  // Isi BV_ID untuk baris yang cocok (sekali saja sampai terisi semua).
  try {
    await writeBvIdsToSheet(bvBackfill);
  } catch (e) {
    console.error("[sheet-sync] backfill BV_ID gagal", e);
  }
  // Tulis balik link Maps goo.gl sebagai hyperlink pendek di sheet.
  try {
    await writeMapsLinksToSheet(mapsBackfill);
  } catch (e) {
    console.error("[sheet-sync] backfill link Maps gagal", e);
  }
  // Standarisasi tampilan sheet: font Lexend + rata tengah untuk area data.
  try {
    const lastRow = rows.reduce(
      (m, r, i) => (cell(r, "Nama Tempat", "Nama", "Tempat") !== "" ? i + 2 : m),
      1,
    );
    const colCount = rows[0] ? Object.keys(rows[0]).length : 8;
    await applyLexendCenterFormatting(lastRow, colCount);
    const reviewCol = rows[0]
      ? Object.keys(rows[0]).findIndex((k) => {
          const lk = k.trim().toLowerCase();
          return lk === "review" || lk === "rating";
        })
      : -1;
    await applyReviewStarDropdown(lastRow, reviewCol);
  } catch (e) {
    console.error("[sheet-sync] format Lexend gagal", e);
  }
  return summary;
}
