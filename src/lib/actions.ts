"use server";

import { revalidatePath } from "next/cache";
import { createPlace, deletePlace, updatePlace, type PlaceInput } from "./store";
import { PENGUSUL_OPTIONS, type PlaceStatus } from "./types"

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

function num(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function inputFromForm(fd: FormData): PlaceInput {
  const statusRaw = str(fd, "status");
  return {
    nama: str(fd, "nama"),
    kota: str(fd, "kota"),
    negara: str(fd, "negara"),
    lat: num(fd, "lat"),
    lng: num(fd, "lng"),
    mapsUrl: str(fd, "mapsUrl"),
    pengusul: (PENGUSUL_OPTIONS as readonly string[]).includes(str(fd, "pengusul")) ? str(fd, "pengusul") : "Khisan",
    status: (["wishlist", "planned", "visited"].includes(statusRaw)
      ? statusRaw
      : "wishlist") as PlaceStatus,
    rating: num(fd, "rating"),
    catatan: str(fd, "catatan"),
  };
}

export async function createPlaceAction(formData: FormData) {
  const input = inputFromForm(formData);
  if (!input.nama) return;
  await createPlace(input);
  revalidatePath("/");
}

export async function updatePlaceAction(id: string, formData: FormData) {
  const input = inputFromForm(formData);
  if (!input.nama) return;
  await updatePlace(id, input);
  revalidatePath("/");
}

export async function deletePlaceAction(id: string) {
  await deletePlace(id);
  revalidatePath("/");
}

