import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const COUPLE_ONLY = ["/kelola", "/catur", "/settings"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  let res = NextResponse.next({ request: req });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Dev lokal selalu bebas login (BONVOYAGE_FORCE_AUTH=1 untuk menguji login).
  const isDevBypass =
    process.env.NODE_ENV === "development" &&
    process.env.BONVOYAGE_FORCE_AUTH !== "1";
  if (!url || !anonKey || isDevBypass) return res;

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        cookiesToSet.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const withCookies = (target: NextResponse) => {
    res.cookies.getAll().forEach((c) => target.cookies.set(c.name, c.value, c));
    return target;
  };

  // Login-first di root: belum login diarahkan ke /login (tamu bisa lewat ?guest=1)
  if (pathname === "/" && !user && req.nextUrl.searchParams.get("guest") !== "1") {
    const redirectUrl = req.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = "?next=/";
    return withCookies(NextResponse.redirect(redirectUrl));
  }

  const isCoupleOnly = COUPLE_ONLY.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  if (isCoupleOnly) {
    const emails = (process.env.COUPLE_EMAILS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const allowed = Boolean(user?.email && emails.includes(user.email.toLowerCase()));
    if (!allowed) {
      const redirectUrl = req.nextUrl.clone();
      if (user) {
        redirectUrl.pathname = "/";
        redirectUrl.search = "?forbidden=1";
      } else {
        redirectUrl.pathname = "/login";
        redirectUrl.search = `?next=${encodeURIComponent(pathname)}`;
      }
      return withCookies(NextResponse.redirect(redirectUrl));
    }
  }

  return res;
}

export const config = {
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|images/).*)",
  ],
};
