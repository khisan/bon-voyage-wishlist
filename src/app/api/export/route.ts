import { listPlaces } from "@/lib/store"
import { isCoupleUser, isSupabaseConfigured } from "@/lib/supabase/server"
import { STATUS_LABEL } from "@/lib/types"

export const dynamic = "force-dynamic"

function csvEscape(v: unknown): string {
  const s = String(v ?? "")
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function GET(req: Request) {
  const format =
    new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "json"
  if (isSupabaseConfigured() && !(await isCoupleUser())) {
    return new Response("Hanya Khisan & Alya yang bisa mengexport data.", {
      status: 403,
    })
  }
  const places = await listPlaces()

  if (format === "csv") {
    const header = [
      "No",
      "Nama Tempat",
      "Maps Tempat",
      "Pemilih Tempat",
      "Progress",
      "Rating",
      "Catatan",
      "Lat",
      "Longitude",
    ]
    const rows = places.map((p, i) => [
      i + 1,
      p.nama,
      p.mapsUrl,
      p.pengusul,
      STATUS_LABEL[p.status],
      p.rating ?? "",
      p.catatan,
      p.lat ?? "",
      p.lng ?? "",
    ])
    const body = [header, ...rows]
      .map((r) => r.map(csvEscape).join(","))
      .join("\n")
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=bon-voyage-places.csv",
      },
    })
  }

  return new Response(JSON.stringify(places, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": "attachment; filename=bon-voyage-places.json",
    },
  })
}
