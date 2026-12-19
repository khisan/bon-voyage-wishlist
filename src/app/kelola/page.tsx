import { listPlaces } from "@/lib/store";
import ManageList from "@/components/ManageList";

export const dynamic = "force-dynamic";

export default async function KelolaPage() {
  const places = await listPlaces();
  return (
    <div className="mx-auto max-w-5xl pt-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight">Kelola Tempat</h1>
          <p className="mt-2 max-w-xl text-on-surface-variant">
            Khusus untuk mengelola daftar: checklist satu atau banyak tempat lalu hapus
            sekaligus, atau kosongkan semua data.
          </p>
        </div>
      </div>
      <ManageList places={places} />
    </div>
  );
}
