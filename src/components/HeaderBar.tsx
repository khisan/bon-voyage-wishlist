"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

export default function HeaderBar({
  coupleName = "Kita Berdua",
  userEmail = null,
  authConfigured = false,
}: {
  coupleName?: string
  userEmail?: string | null
  authConfigured?: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const initial = (coupleName.trim()[0] ?? "K").toUpperCase()
  const searchParams = useSearchParams()
  const [q, setQ] = useState(searchParams.get("q") ?? "")

  useEffect(() => {
    setQ(searchParams.get("q") ?? "")
  }, [searchParams])

  useEffect(() => {
    const current = searchParams.get("q") ?? ""
    if (q === current) return
    const t = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString())
      if (q) params.set("q", q)
      else params.delete("q")
      params.delete("page")
      router.replace(`/?${params.toString()}`, { scroll: false })
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  return (
    <header className="flex flex-wrap items-center gap-4 px-5 pb-2 pt-5 lg:px-8">
      <div className="mr-auto flex items-center gap-2 text-sm text-on-surface-variant lg:mr-0">
        <span className="lg:hidden">
          <svg
            width="26"
            height="26"
            viewBox="0 0 34 34"
            fill="none"
            aria-hidden
          >
            {[0, 72, 144, 216, 288].map((deg) => (
              <ellipse
                key={deg}
                cx="17"
                cy="8.5"
                rx="5"
                ry="7.5"
                fill="#FA9164"
                transform={`rotate(${deg} 17 17)`}
              />
            ))}
            <circle cx="17" cy="17" r="3.2" fill="#FFF3EC" />
          </svg>
        </span>
        <span className="font-medium text-on-surface">
          {pathname?.startsWith("/settings")
            ? "Settings"
            : pathname?.startsWith("/kelola")
              ? "Kelola Tempat"
              : pathname?.startsWith("/catur")
                ? "Catur Berdua"
                : "Wishlist"}
        </span>
      </div>

      {pathname === "/" && (
        <div className="relative order-3 min-w-0 basis-full w-full max-w-xl flex-1 lg:order-none lg:mx-auto lg:flex-none lg:basis-[430px]">
          <svg
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search destinations, hotels, or activities…"
            className="w-full rounded-full border border-border bg-surface py-3 pl-11 pr-4 text-sm shadow-sm outline-none transition placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/25"
          />
        </div>
      )}

      {/* <button
        type="button"
        aria-label="Notifikasi"
        title="Notifikasi (segera)"
        className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface shadow-sm transition hover:text-primary-dark"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-surface" />
      </button> */}

      {authConfigured && !userEmail ? (
        <a
          href="/login"
          className={`flex shrink-0 items-center gap-2.5 rounded-full bg-surface py-1.5 pl-1.5 pr-3 shadow-sm transition hover:shadow-card ${pathname === "/" ? "" : "ml-auto"}`}
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-primary to-primary-dark font-display text-sm font-bold text-white">
            {initial}
          </span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block text-sm font-semibold">Login Google</span>
            <span className="block text-[11px] text-on-surface-variant">
              Khusus Khisan &amp; Alya
            </span>
          </span>
        </a>
      ) : (
        <div className="ml-auto flex items-center gap-3">
          {userEmail && (
            <form action="/auth/logout" method="post">
              <button
                type="submit"
                title={`Keluar (${userEmail})`}
                aria-label="Log out"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface shadow-sm transition hover:text-primary-dark"
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="m16 17 5-5-5-5" />
                  <path d="M21 12H9" />
                </svg>
              </button>
            </form>
          )}
          <button
            type="button"
            className="flex shrink-0 items-center gap-2.5 rounded-full bg-surface py-1.5 pl-1.5 pr-3 shadow-sm transition hover:shadow-card"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-primary to-primary-dark font-display text-sm font-bold text-white">
              {initial}
            </span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-sm font-semibold">{coupleName}</span>
              <span className="block text-[11px] text-on-surface-variant">
                Couple account
              </span>
            </span>
          </button>
        </div>
      )}
    </header>
  )
}
