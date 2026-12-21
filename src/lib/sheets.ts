/**
 * Client Google Sheets API pakai service account (JWT bearer -> access token).
 * Dipakai Fase 1 sync: Spreadsheet -> web (satu arah).
 *
 * Env yang dibutuhkan (runtime, jangan commit):
 *  GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
 */
import crypto from "node:crypto";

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

async function getAccessToken(): Promise<string> {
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
  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new Error("Google token kosong.");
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
