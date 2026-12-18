"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { createPlaceAction, resolveMapsAction, updatePlaceAction } from "@/lib/actions"
import { StarRatingInput } from "./StarRating"
import { parseCoordsFromMapsUrl } from "@/lib/gmaps"
import { PENGUSUL_OPTIONS, STATUS_LABEL, type Place } from "@/lib/types"

interface Props {
  initial: Place | null
  onClose: () => void
}

const inputCls =
  "w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
const labelCls = "mb-1.5 block text-[13px] font-medium text-on-surface-variant"

export default function PlaceForm({ initial, onClose }: Props) {
  const router = useRouter()
  const [mapsUrl, setMapsUrl] = useState(initial?.mapsUrl ?? "")
  const [latStr, setLatStr] = useState(initial?.lat != null ? String(initial.lat) : "")
  const [lngStr, setLngStr] = useState(initial?.lng != null ? String(initial.lng) : "")
  const [kota, setKota] = useState(initial?.kota ?? "")
  const [negara, setNegara] = useState(initial?.negara ?? "")
  const lastAttemptRef = useRef(initial?.mapsUrl ?? "")
  const [resolving, setResolving] = useState(false)

  // Auto-fill dari URL Maps yang ditempel: resolve link pendek + reverse geocode kota/negara.
  // Guard memakai URL terakhir yang dicoba (bukan URL awal), supaya hapus lalu tempel
  // URL yang sama tetap ter-resolve; saat field dikosongkan, guard direset.
  useEffect(() => {
    const url = mapsUrl.trim()
    if (!url) {
      lastAttemptRef.current = ""
      return
    }
    if (url === lastAttemptRef.current) return
    lastAttemptRef.current = url
    const direct = parseCoordsFromMapsUrl(url)
    if (direct) {
      setLatStr(direct.lat.toFixed(6))
      setLngStr(direct.lng.toFixed(6))
    }
    const t = setTimeout(async () => {
      setResolving(true)
      try {
        const r = await resolveMapsAction(url)
        if (r.lat != null && r.lng != null) {
          setLatStr(r.lat.toFixed(6))
          setLngStr(r.lng.toFixed(6))
          if (r.kota) setKota(r.kota)
          if (r.negara) setNegara(r.negara)
        }
      } catch {
        // biarkan manual; keterangan di bawah field tetap menunjukkan statusnya
      } finally {
        setResolving(false)
      }
    }, 700)
    return () => clearTimeout(t)
  }, [mapsUrl])
  const [pengusul, setPengusul] = useState<string>(
    initial &&
      (PENGUSUL_OPTIONS as readonly string[]).includes(initial.pengusul)
      ? initial.pengusul
      : "Khisan",
  )
  const [rating, setRating] = useState<number>(initial?.rating ?? 0)
  const [saving, setSaving] = useState(false)
  const coords =
    parseCoordsFromMapsUrl(mapsUrl) ??
    (Number(latStr) && Number(lngStr) ? { lat: Number(latStr), lng: Number(lngStr) } : null)

  async function handleSubmit(fd: FormData) {
    setSaving(true)
    try {
      if (initial) await updatePlaceAction(initial.id, fd)
      else await createPlaceAction(fd)
      onClose()
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/45 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="mx-auto my-6 w-[min(720px,calc(100%-2rem))] rounded-[24px] bg-surface p-6 shadow-soft sm:p-8"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={initial ? "Ubah tempat" : "Tambah tempat"}
      >
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold">
              {initial ? "Ubah Tempat" : "Tambah Tempat Baru"}
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Link Google Maps cukup ditempel — koordinatnya diambil otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-9 w-9 place-items-center rounded-full bg-background text-lg leading-none transition hover:bg-primary-light"
          >
            ×
          </button>
        </div>

        <form action={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="f-nama">
              Nama Tempat *
            </label>
            <input
              id="f-nama"
              name="nama"
              required
              defaultValue={initial?.nama ?? ""}
              className={inputCls}
              placeholder="cth. Pantai Pandawa"
            />
          </div>

          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="f-maps">
              Link Google Maps
            </label>
            <input
              id="f-maps"
              name="mapsUrl"
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              className={inputCls}
              placeholder="https://www.google.com/maps/… atau goo.gl/…"
            />
            <p className="mt-1.5 text-xs text-on-surface-variant">
              {resolving
                ? "Mengambil koordinat, kota, dan negara dari link…"
                : coords
                  ? `Koordinat terdeteksi: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)} — pin peta akan muncul otomatis.`
                  : "Belum terdeteksi koordinat dari link ini; isi Lat/Lng manual atau pin akan kosong."}
            </p>
          </div>

          <div>
            <label className={labelCls} htmlFor="f-lat">
              Latitude
            </label>
            <input
              id="f-lat"
              name="lat"
              type="number"
              step="any"
              value={latStr} onChange={(e) => setLatStr(e.target.value)}
              className={inputCls}
              placeholder="-8.4095"
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="f-lng">
              Longitude
            </label>
            <input
              id="f-lng"
              name="lng"
              type="number"
              step="any"
              value={lngStr} onChange={(e) => setLngStr(e.target.value)}
              className={inputCls}
              placeholder="115.1889"
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="f-kota">
              Kota / Daerah
            </label>
            <input
              id="f-kota"
              name="kota"
              value={kota} onChange={(e) => setKota(e.target.value)}
              className={inputCls}
              placeholder="Bali"
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="f-negara">
              Negara
            </label>
            <input
              id="f-negara"
              name="negara"
              value={negara} onChange={(e) => setNegara(e.target.value)}
              className={inputCls}
              placeholder="Indonesia"
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="f-status">
              Progress
            </label>
            <select
              id="f-status"
              name="status"
              defaultValue={initial?.status ?? "wishlist"}
              className={inputCls}
            >
              {(Object.entries(STATUS_LABEL) as [string, string][]).map(
                ([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ),
              )}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="f-pengusul">
              Pemilih Tempat
            </label>
            <select
              id="f-pengusul"
              name="pengusul"
              value={pengusul}
              onChange={(e) => setPengusul(e.target.value)}
              className={inputCls}
            >
              {PENGUSUL_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Review</label>
            <StarRatingInput value={rating} onChange={setRating} />
            <input
              type="hidden"
              name="rating"
              value={rating === 0 ? "" : rating}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="f-catatan">
              Catatan
            </label>
            <textarea
              id="f-catatan"
              name="catatan"
              rows={3}
              defaultValue={initial?.catatan ?? ""}
              className={inputCls}
              placeholder="Rencana, budget, hal yang perlu dicek…"
            />
          </div>

          <div className="mt-2 flex flex-wrap justify-end gap-3 sm:col-span-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-border px-5 py-2.5 text-sm font-medium transition hover:bg-background"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark disabled:opacity-60"
            >
              {saving
                ? "Menyimpan…"
                : initial
                  ? "Simpan Perubahan"
                  : "Tambah Tempat"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
