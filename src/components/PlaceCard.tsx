"use client"

import { STATUS_LABEL, STATUS_PILL_CLASS, type Place } from "@/lib/types"
import { StarRatingDisplay } from "./StarRating"

interface Props {
  place: Place
  onOpen: (place: Place) => void
}

export default function PlaceCard({ place, onOpen }: Props) {
  const lokasi = [place.kota, place.negara].filter(Boolean).join(", ")

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[24px] bg-surface shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-soft">
      <div className="relative aspect-[3/2] w-full shrink-0 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={place.fotoUrl || `https://picsum.photos/seed/${place.id}/900/600`}
          alt={place.nama}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          loading="lazy"
        />
        <span className={`absolute bottom-3.5 left-3.5 rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${STATUS_PILL_CLASS[place.status]}`}>
          {STATUS_LABEL[place.status]}
        </span>
      </div>

      <div className="flex flex-1 items-center justify-between gap-3 px-5 pb-5 pt-4">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-[19px] font-bold leading-snug">
            {place.nama}
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-on-surface-variant">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="#FA9164"
              aria-hidden
            >
              <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
            </svg>
            {lokasi}
          </p>
          {place.rating != null && (
            <p className="mt-1.5 flex items-center gap-2 text-sm">
              <StarRatingDisplay value={place.rating} size={15} />
              <span className="shrink-0 font-semibold">
                {place.rating.toFixed(1)}
              </span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onOpen(place)}
          className="shrink-0 whitespace-nowrap rounded-full border border-primary px-3.5 py-1.5 text-[13px] font-medium text-primary-dark transition hover:bg-primary hover:text-white"
        >
          View Details
        </button>
      </div>
    </article>
  )
}
