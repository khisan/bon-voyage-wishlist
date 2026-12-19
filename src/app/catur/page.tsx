import ChessGame from "@/components/ChessGame"

export default function CaturPage() {
  return (
    <div className="pt-4">
      <div className="mx-auto mb-5 max-w-6xl">
        <h1 className="font-display text-4xl font-bold tracking-tight">
          Catur Berdua
        </h1>
        <p className="mt-2 max-w-xl text-on-surface-variant">
          Khisan (Putih) melawan Alya (Hitam) di satu device yang sama —
          pemenang ronde ini yang memilih destinasi berikutnya dari wishlist.
        </p>
      </div>
      <ChessGame />
    </div>
  )
}
