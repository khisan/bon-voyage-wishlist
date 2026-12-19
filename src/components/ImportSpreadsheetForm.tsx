"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { importSpreadsheetAction } from "@/lib/actions"

export default function ImportSpreadsheetForm() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [fileName, setFileName] = useState("")

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setBusy(true)
    try {
      await importSpreadsheetAction(formData)
      router.refresh()
    } catch {
      // biarkan pengguna mencoba lagi; status sibuk direset di finally
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="file"
          name="sheetFile"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          required
          disabled={busy}
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
          className="cursor-pointer min-w-[240px] flex-1 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-primary-light file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-dark disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="flex items-center gap-2 rounded-full bg-on-surface px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy && (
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
          {busy ? "Mengimport…" : "Import Spreadsheet"}
        </button>
      </div>

      {fileName && !busy && (
        <p className="mt-2 text-xs text-on-surface-variant">
          File dipilih: {fileName}
        </p>
      )}

      {busy && (
        <>
          <div
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-primary-light/70"
            role="progressbar"
            aria-label="Sedang mengimport spreadsheet"
          >
            <div className="import-progress h-full w-1/3 rounded-full bg-primary" />
          </div>
          <p
            className="mt-2 text-xs text-on-surface-variant"
            aria-live="polite"
          >
            Mengambil koordinat, kota, negara, dan foto dari setiap link Google
            Maps… jangan tutup halaman ini.
          </p>
        </>
      )}
    </form>
  )
}
