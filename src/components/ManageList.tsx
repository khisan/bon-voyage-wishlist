"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { deleteAllAction, deleteManyAction } from "@/lib/actions"
import { STATUS_LABEL, STATUS_PILL_CLASS, type Place } from "@/lib/types"
import PlaceForm from "./PlaceForm"

export default function ManageList({ places }: { places: Place[] }) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<string[]>([])
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Place | null>(null)
  const [confirmSelected, setConfirmSelected] = useState(false)
  const [confirmAll, setConfirmAll] = useState(false)
  const [confirmText, setConfirmText] = useState("")
  const [busy, setBusy] = useState(false)
  const [page, setPage] = useState(1)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return places
    return places.filter((p) =>
      [p.nama, p.kota, p.negara, p.pengusul, p.catatan]
        .join(" ")
        .toLowerCase()
        .includes(q),
    )
  }, [places, query])

  const PAGE_SIZE = 6
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedVisible = visible.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )
  const pageNums: Array<number | "…"> = []
  if (totalPages <= 7) {
    for (let n = 1; n <= totalPages; n++) pageNums.push(n)
  } else {
    const shown = new Set([
      1,
      totalPages,
      currentPage - 1,
      currentPage,
      currentPage + 1,
    ])
    let last = 0
    for (let n = 1; n <= totalPages; n++) {
      if (!shown.has(n)) continue
      if (last && n - last > 1) pageNums.push("…")
      pageNums.push(n)
      last = n
    }
  }

  const allVisibleSelected =
    pagedVisible.length > 0 &&
    pagedVisible.every((p) => selected.includes(p.id))

  function toggleOne(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  function toggleAllVisible() {
    if (allVisibleSelected) {
      const pageIds = new Set(pagedVisible.map((p) => p.id))
      setSelected((prev) => prev.filter((id) => !pageIds.has(id)))
    } else {
      setSelected((prev) => [
        ...new Set([...prev, ...pagedVisible.map((p) => p.id)]),
      ])
    }
  }

  async function handleDeleteSelected() {
    setBusy(true)
    try {
      await deleteManyAction(selected)
      setSelected([])
      setPage(1)
      setConfirmSelected(false)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteAll() {
    setBusy(true)
    try {
      await deleteAllAction()
      setSelected([])
      setPage(1)
      setConfirmAll(false)
      setConfirmText("")
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const selectedPlaces = places.filter((p) => selected.includes(p.id))

  function renderPagination() {
    return (
      <>
        <nav
          className="flex flex-wrap items-center justify-center gap-2"
          aria-label="Navigasi halaman kelola"
        >
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
            className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium shadow-sm transition hover:border-primary hover:text-primary-dark disabled:cursor-not-allowed disabled:opacity-40"
          >
            ← Sebelumnya
          </button>
          {pageNums.map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className="px-1 text-on-surface-variant">
                …
              </span>
            ) : n === currentPage ? (
              <span
                key={n}
                aria-current="page"
                className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm"
              >
                {n}
              </span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => setPage(n)}
                className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium shadow-sm transition hover:border-primary hover:text-primary-dark"
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            disabled={currentPage === totalPages}
            onClick={() => setPage(currentPage + 1)}
            className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium shadow-sm transition hover:border-primary hover:text-primary-dark disabled:cursor-not-allowed disabled:opacity-40"
          >
            Berikutnya →
          </button>
        </nav>
        <p className="text-center text-xs text-on-surface-variant mt-3">
          Halaman {currentPage} dari {totalPages} · {visible.length} tempat ·{" "}
          {selected.length} dipilih
        </p>
      </>
    )
  }

  return (
    <div className="mt-6 space-y-6">
      {/* Pagination atas khusus mobile */}
      {totalPages > 1 && <div className="md:hidden">{renderPagination()}</div>}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-[24px] bg-surface p-4 shadow-card">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(1)
          }}
          placeholder="Cari nama tempat, kota, atau pengusul…"
          className="min-w-[220px] flex-1 rounded-full border border-border bg-background px-4 py-2.5 text-sm outline-none transition placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/25"
        />
        <span className="text-sm text-on-surface-variant">
          {selected.length} dipilih dari {places.length} tempat
        </span>
        <button
          type="button"
          disabled={selected.length === 0}
          onClick={() => setConfirmSelected(true)}
          className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Hapus yang Dipilih ({selected.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
          className="rounded-full bg-on-surface px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
        >
          + Tambah Tempat
        </button>
      </div>

      {/* Daftar dengan checkbox */}
      <section className="overflow-hidden rounded-[24px] bg-surface shadow-card">
        <label className="flex cursor-pointer items-center gap-3 border-b border-border bg-background/60 px-5 py-3.5 text-sm font-medium">
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={toggleAllVisible}
            className="h-[18px] w-[18px] accent-primary"
            aria-label="Pilih semua di halaman ini"
          />
          Pilih semua di halaman ini ({pagedVisible.length})
        </label>

        {visible.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-display text-xl font-bold">
              {places.length === 0
                ? "Belum ada tempat"
                : "Tidak ada hasil pencarian"}
            </p>
            <p className="mt-2 text-sm text-on-surface-variant">
              {places.length === 0
                ? "Tambahkan wishlist pertama lewat tombol Tambah Tempat."
                : "Coba kata kunci pencarian lain."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {pagedVisible.map((p) => {
              const checked = selected.includes(p.id)
              const lokasi = [p.kota, p.negara].filter(Boolean).join(", ")
              return (
                <li
                  key={p.id}
                  className={`flex items-center gap-3.5 px-5 py-3.5 transition ${
                    checked ? "bg-primary-light/50" : "hover:bg-background/70"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleOne(p.id)}
                    className="h-[18px] w-[18px] shrink-0 accent-primary"
                    aria-label={`Pilih ${p.nama}`}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      p.fotoUrl || `https://picsum.photos/seed/${p.id}/200/140`
                    }
                    alt=""
                    className="h-14 w-20 shrink-0 rounded-xl object-cover"
                    loading="lazy"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[17px] font-bold leading-snug">
                      {p.nama}
                    </p>
                    <p className="truncate text-sm text-on-surface-variant">
                      {lokasi}
                      {p.pengusul && <> · oleh {p.pengusul}</>}
                    </p>
                  </div>
                  <span
                    className={`hidden shrink-0 rounded-full px-3 py-1 text-xs font-semibold shadow-sm sm:inline-block ${STATUS_PILL_CLASS[p.status]}`}
                  >
                    {STATUS_LABEL[p.status]}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(p)
                      setFormOpen(true)
                    }}
                    className="shrink-0 rounded-full border border-border px-4 py-2 text-[13px] font-medium transition hover:border-primary hover:text-primary-dark"
                  >
                    Ubah
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Pagination bawah khusus desktop; di mobile pakai versi atas */}
      {totalPages > 1 && (
        <div className="hidden md:block">{renderPagination()}</div>
      )}

      {/* Zona berbahaya: hapus semua */}
      <section className="rounded-[24px] border border-red-200 bg-red-50/60 p-6">
        <h2 className="font-display text-lg font-bold text-red-800">
          Zona Berbahaya
        </h2>
        <p className="mt-1 max-w-xl text-sm text-red-900/70">
          Hapus semua data akan menghapus permanen seluruh {places.length}{" "}
          tempat beserta status dan catatannya. Export JSON dulu dari halaman
          Settings sebagai cadangan.
        </p>
        <button
          type="button"
          disabled={places.length === 0}
          onClick={() => {
            setConfirmText("")
            setConfirmAll(true)
          }}
          className="mt-4 rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Hapus Semua Data
        </button>
      </section>

      {/* Modal: konfirmasi hapus yang dipilih */}
      {confirmSelected && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm"
          onClick={() => setConfirmSelected(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-surface p-6 shadow-soft"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi hapus terpilih"
          >
            <h3 className="font-display text-xl font-bold">
              Hapus {selected.length} tempat terpilih?
            </h3>
            <ul className="mt-3 max-h-44 space-y-1 overflow-y-auto text-sm text-on-surface-variant">
              {selectedPlaces.slice(0, 8).map((p) => (
                <li key={p.id} className="truncate">
                  • {p.nama}
                </li>
              ))}
              {selectedPlaces.length > 8 && (
                <li>…dan {selectedPlaces.length - 8} lainnya</li>
              )}
            </ul>
            <p className="mt-3 text-sm text-on-surface-variant">
              Tindakan ini tidak bisa dibatalkan.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSelected(false)}
                className="rounded-full border border-border px-5 py-2.5 text-sm font-medium transition hover:bg-background"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDeleteSelected}
                className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                {busy ? "Menghapus…" : `Ya, hapus ${selected.length} tempat`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: konfirmasi hapus semua (ketik HAPUS) */}
      {confirmAll && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm"
          onClick={() => setConfirmAll(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-surface p-6 shadow-soft"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi hapus semua data"
          >
            <h3 className="font-display text-xl font-bold text-red-800">
              Hapus semua data?
            </h3>
            <p className="mt-2 text-sm text-on-surface-variant">
              Seluruh {places.length} tempat akan dihapus permanen. Ketik{" "}
              <strong className="text-on-surface">HAPUS</strong> untuk
              melanjutkan.
            </p>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="HAPUS"
              autoFocus
              className="mt-4 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-200"
            />
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAll(false)}
                className="rounded-full border border-border px-5 py-2.5 text-sm font-medium transition hover:bg-background"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy || confirmText.trim().toUpperCase() !== "HAPUS"}
                onClick={handleDeleteAll}
                className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? "Menghapus…" : "Ya, hapus semua"}
              </button>
            </div>
          </div>
        </div>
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
