/**
 * Client Google Sheets API pakai service account (JWT bearer -> access token).
 * Fase 1: Spreadsheet -> web (baca). Fase 2: web -> Spreadsheet (tulis baris).
 *
 * Env yang dibutuhkan (runtime, jangan commit):
 *  GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
 */
import crypto from "node:crypto";
import { STATUS_LABEL, type Place } from "./types";

function base64UrlEncode(input: Buffer | string): string {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/g, "");
}

function normalizePrivateKey(raw: string): string {
  // Di env key bisa tersimpan dengan \n literal, dikutip, atau multi-baris.
  let key = raw.trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }
  key = key.replaceAll("\\r\\n", "\n").replaceAll("\\n", "\n");
  const lines = key
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.some((l) => l.startsWith("-----BEGIN"))) {
    // Hanya isi base64 tanpa header/footer: bungkus sebagai PKCS8.
    const body = lines.join("").replace(/\s+/g, "");
    const wrapped = body.match(/.{1,64}/g)?.join("\n") ?? body;
    return `-----BEGIN PRIVATE KEY-----\n${wrapped}\n-----END PRIVATE KEY-----\n`;
  }
  return `${lines.join("\n")}\n`;
}

export function isSheetSyncConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_SHEET_ID &&
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY,
  );
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value;
  }
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL as string;
  const key = normalizePrivateKey(
    process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY as string,
  );
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: email,
      sub: email,
      aud: "https://oauth2.googleapis.com/token",
      scope: "https://www.googleapis.com/auth/spreadsheets",
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  let signature: Buffer;
  try {
    signature = signer.sign(key);
  } catch {
    throw new Error(
      "Format GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY tidak valid. Tulis dalam satu baris di .env.local dalam tanda kutip, pakai \\n sebagai pengganti enter.",
    );
  }
  const assertion = `${unsigned}.${base64UrlEncode(signature)}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) {
    throw new Error(`Google token gagal (${res.status}): ${await res.text()}`);
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("Google token kosong.");
  cachedToken = {
    value: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
  return json.access_token;
}

/** =HYPERLINK("url","teks") -> url; selain itu teks apa adanya. */
function unwrapCell(value: string): string {
  const m = value.match(/^=HYPERLINK\("([^"]+)"/i);
  return m ? m[1] : value;
}

/**
 * Baca seluruh baris sheet pertama sebagai objek per header.
 * valueRenderOption=FORMULA supaya link Maps berupa hyperlink tetap terbaca URL aslinya.
 */
export async function fetchSheetRows(): Promise<Record<string, string>[]> {
  const sheetId = process.env.GOOGLE_SHEET_ID as string;
  const token = await getAccessToken();
  const range = encodeURIComponent("A1:ZZ1000");
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?valueRenderOption=FORMULA`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Sheets API gagal dibaca (${res.status}): ${await res.text()}`);
  }
  const json = (await res.json()) as { values?: string[][] };
  const values = json.values ?? [];
  if (values.length < 2) return [];
  const headers = values[0].map((h) => String(h).trim());
  return values.slice(1).map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = unwrapCell(String(row[i] ?? ""));
    });
    return obj;
  });
}

// ── Fase 2: web -> Spreadsheet ──────────────────────────────────────────────

const FIELD_HEADERS: Record<string, string[]> = {
  no: ["No"],
  nama: ["Nama Tempat", "Nama", "Tempat"],
  maps: ["Maps Tempat", "Maps", "Google Maps", "Link Maps"],
  pengusul: ["Pemilih Tempat", "Pemilih", "Pengusul"],
  progress: ["Progress", "Status"],
  catatan: ["Catatan"],
  kota: ["Kota", "Daerah"],
  negara: ["Negara"],
  rating: ["Rating", "Review"],
  bvId: ["BV_ID", "ID"],
};

function columnLetter(oneBased: number): string {
  let n = oneBased;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function quotedTitle(title: string): string {
  return `'${title.replaceAll("'", "''")}'`;
}

async function sheetsFetch(token: string, path: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://sheets.googleapis.com/v4/spreadsheets${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

async function firstSheetTitle(token: string, sheetId: string): Promise<string> {
  const res = await sheetsFetch(token, `/${sheetId}?fields=sheets(properties(title))`);
  if (!res.ok) throw new Error(`Metadata spreadsheet gagal (${res.status}).`);
  const json = (await res.json()) as { sheets?: Array<{ properties?: { title?: string } }> };
  const title = json.sheets?.[0]?.properties?.title;
  if (!title) throw new Error("Sheet pertama tidak ditemukan.");
  return title;
}

/**
 * Terapkan font Lexend + rata tengah ke area data sheet (header sampai
 * baris terakhir yang terisi). Dipanggil setelah penulisan sync agar
 * tampilan sheet selalu konsisten.
 */
export async function applyLexendCenterFormatting(
  endRowNumber: number,
  endColumnExcl: number,
): Promise<void> {
  if (!isSheetSyncConfigured() || endRowNumber < 1 || endColumnExcl < 1) return;
  const sheetId = process.env.GOOGLE_SHEET_ID as string;
  const token = await getAccessToken();
  const metaRes = await sheetsFetch(
    token,
    `/${sheetId}?fields=sheets(properties(sheetId))`,
  );
  if (!metaRes.ok) throw new Error(`Metadata spreadsheet gagal (${metaRes.status}).`);
  const meta = (await metaRes.json()) as {
    sheets?: Array<{ properties?: { sheetId?: number } }>;
  };
  const numericSheetId = meta.sheets?.[0]?.properties?.sheetId ?? 0;
  // Format selalu menjangkau minimal 200 baris ke depan, supaya baris
  // kosong berikutnya (yang akan diisi manual) ikut Lexend + rata tengah.
  const effectiveEndRow = Math.max(endRowNumber, 200);
  const res = await sheetsFetch(token, `/${sheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          repeatCell: {
            range: {
              sheetId: numericSheetId,
              startRowIndex: 0,
              endRowIndex: effectiveEndRow,
              startColumnIndex: 0,
              endColumnIndex: endColumnExcl,
            },
            cell: {
              userEnteredFormat: {
                textFormat: { fontFamily: "Lexend" },
                wrapStrategy: "WRAP",
                horizontalAlignment: "CENTER",
                verticalAlignment: "MIDDLE",
              },
            },
            fields:
              "userEnteredFormat(textFormat.fontFamily,wrapStrategy,horizontalAlignment,verticalAlignment)",
          },
        },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`Format Lexend/rata tengah gagal (${res.status}): ${await res.text()}`);
  }
}

interface SheetGrid {
  title: string;
  headers: string[];
  rows: string[][]; // termasuk baris header di indeks 0
}

async function fetchGrid(token: string, sheetId: string, title: string): Promise<SheetGrid> {
  const range = encodeURIComponent(`${quotedTitle(title)}!A1:ZZ1000`);
  const res = await sheetsFetch(token, `/${sheetId}/values/${range}?valueRenderOption=FORMULA`);
  if (!res.ok) throw new Error(`Isi spreadsheet gagal dibaca (${res.status}).`);
  const json = (await res.json()) as { values?: string[][] };
  const rows = json.values ?? [];
  const headers = (rows[0] ?? []).map((h) => String(h).trim());
  return { title, headers, rows };
}

function headerIndex(headers: string[], candidates: string[]): number {
  const lower = headers.map((h) => h.trim().toLowerCase());
  for (const c of candidates) {
    const idx = lower.indexOf(c.toLowerCase());
    if (idx >= 0) return idx;
  }
  return -1;
}

/** Teks kunci dari URL Maps: parameter query / segmen /place/, atau string apa adanya. */
function mapsTextKey(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");
  try {
    const u = new URL(s);
    const q = u.searchParams.get("query") || u.searchParams.get("q") || u.searchParams.get("destination");
    if (q) return norm(q);
    const m = u.pathname.match(/\/place\/([^/@]+)/);
    if (m) return norm(decodeURIComponent(m[1]).replace(/\+/g, " "));
  } catch {
    // bukan URL: pakai teks apa adanya
  }
  return norm(s);
}

function findPlaceRow(grid: SheetGrid, place: Place): number {
  // Return nomor baris spreadsheet (header = 1), atau -1 kalau tidak ditemukan.
  const bvIdx = headerIndex(grid.headers, FIELD_HEADERS.bvId);
  const noIdx = headerIndex(grid.headers, FIELD_HEADERS.no);
  const namaIdx = headerIndex(grid.headers, FIELD_HEADERS.nama);
  const mapsIdx = headerIndex(grid.headers, FIELD_HEADERS.maps);
  const no = place.urutan % 10 === 0 ? place.urutan / 10 : null;
  const normName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  for (let i = 1; i < grid.rows.length; i++) {
    const row = grid.rows[i] ?? [];
    if (bvIdx >= 0 && String(row[bvIdx] ?? "").trim() === place.id) return i + 1;
    if (no != null && noIdx >= 0 && parseFloat(String(row[noIdx] ?? "")) === no) return i + 1;
    if (mapsIdx >= 0 && place.mapsUrl) {
      const cellMaps = unwrapCell(String(row[mapsIdx] ?? "")).trim();
      // Sheet ini berisi teks nama di kolom Maps, web berisi URL: cocokkan keduanya.
      if (
        cellMaps.toLowerCase() === place.mapsUrl.trim().toLowerCase() ||
        (mapsTextKey(cellMaps) !== "" &&
          mapsTextKey(cellMaps) === mapsTextKey(place.mapsUrl))
      ) {
        return i + 1;
      }
    }
    if (
      namaIdx >= 0 &&
      normName(String(row[namaIdx] ?? "")) === normName(place.nama)
    ) {
      return i + 1;
    }
  }
  return -1;
}

async function batchWriteCells(
  token: string,
  sheetId: string,
  title: string,
  rowNumber: number,
  entries: Array<[number, string]>, // [indeks kolom 0-based, nilai]
  valueInputOption: "RAW" | "USER_ENTERED" = "RAW",
): Promise<void> {
  const res = await sheetsFetch(token, `/${sheetId}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      valueInputOption,
      data: entries.map(([colIdx, value]) => ({
        range: `${quotedTitle(title)}!${columnLetter(colIdx + 1)}${rowNumber}`,
        values: [[value]],
      })),
    }),
  });
  if (!res.ok) throw new Error(`Tulis sel gagal (${res.status}): ${await res.text()}`);
}

/** Label dari URL Maps: parameter query / segmen /place/, atau "" kalau tidak ada. */
function mapsLabelFromUrl(mapsUrl: string): string {
  try {
    const u = new URL(mapsUrl.trim());
    const q = u.searchParams.get("query") || u.searchParams.get("q") || u.searchParams.get("destination");
    if (q) return q.trim();
    const m = u.pathname.match(/\/place\/([^/@]+)/);
    if (m) return decodeURIComponent(m[1]).replace(/\+/g, " ").trim();
  } catch {
    // bukan URL yang valid
  }
  return "";
}

/**
 * Nilai sel Maps untuk Sheet: semua URL http ditulis sebagai formula
 * HYPERLINK(url;label) — teks sel = label, hover/klik = URL aslinya.
 * Link goo.gl tanpa label menampilkan bentuk pendeknya.
 * Perhatian: spreadsheet locale Indonesia memakai ";" sebagai pemisah
 * argumen formula; dengan "," sel menampilkan #ERROR!.
 */
function mapsHyperlinkCell(mapsUrl: string, label?: string): string {
  const url = mapsUrl.trim();
  if (!/^https?:\/\//i.test(url)) return mapsUrl;
  const goo = url.match(/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl)\/([A-Za-z0-9_-]+)\/?$/i);
  const target = goo ? `https://${goo[1].toLowerCase()}/${goo[2]}` : url;
  const fallbackLabel = goo ? `${goo[1].toLowerCase()}/${goo[2]}` : mapsLabelFromUrl(url) || url;
  const display = label?.trim() ? label.trim() : fallbackLabel;
  return `=HYPERLINK("${target.replaceAll('"', "%22")}";"${display.replaceAll('"', "")}")`;
}

function hyperlinkLabel(cellValue: string): string {
  const m = cellValue.match(/^=HYPERLINK\("[^"]*"\s*;\s*"([^"]*)"\)/i);
  return m ? m[1] : "";
}

function hyperlinkUrl(cellValue: string): string {
  const m = cellValue.match(/^=HYPERLINK\("([^"]+)"/i);
  return m ? m[1] : "";
}

const STAR_STRINGS = [
  "☆☆☆☆☆",
  "★☆☆☆☆",
  "★★☆☆☆",
  "★★★☆☆",
  "★★★★☆",
  "★★★★★",
];

/**
 * Rating 0–5 sebagai teks bintang (mis. 4 -> ★★★★☆), dipilih lewat
 * dropdown validasi bintang di kolom Review. Kosong kalau belum dinilai.
 */
function ratingSheetValue(rating: number | null): string {
  if (rating == null || rating <= 0) return "";
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return STAR_STRINGS[filled];
}

/**
 * Pasang dropdown pilihan bintang (☆☆☆☆☆ s/d ★★★★★) pada kolom Review
 * agar bisa dipilih langsung di sel, seperti chip bintang bawaan Sheets.
 * Chip aslinya sendiri tidak bisa dibuat lewat API (field chip ditolak).
 */
export async function applyReviewStarDropdown(
  endRowNumber: number,
  reviewColIndex: number,
): Promise<void> {
  if (!isSheetSyncConfigured() || reviewColIndex < 0) return;
  const sheetId = process.env.GOOGLE_SHEET_ID as string;
  const token = await getAccessToken();
  const metaRes = await sheetsFetch(token, `/${sheetId}?fields=sheets(properties(sheetId))`);
  if (!metaRes.ok) throw new Error(`Metadata spreadsheet gagal (${metaRes.status}).`);
  const meta = (await metaRes.json()) as {
    sheets?: Array<{ properties?: { sheetId?: number } }>;
  };
  const numericSheetId = meta.sheets?.[0]?.properties?.sheetId ?? 0;
  const res = await sheetsFetch(token, `/${sheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          setDataValidation: {
            range: {
              sheetId: numericSheetId,
              startRowIndex: 1,
              endRowIndex: Math.max(endRowNumber, 200),
              startColumnIndex: reviewColIndex,
              endColumnIndex: reviewColIndex + 1,
            },
            rule: {
              condition: {
                type: "ONE_OF_LIST",
                values: STAR_STRINGS.map((v) => ({ userEnteredValue: v })),
              },
              showCustomUi: true,
              strict: false,
            },
          },
        },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`Dropdown bintang gagal (${res.status}): ${await res.text()}`);
  }
}

function placeSheetEntries(
  grid: SheetGrid,
  place: Place,
  mapsLabel?: string,
): Array<[number, string]> {
  const values: Record<string, string> = {
    no: place.urutan % 10 === 0 ? String(place.urutan / 10) : "",
    nama: place.nama,
    maps: mapsHyperlinkCell(place.mapsUrl, mapsLabel),
    pengusul: place.pengusul,
    progress: STATUS_LABEL[place.status],
    catatan: place.catatan,
    kota: place.kota,
    negara: place.negara,
    rating: ratingSheetValue(place.rating),
    bvId: place.id,
  };
  const entries: Array<[number, string]> = [];
  for (const [field, candidates] of Object.entries(FIELD_HEADERS)) {
    // Kolom No di sheet ini formula =SEQUENCE(...) yang menumpuk (spill):
    // jangan pernah ditulis dari web, akan ditolak Sheets API.
    if (field === "no") continue;
    const idx = headerIndex(grid.headers, candidates);
    if (idx >= 0 && values[field] !== undefined) entries.push([idx, values[field]]);
  }
  return entries;
}

/** Fase 2: tulis satu tempat dari web ke Spreadsheet (update baris yang cocok, atau append baru). */
export async function upsertPlaceInSheet(place: Place): Promise<void> {
  const sheetId = process.env.GOOGLE_SHEET_ID as string;
  const token = await getAccessToken();
  const title = await firstSheetTitle(token, sheetId);
  const grid = await fetchGrid(token, sheetId, title);
  if (headerIndex(grid.headers, FIELD_HEADERS.nama) < 0) {
    throw new Error("Kolom nama tidak ditemukan di spreadsheet.");
  }
  const rowNumber = findPlaceRow(grid, place);
  // Label sel Maps: pakai teks yang sudah ada di sheet kalau ada,
  // fallback teks query dari URL, terakhir nama tempat.
  let mapsLabel = mapsLabelFromUrl(place.mapsUrl) || place.nama;
  if (rowNumber > 0) {
    const mapsIdx = headerIndex(grid.headers, FIELD_HEADERS.maps);
    if (mapsIdx >= 0) {
      const cur = String(grid.rows[rowNumber - 1]?.[mapsIdx] ?? "");
      const parsedLabel = hyperlinkLabel(cur);
      if (parsedLabel) mapsLabel = parsedLabel;
      else if (cur.trim() && !/^https?:\/\//i.test(cur) && !cur.startsWith("=")) {
        mapsLabel = unwrapCell(cur);
      }
    }
  }
  const entries = placeSheetEntries(grid, place, mapsLabel);
  // Sel berformula (HYPERLINK Maps, IMAGE rating) harus ditulis terpisah
  // pakai USER_ENTERED; sel lain tetap RAW supaya teks isi tidak terinterpretasi.
  const formulaEntries = entries.filter(([, v]) => v.startsWith("="));
  const regularEntries = entries.filter(([, v]) => !v.startsWith("="));
  if (rowNumber > 0) {
    await batchWriteCells(token, sheetId, title, rowNumber, regularEntries);
    for (const e of formulaEntries) {
      await batchWriteCells(token, sheetId, title, rowNumber, [e], "USER_ENTERED");
    }
    await applyLexendCenterFormatting(grid.rows.length, grid.headers.length);
    await applyReviewStarDropdown(
      grid.rows.length,
      headerIndex(grid.headers, FIELD_HEADERS.rating),
    );
    return;
  }
  // Baris baru: tulis langsung di baris kosong pertama setelah data.
  // Endpoint append bawaan Sheets tidak dipakai karena deteksi tabelnya
  // membentang sampai baris spill =SEQUENCE(1000) (baris baru mendarat di
  // baris 1512, jauh di bawah data dan di luar jangkauan baca sync).
  const namaIdx = headerIndex(grid.headers, FIELD_HEADERS.nama);
  let targetRow = grid.rows.length + 1;
  for (let i = 1; i < grid.rows.length; i++) {
    if (String(grid.rows[i]?.[namaIdx] ?? "").trim() === "") {
      targetRow = i + 1;
      break;
    }
  }
  await batchWriteCells(token, sheetId, title, targetRow, regularEntries);
  for (const e of formulaEntries) {
    await batchWriteCells(token, sheetId, title, targetRow, [e], "USER_ENTERED");
  }
  await applyLexendCenterFormatting(
    Math.max(grid.rows.length, targetRow),
    grid.headers.length,
  );
  await applyReviewStarDropdown(
    Math.max(grid.rows.length, targetRow),
    headerIndex(grid.headers, FIELD_HEADERS.rating),
  );
}

/**
 * Isi kolom BV_ID untuk baris yang sudah berhasil dicocokkan saat sync Fase 1,
 * supaya sync berikutnya punya kunci stabil walau nama/No/Maps berubah.
 * Diam saja kalau kolom BV_ID belum ada di sheet.
 */
export async function writeBvIdsToSheet(
  cells: Array<{ rowNumber: number; id: string }>,
): Promise<void> {
  if (cells.length === 0 || !isSheetSyncConfigured()) return;
  const sheetId = process.env.GOOGLE_SHEET_ID as string;
  const token = await getAccessToken();
  const title = await firstSheetTitle(token, sheetId);
  const grid = await fetchGrid(token, sheetId, title);
  const bvIdx = headerIndex(grid.headers, FIELD_HEADERS.bvId);
  if (bvIdx < 0) return;
  const data = cells
    .filter((c) => String(grid.rows[c.rowNumber - 1]?.[bvIdx] ?? "").trim() !== c.id)
    .map((c) => ({
      range: `${quotedTitle(title)}!${columnLetter(bvIdx + 1)}${c.rowNumber}`,
      values: [[c.id]],
    }));
  if (data.length === 0) return;
  const res = await sheetsFetch(token, `/${sheetId}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ valueInputOption: "RAW", data }),
  });
  if (!res.ok) throw new Error(`Backfill BV_ID gagal (${res.status}): ${await res.text()}`);
}

/**
 * Tulis sel Maps goo.gl sebagai hyperlink pendek (maps.app.goo.gl/xxx)
 * untuk baris yang sudah cocok saat sync. URL non-goo.gl dilewati.
 */
export async function writeMapsLinksToSheet(
  cells: Array<{ rowNumber: number; mapsUrl: string; label?: string }>,
): Promise<void> {
  if (cells.length === 0 || !isSheetSyncConfigured()) return;
  const sheetId = process.env.GOOGLE_SHEET_ID as string;
  const token = await getAccessToken();
  const title = await firstSheetTitle(token, sheetId);
  const grid = await fetchGrid(token, sheetId, title);
  const mapsIdx = headerIndex(grid.headers, FIELD_HEADERS.maps);
  if (mapsIdx < 0) return;
  const data: Array<{ range: string; values: string[][] }> = [];
  for (const c of cells) {
    const formula = mapsHyperlinkCell(c.mapsUrl, c.label);
    if (!formula.startsWith("=HYPERLINK(")) continue;
    const current = String(grid.rows[c.rowNumber - 1]?.[mapsIdx] ?? "");
    // Sudah terhubung ke URL yang sama (label apa pun): jangan timpa label sel.
    if (current === formula) continue;
    if (hyperlinkUrl(current) && hyperlinkUrl(current) === hyperlinkUrl(formula)) continue;
    data.push({
      range: `${quotedTitle(title)}!${columnLetter(mapsIdx + 1)}${c.rowNumber}`,
      values: [[formula]],
    });
  }
  if (data.length === 0) return;
  const res = await sheetsFetch(token, `/${sheetId}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }),
  });
  if (!res.ok) throw new Error(`Backfill link Maps gagal (${res.status}): ${await res.text()}`);
}

/** Fase 2: kosongkan baris tempat di Spreadsheet (dipakai saat tempat dihapus dari web). */
export async function deletePlaceInSheet(place: Place): Promise<void> {
  const sheetId = process.env.GOOGLE_SHEET_ID as string;
  const token = await getAccessToken();
  const title = await firstSheetTitle(token, sheetId);
  const grid = await fetchGrid(token, sheetId, title);
  const rowNumber = findPlaceRow(grid, place);
  if (rowNumber < 0) return;
  const entries: Array<[number, string]> = [];
  for (const candidates of Object.values(FIELD_HEADERS)) {
    const idx = headerIndex(grid.headers, candidates);
    if (idx >= 0) entries.push([idx, ""]);
  }
  if (entries.length > 0) {
    await batchWriteCells(token, sheetId, title, rowNumber, entries);
  }
  await applyLexendCenterFormatting(grid.rows.length, grid.headers.length);
  await applyReviewStarDropdown(
    grid.rows.length,
    headerIndex(grid.headers, FIELD_HEADERS.rating),
  );
}
