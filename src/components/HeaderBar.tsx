"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

export default function HeaderBar({ coupleName = "Kita Berdua" }: { coupleName?: string }) {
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
    <header className="flex items-center gap-4 px-5 pb-2 pt-5 lg:px-8">
      <div className="flex items-center gap-2 text-sm text-on-surface-variant">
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
      <div className="relative mx-auto min-w-0 w-full max-w-xl flex-1 sm:flex-none sm:basis-[430px]">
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

      <button
        type="button"
        className={`flex shrink-0 items-center gap-2.5 rounded-full bg-surface py-1.5 pl-1.5 pr-3 shadow-sm transition hover:shadow-card ${pathname === "/" ? "" : "ml-auto"}`}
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
        {/* <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg> */}
      </button>
    </header>
  )
}
