function FlowerLogo() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" fill="none" aria-hidden>
      {[0, 72, 144, 216, 288].map((deg) => (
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
  )
}

const NAV = [
  {
    label: "Home",
    active: false,
    icon: (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5" />
        <path d="M9.5 21v-6h5v6" />
      </svg>
    ),
  },
  {
    label: "Wishlist",
    active: true,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
        <path
          d="M12 21s-7.5-4.9-10-9.3C.4 8.6 2.3 5 5.7 5c2 0 3.4 1.1 4.3 2.4h4C15 6.1 16.4 5 18.3 5c3.4 0 5.3 3.6 3.7 6.7C19.5 16.1 12 21 12 21Z"
          transform="scale(0.92) translate(1 0)"
        />
      </svg>
    ),
  },
  {
    label: "Settings",
    active: false,
    icon: (
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="3.2" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.05A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.05A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.05a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.24.6.86 1 1.51 1H21a2 2 0 1 1 0 4h-.05a1.7 1.7 0 0 0-1.55 1Z" />
      </svg>
    ),
  },
]

export default function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 p-3 lg:block">
      <div className="relative flex h-full flex-col overflow-hidden rounded-[28px] bg-surface shadow-card">
        <div className="flex items-center gap-2.5 px-6 pb-2 pt-6">
          <FlowerLogo />
          <span className="font-display text-[22px] font-bold tracking-tight">
            Bon Voyage
          </span>
        </div>

        <nav className="mt-6 space-y-1.5 px-4">
          {NAV.map((item) => (
            <span
              key={item.label}
              aria-current={item.active ? "page" : undefined}
              className={
                (item.active
                  ? "bg-primary-light font-medium text-primary-dark"
                  : "text-on-surface-variant hover:bg-background hover:text-on-surface") +
                " flex cursor-pointer select-none items-center gap-3 rounded-full px-4 py-3 transition"
              }
            >
              {item.icon}
              {item.label}
            </span>
          ))}
        </nav>

        {/* Dekorasi perbukitan seperti di desain */}
        <svg
          className="pointer-events-none absolute bottom-16 left-0 w-full"
          viewBox="0 0 248 150"
          fill="none"
          aria-hidden
        >
          <path
            d="M0 110 C50 60 90 130 140 95 C185 65 220 105 248 85 L248 150 L0 150 Z"
            fill="#FFE9E1"
          />
          <path
            d="M0 130 C45 95 95 150 150 120 C195 96 225 125 248 112 L248 150 L0 150 Z"
            fill="#FBD9C8"
          />
          <path
            d="M18 140c6-18 18-26 30-22-4 12-14 22-26 24Z"
            fill="#478261"
            opacity="0.55"
          />
          <path
            d="M30 148c2-14 10-22 20-22-2 11-9 19-18 22Z"
            fill="#478261"
            opacity="0.75"
          />
        </svg>

        <div className="mt-auto px-4 pb-5">
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-full px-4 py-3 text-on-surface-variant transition hover:bg-background hover:text-on-surface"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="m16 17 5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            Log out
          </button>
        </div>
      </div>
    </aside>
  )
}
