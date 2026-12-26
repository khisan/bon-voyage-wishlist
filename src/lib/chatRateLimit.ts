import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";

/**
 * Rate-limit chat AI per IP (hash) per hari UTC, disimpan lokal di data/chat-usage.json.
 * Di runtime tanpa filesystem (Cloudflare Workers) penyimpanannya turun ke
 * memori proses agar request chat tidak gagal total.
 */
interface Usage {
  day: string;
  count: number;
  blockedUntil: number;
  minuteStart: number;
  minuteCount: number;
}

type Store = Record<string, Usage>;

const FILE = path.join(process.cwd(), "data", "chat-usage.json");

let queue: Promise<unknown> = Promise.resolve();

// Cadangan di memori proses: di Cloudflare Workers filesystem tidak bisa
// ditulis, jadi tanpa ini save() selalu throw dan chat mati total di prod.
let memoryStore: Store = {};

async function load(): Promise<Store> {
  try {
    memoryStore = JSON.parse(await fs.readFile(FILE, "utf-8")) as Store;
    return memoryStore;
  } catch {
    return memoryStore;
  }
}

async function save(store: Store): Promise<void> {
  memoryStore = store;
  try {
    const tmp = `${FILE}.${process.pid}.tmp`;
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(tmp, JSON.stringify(store, null, 2) + "\n", "utf-8");
    await fs.rename(tmp, FILE);
  } catch (e) {
    // Filesystem tidak tersedia (mis. Cloudflare Workers): hitungan tetap
    // berlaku dari memori proses, jangan gagalkan request chat.
    console.error("[chat-rate-limit] simpan ke file gagal, pakai memori", e);
  }
}

export type RateDecision =
  | { ok: true; remaining: number }
  | { ok: false; reason: "quota" | "burst"; blockedUntil: number; retryAfterSec: number };

export function consumeChatQuota(
  ip: string,
  limits: { daily: number; minute: number }
): Promise<RateDecision> {
  const run = async (): Promise<RateDecision> => {
    const now = Date.now();
    const day = new Date().toISOString().slice(0, 10);
    const key = createHash("sha256").update(ip).digest("hex").slice(0, 16);
    const store = await load();
    let u = store[key];
    if (!u || u.day !== day) {
      u = { day, count: 0, blockedUntil: 0, minuteStart: 0, minuteCount: 0 };
      store[key] = u;
    }
    if (u.blockedUntil > now) {
      return {
        ok: false,
        reason: u.count >= limits.daily ? "quota" : "burst",
        blockedUntil: u.blockedUntil,
        retryAfterSec: Math.max(1, Math.ceil((u.blockedUntil - now) / 1000)),
      };
    }
    const minuteWindow = Math.floor(now / 60000) * 60000;
    if (u.minuteStart !== minuteWindow) {
      u.minuteStart = minuteWindow;
      u.minuteCount = 0;
    }
    u.minuteCount++;
    u.count++;
    if (u.minuteCount > limits.minute) {
      u.blockedUntil = now + 60000;
      await save(store);
      return { ok: false, reason: "burst", blockedUntil: u.blockedUntil, retryAfterSec: 60 };
    }
    if (u.count > limits.daily) {
      const t = new Date();
      t.setUTCHours(24, 0, 0, 0);
      u.blockedUntil = t.getTime();
      await save(store);
      return {
        ok: false,
        reason: "quota",
        blockedUntil: u.blockedUntil,
        retryAfterSec: Math.max(1, Math.ceil((u.blockedUntil - now) / 1000)),
      };
    }
    await save(store);
    return { ok: true, remaining: limits.daily - u.count };
  };
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}
