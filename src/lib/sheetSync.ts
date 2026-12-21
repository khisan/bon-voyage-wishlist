/**
 * Fase 1 sync: Spreadsheet -> web (satu arah, polling/manual).
 *
 * Aturan merge:
 * - Pencocokan baris: kolom BV_ID (id tempat) > No (-> urutan) > nama.
 * - Hanya kolom milik Sheet yang ditimpa: nama, kota, negara, mapsUrl,
 *   pengusul, status, rating, catatan.
 * - lat/lng/fotoUrl/createdAt/id/urutan dari web TIDAK pernah ditimpa.
 * - Tempat yang tidak ada di Sheet tidak dihapus di fase ini.
 */
import { listPlaces, replaceAllPlaces, slugify } from "./store";
import { STATUS_FROM_SHEET, type Place } from "./types";
import { fetchSheetRows, isSheetSyncConfigured } from "./sheets";

export interface SyncSummary {
  rows: number;
  created: number;
  updated: number;
  unchanged: number;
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
  };
  if (rows.length === 0) return summary;

  const existing = await listPlaces();
  const byId = new Map(existing.map((p) => [p.id, p]));
  const byUrutan = new Map(existing.map((p) => [p.urutan, p]));
  const byNama = new Map<string, Place>();
  for (const p of existing) {
    const key = p.nama.trim().toLowerCase();
    if (!byNama.has(key)) byNama.set(key, p);
  }
  const matchedIds = new Set<string>();
  const result: Place[] = [];
  let maxUrutan = existing.reduce((m, p) => Math.max(m, p.urutan), 0);

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const nama = cell(row, "Nama Tempat", "Nama", "Tempat");
    if (!nama) continue;

    const bvId = cell(row, "BV_ID", "ID");
    const noRaw = parseInt(cell(row, "No"), 10);
    let candidate: Place | undefined;
    if (bvId && byId.has(bvId) && !matchedIds.has(bvId)) candidate = byId.get(bvId);
    if (!candidate && Number.isFinite(noRaw)) {
      const c = byUrutan.get(noRaw * 10);
      if (c && !matchedIds.has(c.id)) candidate = c;
    }
    if (!candidate) {
      const c = byNama.get(nama.trim().toLowerCase());
      if (c && !matchedIds.has(c.id)) candidate = c;
    }

    const rawMaps = cell(row, "Maps Tempat", "Maps", "Google Maps", "Link Maps");
    const mapsUrl = /^https?:\/\//i.test(rawMaps)
      ? rawMaps
      : rawMaps
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(rawMaps)}`
        : candidate?.mapsUrl ?? "";
    const ratingRaw = cell(row, "Rating");
    const sheetFields = {
      nama,
      kota: cell(row, "Kota", "Daerah") || candidate?.kota || "",
      negara: cell(row, "Negara") || candidate?.negara || "",
      mapsUrl,
      pengusul: normalizePengusul(cell(row, "Pemilih Tempat", "Pemilih", "Pengusul")),
      status: STATUS_FROM_SHEET[cell(row, "Progress", "Status").toLowerCase()] ?? candidate?.status ?? "wishlist",
      rating: ratingRaw && !Number.isNaN(Number(ratingRaw)) ? Number(ratingRaw) : candidate?.rating ?? null,
      catatan: cell(row, "Catatan"),
    };

    if (candidate) {
      matchedIds.add(candidate.id);
      const merged: Place = { ...candidate, ...sheetFields };
      const changed = (Object.keys(sheetFields) as Array<keyof typeof sheetFields>).some(
        (k) => merged[k] !== candidate[k],
      );
      if (changed) summary.updated++;
      else summary.unchanged++;
      result.push(merged);
    } else {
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

  // Tempat yang tidak ada di Sheet dibiarkan apa adanya (tidak dihapus).
  for (const p of existing) {
    if (!matchedIds.has(p.id)) result.push(p);
  }

  if (summary.created > 0 || summary.updated > 0) {
    result.sort((a, b) => a.urutan - b.urutan);
    await replaceAllPlaces(result);
  }
  return summary;
}
