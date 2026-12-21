"use client";

import { useFormStatus } from "react-dom";

/** Tombol sync spreadsheet dengan animasi loading selama server action berjalan. */
export default function SyncSheetButton() {
  const { pending } = useFormStatus();

  return (
    <>
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="flex items-center gap-2 rounded-full border border-primary px-5 py-2.5 text-sm font-medium text-primary-dark transition hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending && (
          <svg
            className="animate-spin"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeOpacity="0.3"
              strokeWidth="3"
            />
            <path
              d="M21 12a9 9 0 0 0-9-9"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        )}
        {pending ? "Menyinkronkan…" : "Sync dari Spreadsheet sekarang"}
      </button>

      {pending && (
        <>
          <div
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-primary-light/70"
            role="progressbar"
            aria-label="Sedang menyinkronkan spreadsheet"
          >
            <div className="import-progress h-full w-1/3 rounded-full bg-primary" />
          </div>
          <p
            className="mt-2 text-xs text-on-surface-variant"
            aria-live="polite"
          >
            Menghubungi Google Sheets dan memperbarui data… jangan tutup halaman ini.
          </p>
        </>
      )}
    </>
  );
}
