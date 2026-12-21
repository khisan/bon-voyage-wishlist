import { syncSheetNowAction, updateCoupleNameAction } from "@/lib/actions"
import ImportSpreadsheetForm from "@/components/ImportSpreadsheetForm"
import { getSettings } from "@/lib/settings"
import { listPlaces } from "@/lib/store"
import { PENGUSUL_OPTIONS, STATUS_LABEL } from "@/lib/types"

export const dynamic = "force-dynamic"

const inputCls =
  "min-w-[220px] flex-1 rounded-full border border-border bg-surface px-4 py-3 text-sm outline-none transition placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/25"

export default async function SettingsPage() {
  const [settings, places] = await Promise.all([getSettings(), listPlaces()])
  const counts = {
    total: places.length,
    wishlist: places.filter((p) => p.status === "wishlist").length,
    planned: places.filter((p) => p.status === "planned").length,
    visited: places.filter((p) => p.status === "visited").length,
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 pt-4">
      <div>
        <h1 className="font-display text-4xl font-bold tracking-tight">
          Settings
        </h1>
        <p className="mt-2 text-on-surface-variant">
          Atur profil berdua dan cadangan data Bon Voyage.
        </p>
      </div>

      {/* Profil Berdua */}
      <section className="rounded-[24px] bg-surface p-6 shadow-card sm:p-7">
        <h2 className="font-display text-[22px] font-bold">Profil Berdua</h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          Nama ini tampil di header aplikasi.
        </p>
        <form
          action={updateCoupleNameAction}
          className="mt-4 flex flex-wrap gap-3"
        >
          <input
            name="coupleName"
            defaultValue={settings.coupleName}
            required
            maxLength={40}
            placeholder="cth. Khisan & Alya"
            className={inputCls}
          />
          <button
            type="submit"
            className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
          >
            Simpan Nama
          </button>
        </form>
        <div className="mt-6">
          <p className="text-sm font-medium text-on-surface-variant">
            Pemilih tempat (dropdown di form)
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PENGUSUL_OPTIONS.map((name) => (
              <span
                key={name}
                className="rounded-full bg-primary-light px-3.5 py-1.5 text-sm font-semibold text-primary-dark"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Data & Cadangan */}
      <section className="rounded-[24px] bg-surface p-6 shadow-card sm:p-7">
        <h2 className="font-display text-[22px] font-bold">
          Data &amp; Cadangan
        </h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          Isi data saat ini:
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Total Tempat", value: counts.total },
            { label: STATUS_LABEL.wishlist, value: counts.wishlist },
            { label: STATUS_LABEL.planned, value: counts.planned },
            { label: STATUS_LABEL.visited, value: counts.visited },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-2xl bg-background px-4 py-3 text-center"
            >
              <p className="font-display text-2xl font-bold">{s.value}</p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                {s.label}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <a
            href="/api/export?format=json"
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
          >
            Export JSON
          </a>
          <a
            href="/api/export?format=csv"
            className="rounded-full border border-primary px-5 py-2.5 text-sm font-medium text-primary-dark transition hover:bg-primary hover:text-white"
          >
            Export CSV (seperti spreadsheet)
          </a>
        </div>

        <h3 className="mt-7 font-display text-lg font-bold">
          Import spreadsheet
        </h3>
        <ImportSpreadsheetForm />
        <p className="mt-3 text-xs leading-relaxed text-on-surface-variant">
          Pilih file .xlsx/.csv hasil **File → Download** dari Google Sheets.
          Import akan **menimpa** seluruh data saat ini — export JSON dulu
          sebagai cadangan. Header yang dipakai: No, Nama Tempat, Maps Tempat,
          Pemilih Tempat, Progress, Catatan — link Google Maps di-resolve
          otomatis menjadi koordinat, kota, dan negara. Cara terminal lama tetap
          bisa:{" "}
          <span className="font-mono">npm run import:sheet -- file.xlsx</span>
        </p>

        <h3 className="mt-7 font-display text-lg font-bold">
          Sync dari spreadsheet (Fase 1)
        </h3>
        <form action={syncSheetNowAction} className="mt-3">
          <button
            type="submit"
            className="rounded-full border border-primary px-5 py-2.5 text-sm font-medium text-primary-dark transition hover:bg-primary hover:text-white"
          >
            Sync dari Spreadsheet sekarang
          </button>
        </form>
        <p className="mt-3 text-xs leading-relaxed text-on-surface-variant">
          Menarik perubahan terbaru dari Google Sheets ke web (satu arah):
          hanya kolom spreadsheet yang diperbarui, foto dan koordinat dari web
          tidak ditimpa. Aktif setelah kredensial service account diisi di env
          server; kolom terakhir sheet (opsional) <span className="font-mono">BV_ID</span>{" "}
          dipakai sebagai kunci pencocokan baris.
        </p>
      </section>
    </div>
  )
}
