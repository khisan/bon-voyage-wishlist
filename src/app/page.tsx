import { Suspense } from "react"
import { listPlaces } from "@/lib/store"
import type { PlaceStatus } from "@/lib/types"
import Board from "@/components/Board"

export const dynamic = "force-dynamic"

function StatIcon({ d, filled = false }: { d: string; filled?: boolean }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  )
}

const STATS_ICONS = {
  saved: "M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6.2a5 5 0 1 1 7.5 6.4Z",
  pin: "M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  clock: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Zm0-13v5l3 3",
  check: "M20 6 9 17l-5-5",
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function HomePage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const sp = await searchParams
  const get1 = (k: string) =>
    typeof sp[k] === "string" ? (sp[k] as string) : ""

  const status = get1("status")
  const q = get1("q").toLowerCase().trim()
  const sort = get1("sort") || "recent"

  const all = await listPlaces()
  let filtered = [...all]
  if (
    (["wishlist", "planned", "visited"] as PlaceStatus[]).includes(
      status as PlaceStatus,
    )
  ) {
    filtered = filtered.filter((p) => p.status === status)
  }
  if (q) {
    filtered = filtered.filter((p) =>
      [p.nama, p.kota, p.negara, p.pengusul, p.catatan]
        .join(" ")
        .toLowerCase()
        .includes(q),
    )
  }
  if (sort === "nama") filtered.sort((a, b) => a.nama.localeCompare(b.nama))
  else if (sort === "rating")
    filtered.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1))
  else filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const stats = [
    {
      icon: STATS_ICONS.saved,
      filled: true,
      label: "Total Tempat",
      value: all.length,
    },
    {
      icon: STATS_ICONS.clock,
      filled: false,
      label: "Belum visit",
      value: all.filter((p) => p.status === "wishlist").length,
    },
    {
      icon: STATS_ICONS.pin,
      filled: false,
      label: "Rencana visit",
      value: all.filter((p) => p.status === "planned").length,
    },
    {
      icon: STATS_ICONS.check,
      filled: false,
      label: "Sudah visit",
      value: all.filter((p) => p.status === "visited").length,
    },
  ]

  return (
    <>
      {/* Hero sesuai desain Stitch */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-surface via-hero-tint to-primary-soft shadow-card">
        <svg
          className="pointer-events-none absolute right-[330px] top-7 hidden xl:block"
          width="180"
          height="80"
          viewBox="0 0 180 80"
          fill="none"
          aria-hidden
        >
          <path
            d="M5 65 C60 10 130 10 170 40"
            stroke="#F8C4A8"
            strokeWidth="2.5"
            strokeDasharray="7 8"
            strokeLinecap="round"
          />
          <path d="M165 30l10 12-14 2Z" fill="#E8B49B" />
        </svg>
        <p className="absolute right-6 top-7 z-10 hidden w-48 rotate-[-4deg] text-right font-display text-[22px] font-medium italic leading-snug text-on-surface-variant/80 xl:block">
          Keep dreaming,
          <br />
          keep traveling!
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/assets/hero-cat.png"
          alt="Mochi si kucing dengan paspor"
          className="pointer-events-none absolute right-[130px] bottom-0 hidden h-[92%] w-auto object-contain object-bottom [mask-image:radial-gradient(ellipse_at_center,black_58%,transparent_80%)] md:block"
        />
        <div className="relative px-7 pb-7 pt-8 sm:px-9">
          <h1 className="font-display text-[42px] font-bold leading-none tracking-tight sm:text-[54px]">
            Our Wishlist
          </h1>
          <p className="mt-3 text-[17px] text-on-surface-variant">
            All the places you dream of visiting.
          </p>

          <div className="mt-7 inline-flex max-w-full flex-wrap items-center rounded-full bg-white/85 py-2.5 pl-3 pr-2 shadow-sm backdrop-blur">
            {stats.map((s, i) => (
              <div
                key={s.label}
                className={
                  i > 0
                    ? "flex items-center border-l border-border"
                    : "flex items-center"
                }
              >
                <div className="flex items-center gap-2.5 px-4">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-light text-primary-dark">
                    <StatIcon d={s.icon} filled={s.filled} />
                  </span>
                  <span className="leading-tight">
                    <span className="block text-[11px] text-on-surface-variant">
                      {s.label}
                    </span>
                    <span className="block font-display text-[17px] font-bold">
                      {String(s.value).padStart(2, "0")}
                    </span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Suspense
        fallback={
          <div className="mt-6 rounded-[24px] bg-surface p-10 text-center text-sm text-on-surface-variant shadow-card">
            Memuat wishlist…
          </div>
        }
      >
        <Board places={filtered} />
      </Suspense>
    </>
  )
}
