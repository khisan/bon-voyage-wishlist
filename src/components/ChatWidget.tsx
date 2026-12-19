"use client"

import { useEffect, useRef, useState } from "react"
import ReactMarkdown from "react-markdown"
import { createPlaceFromSuggestion } from "@/lib/actions"

type Suggestion = { nama: string; kota: string; negara: string; catatan: string }
type Msg = { role: "user" | "assistant"; content: string; suggestions?: Suggestion[] }

const SUGGESTIONS = [
  "Tempat apa saja yang sudah dikunjungi?",
  "Rekomendasi tempat di Bandung",
  "Tempat mana yang belum visit?",
]

function ChatIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
    </svg>
  )
}

function Spinner() {
  return (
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
  )
}

export default function ChatWidget({ canSave = true }: { canSave?: boolean }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState<Msg[]>([])
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, loading, open])

  async function sendMessage(textRaw?: string) {
    const text = (textRaw ?? input).trim()
    if (!text || loading) return
    const next: Msg[] = [...messages, { role: "user", content: text }]
    setMessages(next)
    setInput("")
    setLoading(true)
    try {
      const token =
        typeof window !== "undefined"
          ? (window.localStorage.getItem("bv-chat-token") ?? "")
          : ""
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-chat-token": token } : {}),
        },
        body: JSON.stringify({ messages: next }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        reply?: string
        error?: string
        suggestions?: Suggestion[]
      }
      const reply =
        typeof data.reply === "string" && data.reply.trim()
          ? data.reply
          : data.error
            ? `Maaf, ${data.error}`
            : "Maaf, terjadi kesalahan. Coba lagi sebentar lagi ya."
      setMessages([
        ...next,
        {
          role: "assistant",
          content: reply,
          suggestions: Array.isArray(data.suggestions) ? data.suggestions : undefined,
        },
      ])
    } catch {
      setMessages([
        ...next,
        {
          role: "assistant",
          content:
            "Maaf, koneksi ke server terputus. Coba lagi sebentar lagi ya.",
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const [savedKeys, setSavedKeys] = useState<string[]>([])
  const [savingKeys, setSavingKeys] = useState<string[]>([])

  async function saveSuggestion(sug: Suggestion, key: string) {
    if (savedKeys.includes(key) || savingKeys.includes(key)) return
    setSavingKeys((prev) => [...prev, key])
    try {
      const r = await createPlaceFromSuggestion(sug)
      if (r?.ok) setSavedKeys((prev) => [...prev, key])
    } catch {
      // tombol tetap bisa diklik lagi
    } finally {
      setSavingKeys((prev) => prev.filter((k) => k !== key))
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="fixed bottom-24 right-5 z-40 flex items-center gap-2 lg:bottom-5 rounded-full bg-on-surface px-5 py-3.5 font-display text-[15px] font-bold text-white shadow-soft transition hover:opacity-90 border-rose-100"
      >
        <ChatIcon />
        Tanya AI
      </button>

      {open && (
        <section
          aria-label="Chat asisten wishlist"
          className="fixed inset-x-4 bottom-40 z-40 flex h-[min(560px,calc(100dvh-13rem))] flex-col overflow-hidden rounded-[24px] border border-border bg-surface shadow-soft lg:inset-x-auto lg:bottom-24 lg:right-5 lg:h-[min(560px,calc(100dvh-8rem))] lg:w-[400px]"
        >
          <div className="flex items-center justify-between bg-gradient-to-r from-primary to-primary-dark px-5 py-4 text-white">
            <div>
              <h2 className="font-display text-lg font-bold leading-tight">
                Asisten Wishlist
              </h2>
              <p className="text-xs text-white/85">
                Hanya menjawab soal tempat di daftar ini
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup chat"
              className="grid h-9 w-9 place-items-center rounded-full text-xl leading-none transition hover:bg-white/20"
            >
              ×
            </button>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto bg-background/60 p-4"
          >
            {messages.length === 0 ? (
              <div>
                <p className="text-sm leading-relaxed text-on-surface-variant">
                  Halo! Tanya apa saja soal tempat-tempat di wishlist Bon Voyage
                  — yang sudah dikunjungi, rencana, atau yang belum.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void sendMessage(s)}
                      className="rounded-full border border-primary/50 bg-surface px-3.5 py-2 text-[13px] font-medium text-primary-dark shadow-sm transition hover:bg-primary-light"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, i) => (
                <div
                  key={i}
                  className={
                    m.role === "user"
                      ? "ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-sm leading-relaxed text-white shadow-sm"
                      : "mr-auto max-w-[88%] rounded-2xl rounded-bl-md border border-border bg-surface px-3.5 py-2.5 text-sm leading-relaxed shadow-sm"
                  }
                >
                  {m.role === "assistant" ? (
                    <div className="chat-md">
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    </div>
                  ) : (
                    <span className="whitespace-pre-wrap">{m.content}</span>
                  )}
                {canSave && m.role === "assistant" && m.suggestions && m.suggestions.length > 0 && (
                  <div className="mt-2.5 space-y-1.5 border-t border-border/70 pt-2.5">
                    {m.suggestions.map((sug, j) => {
                      const key = `${i}-${j}`
                      const saved = savedKeys.includes(key)
                      const saving = savingKeys.includes(key)
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 rounded-xl bg-background px-2.5 py-1.5"
                        >
                          <span className="min-w-0 truncate text-xs">
                            <strong>{sug.nama}</strong>
                            {sug.kota ? ` \u00b7 ${sug.kota}` : ""}
                          </span>
                          <button
                            type="button"
                            disabled={saved || saving}
                            aria-busy={saving}
                            onClick={() => void saveSuggestion(sug, key)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
                          >
                            {saving ? (
                              <>
                                <svg
                                  className="animate-spin"
                                  width="11"
                                  height="11"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  aria-hidden
                                >
                                  <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                                  <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                                </svg>
                                Menyimpan…
                              </>
                            ) : saved ? (
                              "\u2713 Ditambahkan"
                            ) : (
                              "+ Wishlist"
                            )}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
                </div>
              ))
            )}
            {loading && (
              <div
                className="mr-auto flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-border bg-surface px-3.5 py-3 shadow-sm"
                aria-label="AI sedang mengetik"
              >
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    className="h-2 w-2 animate-bounce rounded-full bg-primary"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              void sendMessage()
            }}
            className="flex items-center gap-2 border-t border-border p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tanya soal tempat…"
              disabled={loading}
              className="min-w-0 flex-1 rounded-full border border-border bg-background px-4 py-2.5 text-sm outline-none transition placeholder:text-on-surface-variant/70 focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Kirim pesan"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-white shadow-sm transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <Spinner />
              ) : (
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M12 19V5m-6 6 6-6 6 6" />
                </svg>
              )}
            </button>
          </form>
        </section>
      )}
    </>
  )
}
