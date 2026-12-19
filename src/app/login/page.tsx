export const dynamic = "force-dynamic"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const sp = await searchParams
  const nextRaw = typeof sp.next === "string" ? sp.next : "/"
  const next =
    nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/"

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center pt-14 text-center">
      <svg width="56" height="56" viewBox="0 0 34 34" fill="none" aria-hidden>
        {[0, 72, 144, 160, 288].map((deg) => (
          <ellipse
            key={deg}
            cx="17"
            cy="8.5"
            rx="5"
            ry="7.5"
            fill="#FA9164"
            transform={`rotate(${deg} 17 17)`}
          />
        ))}
        <circle cx="17" cy="17" r="3.2" fill="#FFF3EC" />
      </svg>
      <h1 className="mt-4 font-display text-3xl font-bold tracking-tight">
        Masuk ke Bon Voyage
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-on-surface-variant">
        Lihat wishlist dan tanya AI sebagai tamu, atau login Google khusus
        Khisan &amp; Alya untuk mengelola daftarnya.
      </p>

      <div className="mt-8 w-full space-y-3 rounded-[24px] bg-surface p-6 text-left shadow-card">
        <a
          href={`/auth/login?next=${encodeURIComponent(next)}`}
          className="flex w-full items-center justify-center gap-2.5 rounded-full bg-primary px-5 py-3.5 font-display text-[15px] font-bold text-white shadow-sm transition hover:bg-primary-dark"
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-sm font-bold text-[#4285F4]">
            G
          </span>
          Login dengan Google
        </a>
        <a
          href="/?guest=1"
          className="flex w-full items-center justify-center rounded-full border border-border bg-surface px-5 py-3.5 font-display text-[15px] font-bold text-on-surface transition hover:border-primary hover:text-primary-dark"
        >
          Masuk sebagai Tamu
        </a>
        <p className="pt-1 text-center text-xs leading-relaxed text-on-surface-variant">
          Tamu dan akun Google lain hanya bisa melihat wishlist dan bertanya ke
          AI. Mengubah data hanya untuk email Khisan &amp; Alya.
        </p>
      </div>
    </div>
  )
}
