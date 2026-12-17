/**
 * Ambil koordinat dari URL Google Maps apa pun bentuknya:
 * - https://www.google.com/maps/@-6.2,106.8,15z
 * - https://www.google.com/maps/place/Nama/@-6.2,106.8,...!3d-6.2!4d106.8
 * - https://www.google.com/maps/search/?api=1&query=-6.2,106.8
 * - teks polos "-6.2,106.8"
 * Link pendek (goo.gl) harus di-resolve dulu di server (import script / server action).
 */
export function parseCoordsFromMapsUrl(input: string): { lat: number; lng: number } | null {
  if (!input) return null;
  const patterns = [
    /@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/,
    /!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /[?&](?:q|query|ll|destination|center)=(-?\d{1,3}\.\d+)%2C(-?\d{1,3}\.\d+)/i,
    /[?&](?:q|query|ll|destination|center)=(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/i,
    /^\s*(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/,
  ];
  for (const re of patterns) {
    const m = input.match(re);
    if (m) {
      const lat = parseFloat(m[1]);
      const lng = parseFloat(m[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
    }
  }
  return null;
}
