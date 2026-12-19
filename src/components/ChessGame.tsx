"use client";

import { useEffect, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { PENGUSUL_OPTIONS } from "@/lib/types";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const RANKS = [8, 7, 6, 5, 4, 3, 2, 1];
const GLYPH_WHITE: Record<string, string> = { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" };
const GLYPH_BLACK: Record<string, string> = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
const SCORE_KEY = "bon-voyage-chess-score-v1";
const MAX_UNDOS = 3;

type Score = Record<string, number>;

function emptyScore(): Score {
  return { [PENGUSUL_OPTIONS[0]]: 0, [PENGUSUL_OPTIONS[1]]: 0, draws: 0 };
}

export default function ChessGame() {
  const gameRef = useRef(new Chess());
  const recordedRef = useRef(false);
  const [, setVersion] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [promotionPending, setPromotionPending] = useState<{ from: string; to: string } | null>(null);
  const [score, setScore] = useState<Score>(emptyScore);
  const [undosUsed, setUndosUsed] = useState(0);
  const [autoFlip, setAutoFlip] = useState(true);
  const [manualOrientation, setManualOrientation] = useState<"w" | "b">("w");
  const [displayOrientation, setDisplayOrientation] = useState<"w" | "b">("w");
  const effectiveOrientation = autoFlip ? displayOrientation : manualOrientation;

  const nameWhite = PENGUSUL_OPTIONS[0];
  const nameBlack = PENGUSUL_OPTIONS[1];
  const chess = gameRef.current;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SCORE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<Score>;
      setScore({
        [nameWhite]: Number(parsed[nameWhite]) || 0,
        [nameBlack]: Number(parsed[nameBlack]) || 0,
        draws: Number(parsed.draws) || 0,
      });
    } catch {
      // skor lokal tidak terbaca, mulai dari nol
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function recordResultIfOver() {
    if (recordedRef.current || !chess.isGameOver()) return;
    recordedRef.current = true;
    const next: Score = { ...score };
    if (chess.isCheckmate()) {
      const winner = chess.turn() === "w" ? nameBlack : nameWhite;
      next[winner] = (next[winner] ?? 0) + 1;
    } else {
      next.draws = (next.draws ?? 0) + 1;
    }
    setScore(next);
    try {
      window.localStorage.setItem(SCORE_KEY, JSON.stringify(next));
    } catch {
      // penyimpanan lokal tidak tersedia
    }
  }

  function doMove(from: string, to: string, promotion?: string) {
    try {
      chess.move({ from: from as Square, to: to as Square, promotion });
    } catch {
      return;
    }
    setSelected(null);
    setPromotionPending(null);
    recordResultIfOver();
    setVersion((v) => v + 1);
  }

  function newGame() {
    gameRef.current = new Chess();
    recordedRef.current = false;
    setUndosUsed(0);
    setSelected(null);
    setPromotionPending(null);
    setVersion((v) => v + 1);
  }

  function undoMove() {
    if (chess.isGameOver() || chess.history().length === 0) return;
    if (undosUsed >= MAX_UNDOS) return;
    chess.undo();
    setUndosUsed((u) => u + 1);
    setSelected(null);
    setPromotionPending(null);
    setVersion((v) => v + 1);
  }

  const board = chess.board();
  const displayRanks = effectiveOrientation === "w" ? RANKS : [...RANKS].reverse();
  const displayFiles = effectiveOrientation === "w" ? FILES : [...FILES].reverse();
  const topIsWhite = effectiveOrientation === "b";
  const history = chess.history({ verbose: true });
  const turn = chess.turn();
  const over = chess.isGameOver();

  // Auto-flip: tampilan mengikuti giliran setelah jeda singkat; dibekukan saat partai selesai.
  useEffect(() => {
    if (autoFlip) {
      if (over) return;
      const t = setTimeout(() => setDisplayOrientation(turn), 600);
      return () => clearTimeout(t);
    }
    setDisplayOrientation(manualOrientation);
  }, [autoFlip, manualOrientation, over, turn]);
  const isCheck =
    typeof (chess as unknown as { inCheck?: () => boolean }).inCheck === "function"
      ? (chess as unknown as { inCheck: () => boolean }).inCheck()
      : false;

  let statusText: string;
  if (chess.isCheckmate()) {
    const winner = turn === "w" ? nameBlack : nameWhite;
    statusText = `Skakmat! ${winner} menang.`;
  } else if (chess.isStalemate()) {
    statusText = "Remis — tidak ada langkah legal (stalemate).";
  } else if (chess.isDraw()) {
    statusText = "Partai berakhir remis.";
  } else if (isCheck) {
    statusText = `Giliran ${turn === "w" ? nameWhite : nameBlack} — raja sedang diserang (check)!`;
  } else {
    statusText = `Giliran ${turn === "w" ? nameWhite : nameBlack} (${turn === "w" ? "Putih" : "Hitam"})`;
  }

  const legalTargets = new Map<string, { flags: string }>();
  if (selected) {
    for (const m of chess.moves({ square: selected as Square, verbose: true })) {
      if (!legalTargets.has(m.to)) legalTargets.set(m.to, { flags: m.flags });
    }
  }
  const lastMove = history[history.length - 1];
  const kingSquare = (() => {
    if (!isCheck) return null;
    for (const row of board)
      for (const cell of row)
        if (cell && cell.type === "k" && cell.color === turn) return cell.square;
    return null;
  })();

  function onSquareClick(square: string) {
    if (over || promotionPending) return;
    if (selected && legalTargets.has(square)) {
      const target = legalTargets.get(square)!;
      if (target.flags.includes("p")) {
        setPromotionPending({ from: selected, to: square });
      } else {
        doMove(selected, square);
      }
      return;
    }
    const piece = chess.get(square as Square);
    if (piece && piece.color === turn) setSelected(square);
    else setSelected(null);
  }

  const capturedByWhite = history.filter((m) => m.color === "w" && m.captured).map((m) => m.captured!);
  const capturedByBlack = history.filter((m) => m.color === "b" && m.captured).map((m) => m.captured!);
  const movePairs: Array<{ n: number; white?: string; black?: string }> = [];
  history.forEach((m, i) => {
    if (i % 2 === 0) movePairs.push({ n: i / 2 + 1, white: m.san });
    else movePairs[movePairs.length - 1].black = m.san;
  });

  function PlayerRow({
    name,
    colorLabel,
    captured,
    capturedGlyphs,
    alignRight = false,
  }: {
    name: string;
    colorLabel: string;
    captured: string[];
    capturedGlyphs: Record<string, string>;
    alignRight?: boolean;
  }) {
    return (
      <div className={`flex items-center gap-3 ${alignRight ? "flex-row-reverse text-right" : ""}`}>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-primary-dark font-display text-base font-bold text-white shadow-sm">
          {name.slice(0, 1)}
        </span>
        <div className="min-w-0">
          <p className="font-display text-[17px] font-bold leading-tight">
            {name}
            <span className="ml-2 text-xs font-medium text-on-surface-variant">{colorLabel}</span>
          </p>
          <p className="min-h-[18px] max-w-[180px] truncate text-[15px] leading-tight text-on-surface-variant sm:max-w-none" aria-label={`Menangkap: ${captured.join(", ") || "tidak ada"}`}>
            {captured.map((t, i) => (
              <span key={i}>{capturedGlyphs[t]}</span>
            ))}
          </p>
        </div>
        <span className="ml-auto rounded-full bg-primary-light px-3 py-1 font-display text-sm font-bold text-primary-dark">
          {score[name] ?? 0}
        </span>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,560px)_320px] lg:justify-center">
      <div>
        {/* Pemain atas (warna lawan dari POV bawah) */}
        <div className="mb-3 px-1">
          <PlayerRow
            name={topIsWhite ? nameWhite : nameBlack}
            colorLabel={topIsWhite ? "Putih" : "Hitam"}
            captured={topIsWhite ? capturedByWhite : capturedByBlack}
            capturedGlyphs={topIsWhite ? GLYPH_BLACK : GLYPH_WHITE}
            alignRight
          />
        </div>

        <div
          key={effectiveOrientation}
          className="board-flip relative mx-auto grid aspect-square w-full max-w-[560px] grid-cols-8 overflow-hidden rounded-[24px] border border-border shadow-card"
        >
          {displayRanks.map((rank, rIdx) =>
            displayFiles.map((file, cIdx) => {
              const square = `${file}${rank}`;
              const cell = chess.get(square as Square);
              const isDark = (FILES.indexOf(file) + RANKS.indexOf(rank)) % 2 === 1;
              const isSelected = selected === square;
              const target = legalTargets.get(square);
              const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
              const isCheckedKing = kingSquare === square;
              const piece = cell;
              return (
                <button
                  key={square}
                  type="button"
                  onClick={() => onSquareClick(square)}
                  aria-label={`Petak ${square}${piece ? ` berisi ${piece.type}` : ""}`}
                  className={`relative flex aspect-square items-center justify-center touch-manipulation select-none ${
                    isDark ? "bg-[#F5A97F]" : "bg-[#FFF6F1]"
                  }`}
                >
                  {isLast && <span className="absolute inset-0 bg-[#FFB547]/40" />}
                  {isCheckedKing && <span className="absolute inset-0 bg-red-400/60" />}
                  {isSelected && <span className="absolute inset-0 ring-4 ring-inset ring-primary-dark/70" />}
                  {target && !piece && (
                    <span className="absolute z-10 h-1/4 w-1/4 rounded-full bg-on-surface/25" />
                  )}
                  {target && piece && (
                    <span className="absolute inset-1 z-10 rounded-full border-4 border-on-surface/30" />
                  )}
                  {piece && (
                    <span
                      className="relative z-10 leading-none"
                      style={{
                        fontSize: "clamp(26px, 6vw, 44px)",
                        color: piece.color === "w" ? "#FFFDF8" : "#25283A",
                        WebkitTextStroke: piece.color === "w" ? "1.6px #25283A" : undefined,
                        textShadow: "0 2px 3px rgba(37,40,58,0.35)",
                      }}
                    >
                      {piece.color === "w" ? GLYPH_WHITE[piece.type] : GLYPH_BLACK[piece.type]}
                    </span>
                  )}
                  {cIdx === 0 && (
                    <span
                      className={`absolute left-1 top-0.5 text-[10px] font-semibold ${
                        isDark ? "text-[#FFF6F1]" : "text-[#F4774D]"
                      }`}
                    >
                      {rank}
                    </span>
                  )}
                  {rIdx === 7 && (
                    <span
                      className={`absolute bottom-0.5 right-1 text-[10px] font-semibold ${
                        isDark ? "text-[#FFF6F1]" : "text-[#F4774D]"
                      }`}
                    >
                      {file}
                    </span>
                  )}
                </button>
              );
            })
          )}

          {promotionPending && (
            <div className="absolute inset-0 z-30 grid place-items-center bg-black/45 backdrop-blur-[2px]">
              <div className="rounded-[20px] bg-surface p-5 text-center shadow-soft">
                <p className="font-display text-lg font-bold">Promosi menjadi:</p>
                <div className="mt-3 flex gap-2">
                  {(["q", "r", "b", "n"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => doMove(promotionPending.from, promotionPending.to, t)}
                      className="grid h-16 w-16 place-items-center rounded-2xl bg-primary-light text-4xl text-on-surface transition hover:bg-primary-light/70"
                      aria-label={`Promosi ke ${t}`}
                    >
                      {turn === "w" ? GLYPH_WHITE[t] : GLYPH_BLACK[t]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPromotionPending(null)}
                  className="mt-3 text-xs font-medium text-on-surface-variant hover:text-on-surface"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pemain bawah (warna POV saat ini) */}
        <div className="mt-3 px-1">
          <PlayerRow
            name={topIsWhite ? nameBlack : nameWhite}
            colorLabel={topIsWhite ? "Hitam" : "Putih"}
            captured={topIsWhite ? capturedByBlack : capturedByWhite}
            capturedGlyphs={topIsWhite ? GLYPH_WHITE : GLYPH_BLACK}
          />
        </div>
      </div>

      <aside className="space-y-5">
        <section
          className={`rounded-[24px] p-5 shadow-card ${
            over ? "bg-primary-light" : "bg-surface"
          }`}
          aria-live="polite"
        >
          <p className="font-display text-xl font-bold leading-snug">{statusText}</p>
          <p className="mt-1 text-sm text-on-surface-variant">
            {over
              ? "Partai selesai — klik Rematch untuk bermain lagi."
              : "Klik bidakmu, titik menunjukkan langkah legal. Main bergantian di device yang sama."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={newGame}
              className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
            >
              Rematch / Partai Baru
            </button>
            <button
              type="button"
              disabled={over || history.length === 0 || undosUsed >= MAX_UNDOS}
              onClick={undoMove}
              className="rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-medium transition hover:border-primary hover:text-primary-dark disabled:cursor-not-allowed disabled:opacity-40"
            >
              Urungkan 1 Langkah (sisa {Math.max(0, MAX_UNDOS - undosUsed)})
            </button>
            <button
              type="button"
              onClick={() => {
                setManualOrientation(effectiveOrientation === "w" ? "b" : "w");
                setAutoFlip(false);
              }}
              className="rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-medium transition hover:border-primary hover:text-primary-dark"
            >
              Balik Papan (POV {effectiveOrientation === "w" ? nameWhite : nameBlack})
            </button>
            <button
              type="button"
              aria-pressed={autoFlip}
              onClick={() => {
                if (autoFlip) setManualOrientation(effectiveOrientation);
                setAutoFlip((v) => !v);
              }}
              className="rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-medium transition hover:border-primary hover:text-primary-dark"
            >
              Auto-flip: {autoFlip ? "ON" : "OFF"}
            </button>
          </div>
        </section>

        <section className="rounded-[24px] bg-surface p-5 shadow-card">
          <h2 className="font-display text-lg font-bold">Skor {nameWhite} vs {nameBlack}</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-background px-2 py-3">
              <p className="font-display text-2xl font-bold">{score[nameWhite] ?? 0}</p>
              <p className="text-xs text-on-surface-variant">{nameWhite}</p>
            </div>
            <div className="rounded-2xl bg-background px-2 py-3">
              <p className="font-display text-2xl font-bold">{score.draws ?? 0}</p>
              <p className="text-xs text-on-surface-variant">Remis</p>
            </div>
            <div className="rounded-2xl bg-background px-2 py-3">
              <p className="font-display text-2xl font-bold">{score[nameBlack] ?? 0}</p>
              <p className="text-xs text-on-surface-variant">{nameBlack}</p>
            </div>
          </div>
          <p className="mt-2.5 text-[11px] text-on-surface-variant">Skor tersimpan otomatis di browser ini.</p>
        </section>

        <section className="rounded-[24px] bg-surface p-5 shadow-card">
          <h2 className="font-display text-lg font-bold">Langkah</h2>
          {movePairs.length === 0 ? (
            <p className="mt-2 text-sm text-on-surface-variant">Belum ada langkah. Khisan (Putih) mulai duluan.</p>
          ) : (
            <ol className="nice-scroll mt-3 max-h-64 space-y-1 overflow-y-auto pr-1 text-sm">
              {movePairs.map((row) => (
                <li key={row.n} className="grid grid-cols-[28px_1fr_1fr] gap-2 rounded-lg px-2 py-1 odd:bg-background/70">
                  <span className="text-on-surface-variant">{row.n}.</span>
                  <span className="font-medium">{row.white ?? ""}</span>
                  <span className="font-medium">{row.black ?? ""}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-3 border-t border-border/70 pt-3 text-xs leading-relaxed text-on-surface-variant">
            Ide berdua: pemenang ronde ini yang memilih destinasi berikutnya dari wishlist yang
            berstatus <span className="font-semibold text-on-surface">Rencana visit</span>.
          </p>
        </section>
      </aside>
    </div>
  );
}
