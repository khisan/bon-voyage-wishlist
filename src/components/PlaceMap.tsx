"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Place } from "@/lib/types";

export default function PlaceMap({ places }: { places: Place[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const withCoords = places.filter((p) => p.lat != null && p.lng != null);
    const center: [number, number] =
      withCoords.length > 0
        ? [
            withCoords.reduce((s, p) => s + (p.lat as number), 0) / withCoords.length,
            withCoords.reduce((s, p) => s + (p.lng as number), 0) / withCoords.length,
          ]
        : [-2.5, 118];
    const map = L.map(ref.current, { scrollWheelZoom: false }).setView(center, withCoords.length > 2 ? 2 : 5);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(map);

    const icon = L.divIcon({
      className: "",
      html: `<div style="display:grid;place-items:center;width:30px;height:30px;border-radius:999px;background:#FA9164;border:2.5px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.25)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6.2a5 5 0 1 1 7.5 6.4Z"/></svg></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -14],
    });

    const bounds = L.latLngBounds([]);
    for (const p of withCoords) {
      const marker = L.marker([p.lat as number, p.lng as number], { icon }).addTo(map);
      bounds.extend([p.lat as number, p.lng as number]);
      marker.bindPopup(
        `<strong>${p.nama}</strong><br/>${[p.kota, p.negara].filter(Boolean).join(", ")}` +
          (p.mapsUrl ? `<br/><a href="${p.mapsUrl}" target="_blank" rel="noreferrer">Buka di Google Maps</a>` : "")
      );
    }
    if (withCoords.length > 1) map.fitBounds(bounds.pad(0.15));

    return () => {
      map.remove();
    };
  }, [places]);

  return <div ref={ref} className="h-[380px] w-full rounded-[24px]" />;
}
