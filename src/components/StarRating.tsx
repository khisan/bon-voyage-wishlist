"use client"

import { useState } from "react"

const STAR_PATH =
  "M12 2l2.9 6.26 6.6.72-4.9 4.55 1.35 6.47L12 16.9 6.05 20l1.35-6.47-4.9-4.55 6.6-.72L12 2Z"

export function StarRatingDisplay({
  value,
  size = 16,
}: {
  value: number
  size?: number
}) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100))
  const row = (filled: boolean) => (
    <span
      className={`inline-flex shrink-0 gap-0.5 ${filled ? "text-rating" : "text-[#D9DCE6]"}`}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <svg
          key={i}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
        >
          <path d={STAR_PATH} />
        </svg>
      ))}
    </span>
  )
  return (
    <span
      className="relative inline-flex"
      role="img"
      aria-label={`Rating ${value} dari 5`}
    >
      {row(false)}
      <span
        className="absolute inset-y-0 left-0 overflow-hidden"
        style={{ width: `${pct}%` }}
      >
        {row(true)}
      </span>
    </span>
  )
}

export function StarRatingInput({
  value,
  onChange,
}: {
  value: number
  onChange: (v: number) => void
}) {
  const [hover, setHover] = useState(0)
  const shown = hover || Math.round(value)

  return (
    <div className="flex items-center gap-2.5">
      <div
        className="flex gap-1"
        onMouseLeave={() => setHover(0)}
        role="radiogroup"
        aria-label="Rating 0 sampai 5"
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} bintang`}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n === value ? 0 : n)}
            className="rounded p-0.5 transition hover:scale-110"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill={n <= shown ? "#FFB547" : "#D9DCE6"}
              aria-hidden
            >
              <path d={STAR_PATH} />
            </svg>
          </button>
        ))}
      </div>
      <span className="text-sm text-on-surface-variant">
        {value > 0 ? `${value} / 5` : "Belum dinilai"}
      </span>
      {value > 0 && (
        <button
          type="button"
          onClick={() => onChange(0)}
          className="text-xs font-medium text-on-surface-variant underline-offset-2 hover:text-primary-dark hover:underline"
        >
          Hapus rating
        </button>
      )}
    </div>
  )
}
