export type PlaceStatus = "wishlist" | "planned" | "visited"

export interface Place {
  id: string
  urutan: number
  nama: string
  kota: string
  negara: string
  lat: number | null
  lng: number | null
  mapsUrl: string
  pengusul: string
  status: PlaceStatus
  rating: number | null
  catatan: string
  createdAt: string
}

/** Label persis seperti di spreadsheet. */
export const STATUS_LABEL: Record<PlaceStatus, string> = {
  wishlist: "Belum visit",
  planned: "Rencana visit",
  visited: "Sudah visit",
}

export const STATUS_FROM_SHEET: Record<string, PlaceStatus> = {
  "belum visit": "wishlist",
  belum: "wishlist",
  wishlist: "wishlist",
  "rencana visit": "planned",
  rencana: "planned",
  planned: "planned",
  "sudah visit": "visited",
  sudah: "visited",
  visited: "visited",
}

export const PENGUSUL_OPTIONS = ["Khisan", "Alya"] as const
