"use client"

import { useState, type ReactNode } from "react"
import dynamic from "next/dynamic"
import { useRouter, useSearchParams } from "next/navigation"
import type { Place } from "@/lib/types"
import { STATUS_LABEL } from "@/lib/types"
import PlaceCard from "./PlaceCard"
import PlaceDetail from "./PlaceDetail"
import PlaceForm from "./PlaceForm"

const PlaceMap = dynamic(() => import("./PlaceMap"), {
  ssr: false,
  loading: () => (
    <div className="grid h-[380px] place-items-center rounded-[24px] bg-primary-light/60 text-sm text-on-surface-variant">
      Memuat peta…
    </div>
  ),
})

const STATUS_CHIPS: { value: string; label: string }[] = [
  { value: "", label: "Semua progress" },
  { value: "wishlist", label: STATUS_LABEL.wishlist },
  { value: "planned", label: STATUS_LABEL.planned },
  { value: "visited", label: STATUS_LABEL.visited },
]

const STATUS_DOT_CLASS: Record<string, string> = {
  wishlist: "bg-[#C6CAD6]",
  planned: "bg-[#FFB547]",
  visited: "bg-[#478261]",
}

function PromoCard() {
  return (
    <aside className="overflow-hidden rounded-[24px] bg-gradient-to-b from-promo-bg to-primary-light/70 shadow-card">
      <div className="p-6 pb-0">
        <div className="flex items-start justify-between">
          <h3 className="font-display text-[24px] font-bold leading-tight">
            Mochi&apos;s
            <br />
            Travel Adventure
          </h3>
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="#FA9164"
            aria-hidden
          >
            <path d="M12 13.5c3.2 0 6.5 2 6.5 4.6 0 1.8-1.5 3-3.5 3-1.4 0-2-.7-3-.7s-1.6.7-3 .7c-2 0-3.5-1.2-3.5-3C5.5 15.5 8.8 13.5 12 13.5ZM6.2 8.6c1.2-.5 2.7.7 3.3 2.6.6 1.9.1 3.8-1.1 4.3-1.2.5-2.7-.7-3.3-2.6C4.5 11 5 9.1 6.2 8.6Zm11.6 0c1.2.5 1.7 2.4 1.1 4.3-.6 1.9-2.1 3.1-3.3 2.6-1.2-.5-1.7-2.4-1.1-4.3.6-1.9 2.1-3.1 3.3-2.6ZM9.4 3.6c1.3-.2 2.5 1.3 2.7 3.3.2 2-.7 3.7-2 3.9-1.3.2-2.5-1.3-2.7-3.3-.2-2 .7-3.7 2-3.9Zm5.4 0c1.2.2 2 1.9 1.8 3.9-.2 2-1.4 3.5-2.7 3.3-1.3-.2-2.2-1.9-2-3.9.2-2 1.4-3.5 2.7-3.3Z" />
          </svg>
        </div>
        <p className="mt-1.5 text-sm leading-snug text-on-surface-variant">
          A pawsome journey around the world!
        </p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/assets/promo-cat.png"
        alt="Mochi si kucing travel"
        className="mx-auto w-full max-w-[280px] [mask-image:linear-gradient(to_bottom,black_82%,transparent_99%)]"
      />
      <div className="px-6 pb-6">
        <a
          href="#peta"
          className="block rounded-full bg-primary py-3.5 text-center font-display text-[17px] font-bold text-white shadow-sm transition hover:bg-primary-dark"
        >
          View Experience →
        </a>
      </div>
    </aside>
  )
}

export default function Board({
  places,
  mapPlaces = places,
  totalItems = places.length,
  canEdit = true,
  topPagination,
}: {
  places: Place[]
  mapPlaces?: Place[]
  totalItems?: number
  canEdit?: boolean
  topPagination?: ReactNode
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const status = searchParams.get("status") ?? ""
  const sort = searchParams.get("sort") ?? "recent"

  const [detail, setDetail] = useState<Place | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Place | null>(null)

  function hrefFor(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString())
    if (key !== "page") params.delete("page")
    if (value) params.set(key, value)
    else params.delete(key)
    const qs = params.toString()
    return qs ? `/?${qs}` : "/"
  }

  function handleSort(value: string) {
    const params = new URLSearchParams(searchParams.toString())
    if (value === "recent") params.delete("sort")
    else params.set("sort", value)
    const qs = params.toString()
    router.replace(qs ? `/?${qs}` : "/", { scroll: false })
  }

  return (
    <div>
      {/* Toolbar: sort + tambah */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        <div className="ml-auto flex items-center gap-2.5">
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
              className="shrink-0 whitespace-nowrap rounded-full bg-on-surface px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
            >
              + Tambah Tempat
            </button>
          )}
          <label className="relative flex shrink-0 items-center text-sm text-on-surface-variant">
            <select
              value={sort}
              onChange={(e) => handleSort(e.target.value)}
              className="cursor-pointer appearance-none rounded-full border border-border bg-surface py-2.5 pl-4 pr-9 text-sm font-medium text-on-surface shadow-sm outline-none transition hover:border-primary hover:text-primary-dark focus:border-primary focus:ring-2 focus:ring-primary/25"
              aria-label="Urutkan"
            >
              <option value="recent">Recently added</option>
              <option value="nama">Nama A–Z</option>
              <option value="rating">Rating tertinggi</option>
            </select>
            <svg
              className="pointer-events-none absolute right-3.5 text-on-surface-variant"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </label>
        </div>
      </div>

      {/* Filter progress (dari spreadsheet) */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-on-surface-variant">Progress:</span>
        {STATUS_CHIPS.map((s) => (
          <a
            key={s.label}
            href={hrefFor("status", s.value)}
            className={
              status === s.value
                ? "rounded-full border border-primary bg-primary-light px-3.5 py-1.5 font-semibold text-primary-dark shadow-sm"
                : "rounded-full border border-border bg-surface px-3.5 py-1.5 text-on-surface-variant shadow-sm transition hover:border-primary hover:text-primary-dark"
            }
          >
            {s.value && (
              <span
                className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${STATUS_DOT_CLASS[s.value]}`}
              />
            )}
            {s.label}
          </a>
        ))}
        <span className="ml-auto text-on-surface-variant">
          {totalItems} tempat
        </span>
      </div>

      {/* Pagination atas (hanya tampil di mobile) */}
      {topPagination}

      {/* Grid kartu + panel promo (seperti desain) */}
      {places.length === 0 ? (
        <div className="mt-6 rounded-[24px] border-2 border-dashed border-border bg-surface/60 px-6 py-16 text-center">
          <p className="font-display text-xl font-bold">
            Belum ada tempat di daftar ini
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-on-surface-variant">
            Coba ubah filter, atau tambahkan wishlist baru — link Google
            Maps-nya boleh ditempel langsung.
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
              className="mt-5 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
            >
              + Tambah Tempat
            </button>
          )}
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-6 xl:flex-row xl:items-start">
          <div className="grid flex-1 grid-cols-1 items-start content-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {places.map((p) => (
              <PlaceCard key={p.id} place={p} onOpen={setDetail} />
            ))}
          </div>
          <div className="shrink-0 xl:w-[300px]">
            <div className="xl:sticky xl:top-5">
              <PromoCard />
            </div>
          </div>
        </div>
      )}

      {/* Peta */}
      <section id="peta" className="mt-10 scroll-mt-6">
        <h2 className="font-display text-2xl font-bold">
          Peta Wishlist Berdua
        </h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          Semua tempat yang punya koordinat. Klik pin untuk lihat nama dan link
          Google Maps-nya.
        </p>
        <div className="mt-4 overflow-hidden rounded-[24px] shadow-card">
          <PlaceMap places={mapPlaces} />
        </div>
      </section>

      {detail && (
        <PlaceDetail
          canEdit={canEdit}
          place={places.find((p) => p.id === detail.id) ?? detail}
          onClose={() => setDetail(null)}
          onEdit={(p) => {
            setEditing(p)
            setFormOpen(true)
            setDetail(null)
          }}
        />
      )}
      {formOpen && (
        <PlaceForm
          initial={editing}
          onClose={() => {
            setFormOpen(false)
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}
