"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deletePlaceAction } from "@/lib/actions";
import { STATUS_LABEL, STATUS_PILL_CLASS, type Place } from "@/lib/types"
import { StarRatingDisplay } from "./StarRating";

interface Props {
  place: Place;
  onClose: () => void;
  onEdit: (place: Place) => void;
  canEdit?: boolean;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3 py-2.5 text-sm">
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export default function PlaceDetail({ place, onClose, onEdit, canEdit = true }: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const lokasi = [place.kota, place.negara].filter(Boolean).join(", ");

  async function handleDelete() {
    setDeleting(true);
    await deletePlaceAction(place.id);
    onClose();
    router.refresh();
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/45 backdrop-blur-sm" onClick={onClose}>
      <div
        className="mx-auto my-6 w-[min(640px,calc(100%-2rem))] overflow-hidden rounded-[24px] bg-surface shadow-soft"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={place.nama}
      >
        <div className="relative h-56">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={place.fotoUrl || `https://picsum.photos/seed/${place.id}/1200/600`} alt={place.nama} className="h-full w-full object-cover" />
          <button
            type="button" onClick={onClose} aria-label="Tutup"
            className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/95 text-lg leading-none shadow transition hover:scale-105"
          >
            ×
          </button>
          <span className={`absolute bottom-4 left-4 rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${STATUS_PILL_CLASS[place.status]}`}>
            {STATUS_LABEL[place.status]}
          </span>
        </div>

        <div className="p-6 sm:p-7">
          <h2 className="font-display text-[26px] font-bold leading-tight">{place.nama}</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            {lokasi}
            {place.rating != null && (
              <>
                {" · "}
                <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
                  <StarRatingDisplay value={place.rating} size={15} />
                  {place.rating.toFixed(1)}
                </span>
              </>
            )}
          </p>

          <dl className="mt-4 divide-y divide-border/70">
            <Row label="Pemilih Tempat">{place.pengusul || "—"}</Row>
            <Row label="Progress">{STATUS_LABEL[place.status]}</Row>
            {place.catatan && (
              <Row label="Catatan">
                <span className="whitespace-pre-line">{place.catatan}</span>
              </Row>
            )}
            <Row label="Koordinat">
              {place.lat != null && place.lng != null
                ? `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`
                : "Belum ada — link Maps belum mengandung koordinat"}
            </Row>
          </dl>

          <div className="mt-5 flex flex-wrap gap-2.5">
            {place.mapsUrl && (
              <a
                href={place.mapsUrl} target="_blank" rel="noreferrer"
                className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
              >
                Buka di Google Maps ↗
              </a>
            )}
            {canEdit && (
<button
              type="button" onClick={() => onEdit(place)}
              className="rounded-full border border-border px-5 py-2.5 text-sm font-medium transition hover:bg-background"
            >
              Ubah
            </button>
                        )}
            {canEdit && (confirming ? (
              <span className="flex items-center gap-2 text-sm">
                <span className="text-red-600">Hapus tempat ini?</span>
                <button type="button" disabled={deleting} onClick={handleDelete} className="rounded-full bg-red-600 px-4 py-2 font-semibold text-white disabled:opacity-60">
                  {deleting ? "Menghapus…" : "Ya, hapus"}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="rounded-full border border-border px-4 py-2">
                  Batal
                </button>
              </span>
            ) : (
              <button
                type="button" onClick={() => setConfirming(true)}
                className="rounded-full border border-red-200 px-5 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50"
              >
                Hapus
              </button>
))}
          </div>
        </div>
      </div>
    </div>
  );
}
