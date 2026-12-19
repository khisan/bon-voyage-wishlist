import { NextResponse } from "next/server";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const reqUrl = new URL(req.url);
  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(new URL("/?auth=notconfigured", reqUrl.origin));
  }
  const nextRaw = reqUrl.searchParams.get("next") ?? "/";
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${reqUrl.origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error || !data?.url) {
    return NextResponse.redirect(new URL("/?auth=error", reqUrl.origin));
  }
  return NextResponse.redirect(data.url);
}
