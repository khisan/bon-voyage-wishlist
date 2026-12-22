import { consumeChatQuota } from "@/lib/chatRateLimit"
import { listPlaces } from "@/lib/store"
import { STATUS_LABEL, type Place } from "@/lib/types"

export const dynamic = "force-dynamic"

const jsonHeaders = { "Content-Type": "application/json" }

const TOPIC_WORDS = [
  "tempat",
  "rekomendasi",
  "destinasi",
  "wishlist",
  "visit",
  "kunjung",
  "libur",
  "jalan-jalan",
  "jalan jalan",
  "travel",
  "wisata",
  "itinerary",
  "rute",
  "budget",
  "kuliner",
  "makan",
  "cafe",
  "kafe",
  "hotel",
  "penginap",
  "pantai",
  "gunung",
  "alam",
  "museum",
  "taman",
  "daftar",
  "status",
  "progress",
  "sudah",
  "belum",
  "rencana",
  "rating",
  "bintang",
  "pengusul",
  "pemilih",
  "catatan",
  "peta",
  "lokasi",
  "dimana",
  "di mana",
]

function textIsOnTopic(text: string, places: Place[]): boolean {
  const t = text.toLowerCase().trim()
  if (
    /^(halo|hai|hello|hi|hei|pagi|siang|malam|assalamualaikum)[!. ]*$/.test(t)
  )
    return true
  if (TOPIC_WORDS.some((w) => t.includes(w))) return true
  const tokens = new Set<string>()
  for (const p of places) {
    for (const w of `${p.nama} ${p.kota}`.toLowerCase().split(/[^a-z0-9]+/)) {
      if (w.length >= 4) tokens.add(w)
    }
  }
  return [...tokens].some((tok) => t.includes(tok))
}

/** Jawaban pendek yang melanjutkan percakapan, mis. "iya", "boleh dong", "gas". */
const AFFIRMATION_RE =
  /^(iya|iyaa|ya|boleh|gas|mau|silakan|oke|ok|yes|yoi|lanjut|terus|coba|buatkan|kasih|jelaskan|detailnya)([!. ]+(dong|ya|kak|mbak|mas))?[!. ]*$/

function isOnTopic(
  text: string,
  places: Place[],
  // history diakhiri pesan user terakhir; konteks = pesan-pesan sebelumnya.
  priorMessages: Array<{ role: string; content: string }>,
): boolean {
  if (textIsOnTopic(text, places)) return true
  if (priorMessages.length === 0) return false
  const t = text.toLowerCase().trim()
  // "iya"/"boleh"/"gas" setelah AI bertanya sesuatu = lanjutkan percakapan.
  if (AFFIRMATION_RE.test(t)) return true
  // Follow-up pendek yang merujuk konteks sebelumnya, mis. "yang di Bandung dong".
  const wordCount = t.split(/\s+/).filter(Boolean).length
  if (wordCount <= 6) {
    return priorMessages
      .slice(-2)
      .some((m) => textIsOnTopic(m.content, places))
  }
  return false
}

function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return xff || req.headers.get("x-real-ip")?.trim() || "unknown"
}

export async function POST(req: Request) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return Response.json(
      { error: "Body tidak valid." },
      { status: 400, headers: jsonHeaders },
    )
  }

  const rawMessages = (body as { messages?: unknown })?.messages
  const history = (Array.isArray(rawMessages) ? rawMessages : [])
    .filter(
      (m): m is { role: string; content: string } =>
        !!m &&
        typeof m === "object" &&
        ((m as { role?: unknown }).role === "user" ||
          (m as { role?: unknown }).role === "assistant") &&
        typeof (m as { content?: unknown }).content === "string",
    )
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }))

  const lastUser = [...history].reverse().find((m) => m.role === "user")
  if (!lastUser) {
    return Response.json(
      { error: "Pesan kosong. Tulis pertanyaan soal tempatnya ya." },
      { status: 400, headers: jsonHeaders },
    )
  }

  // Rate-limit: publik 30/hari + 10/menit per IP; token bypass (kalian berdua) jauh lebih longgar.
  const bypassToken = process.env.AI_CHAT_BYPASS_TOKEN ?? ""
  const isBypass =
    bypassToken !== "" && req.headers.get("x-chat-token") === bypassToken
  const decision = await consumeChatQuota(
    clientIp(req),
    isBypass ? { daily: 500, minute: 30 } : { daily: 30, minute: 10 },
  )
  if (!decision.ok) {
    const msg =
      decision.reason === "quota"
        ? "Kuota chat publik hari ini sudah habis ya. Coba lagi besok."
        : "Kamu mengirim pesan terlalu cepat. Tunggu sebentar lalu coba lagi ya."
    return Response.json(
      {
        error: msg,
        blockedUntil: new Date(decision.blockedUntil).toISOString(),
      },
      {
        status: 429,
        headers: {
          ...jsonHeaders,
          "Retry-After": String(decision.retryAfterSec),
        },
      },
    )
  }

  const places = await listPlaces()

  if (!isOnTopic(lastUser.content, places, history.slice(0, -1))) {
    return Response.json(
      {
        reply:
          "Maaf, aku hanya bisa membantu soal rekomendasi tempat dari wishlist kalian berdua — misalnya \u201Ctempat apa saja yang sudah dikunjungi?\u201D, \u201Crekomendasi tempat di Bandung\u201D, atau \u201Ctempat mana yang belum visit?\u201D",
      },
      { status: 200, headers: jsonHeaders },
    )
  }

  const apiKey = process.env.AI_API_KEY?.trim() ?? ""
  if (!apiKey) {
    return Response.json(
      { error: "AI belum dikonfigurasi di server (AI_API_KEY kosong)." },
      { status: 503, headers: jsonHeaders },
    )
  }

  const baseUrl = (
    process.env.AI_BASE_URL || "https://api.openai.com/v1"
  ).replace(/\/+$/, "")
  const model = process.env.AI_MODEL || "gpt-4o-mini"
  const catalog = places
    .map((p) => {
      const lokasi = [p.kota, p.negara].filter(Boolean).join(", ")
      const rating = p.rating != null ? ` rating ${p.rating}` : ""
      const catatan = p.catatan ? ` catatan: "${p.catatan.slice(0, 120)}"` : ""
      return `- ${p.nama}${lokasi ? ` (${lokasi})` : ""} [${STATUS_LABEL[p.status]}]${rating} pengusul: ${p.pengusul}${catatan}`
    })
    .join("\n")

  const system = [
    "Kamu adalah Asisten Wishlist Bon Voyage, asisten chat di aplikasi daftar tempat berdua (Khisan & Alya).",
    "ATURAN KETAT:",
    "1. Hanya jawab pertanyaan tentang rekomendasi/perjalanan/tempat yang dikunjungi. Tolak topik lain dengan sopan.",
    "2. Utamakan tempat dari daftar wishlist mereka di bawah ini; pakai data daftar apa adanya (status, kota, rating, pengusul) tanpa mengarang.",
    "3. Kamu BOLEH merekomendasikan tempat baru di luar daftar berdasarkan pengetahuan umum traveling, tetapi tandai dengan jelas sebagai 'saran baru (belum ada di wishlist)' dan jangan pernah mengklaim tempat itu sudah ada di daftar.",
    "4. Untuk saran baru, jangan mengarang rating/harga/jam operasional yang spesifik seolah pasti; beri gambaran umum atau akui bila tidak yakin.",
    "5. Boleh menyusun urutan/pilihan (mis. berdasarkan status, kota, atau pengusul) dan membandingkan pilihan dari daftar vs saran baru.",
    "6. Jawab dalam Bahasa Indonesia yang ramah dan ringkas, seolah menyapa pengunjung maupun Khisan & Alya.",
    '7. Jika ada saran baru (di luar daftar), akhiri jawaban dengan tepat satu blok kode json: {"suggestions":[{"nama":"...","kota":"...","negara":"...","catatan":"..."}]} berisi saran-saran baru itu saja. Jika tidak ada saran baru, tulis {"suggestions":[]}.',
    "",
    "Data daftar tempat:",
    catalog || "(daftar masih kosong)",
  ].join("\n")

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, ...history],
        temperature: 0.4,
        max_tokens: 600,
      }),
      signal: AbortSignal.timeout(45000),
    })
    if (!res.ok) {
      const t = await res.text()
      console.error("AI upstream error", res.status, t.slice(0, 200))
      return Response.json(
        {
          error:
            "Layanan AI sedang tidak tersedia. Coba lagi sebentar lagi ya.",
        },
        { status: 502, headers: jsonHeaders },
      )
    }
    const j = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const reply = j.choices?.[0]?.message?.content?.trim() ?? ""
    if (!reply) {
      return Response.json(
        { error: "AI tidak memberikan jawaban. Coba lagi ya." },
        { status: 502, headers: jsonHeaders },
      )
    }
    let suggestions: Array<{
      nama: string
      kota: string
      negara: string
      catatan: string
    }> = []
    let visibleReply = reply
    let match = [...reply.matchAll(/```json\s*(\{[\s\S]*?\})\s*```/g)].pop() as
      | RegExpMatchArray
      | undefined
    if (!match) {
      const raw = reply.match(/\n(\{[\s\S]*\})\s*$/)
      if (raw) match = [raw[0], raw[1]] as unknown as RegExpMatchArray
    }
    if (match) {
      try {
        const parsed = JSON.parse(match[1]) as { suggestions?: unknown }
        if (Array.isArray(parsed.suggestions)) {
          suggestions = parsed.suggestions
            .filter(
              (x): x is Record<string, unknown> => !!x && typeof x === "object",
            )
            .map((x) => ({
              nama:
                typeof x.nama === "string" ? x.nama.trim().slice(0, 120) : "",
              kota:
                typeof x.kota === "string" ? x.kota.trim().slice(0, 80) : "",
              negara:
                typeof x.negara === "string"
                  ? x.negara.trim().slice(0, 80)
                  : "",
              catatan:
                typeof x.catatan === "string"
                  ? x.catatan.trim().slice(0, 300)
                  : "",
            }))
            .filter((x) => x.nama !== "")
            .slice(0, 5)
        }
      } catch {
        suggestions = []
      }
      visibleReply = reply.replace(match[0], "").trim()
    }
    return Response.json(
      { reply: visibleReply, suggestions },
      { status: 200, headers: jsonHeaders },
    )
  } catch (e) {
    console.error("AI upstream fetch failed", e)
    return Response.json(
      {
        error: "Layanan AI sedang tidak tersedia. Coba lagi sebentar lagi ya.",
      },
      { status: 502, headers: jsonHeaders },
    )
  }
}
