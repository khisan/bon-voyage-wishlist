import { NextResponse } from "next/server";
import { isSheetSyncConfigured } from "@/lib/sheets";
import { syncSheetToPlaces } from "@/lib/sheetSync";

export const dynamic = "force-dynamic";

/**
 * Endpoint polling Fase 1 (Sheet -> web).
 * Panggil dari cron eksternal (mis. cron-job.org) dengan header:
 *   Authorization: Bearer <SYNC_CRON_SECRET>
 */
export async function GET(req: Request) {
  const secret = process.env.SYNC_CRON_SECRET ?? "";
  if (!secret || !isSheetSyncConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Sync belum dikonfigurasi." },
      { status: 503 },
    );
  }
  const auth = req.headers.get("authorization") ?? "";
  // Header Bearer adalah jalur utama; ?secret= sebagai fallback untuk
  // layanan cron yang tidak bisa mengisi header kustom.
  const querySecret = new URL(req.url).searchParams.get("secret") ?? "";
  if (auth !== `Bearer ${secret}` && querySecret !== secret) {
    return NextResponse.json({ ok: false, error: "Tidak terotorisasi." }, { status: 401 });
  }
  try {
    const summary = await syncSheetToPlaces();
    return NextResponse.json({ ok: true, summary });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Sync gagal." },
      { status: 500 },
    );
  }
}
