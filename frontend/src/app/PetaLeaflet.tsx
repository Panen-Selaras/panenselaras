"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { BuyerLocation } from "@/lib/types";
import type { DesaPemasok } from "./LokasiPanen";

const PIN = '<path d="M22 51C10 37 3 30 3 20a19 19 0 0 1 38 0c0 10-7 17-19 31z" stroke="#ffffff" stroke-width="3"/>';
const DAUN = '<path d="M22 29v-9M22 21c0-5-4-7-8-7 0 5 3 8 8 7zM22 19c0-5 4-7 8-7 0 5-3 8-8 7z"/>';
const PANCI = '<path d="M15 18h14v7a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3zM12 20h3M29 20h3M19 14v-2M22 14v-3M25 14v-2"/>';

/** Label desa di utara catering diletakkan di atas pin agar tidak tertutup pin catering.
 * Pin + label dibangun sebagai elemen DOM supaya nama dari data tidak pernah dibaca sebagai HTML. */
function buatIkon(nama: string, info: string, warna: string, garis: string, gambar: string, jenis = "") {
  const wrap = document.createElement("div");
  wrap.className = `pin-lokasi ${jenis}`;
  wrap.innerHTML = `<svg viewBox="0 0 44 54" width="44" height="54" aria-hidden="true"><g fill="${warna}">${PIN}</g><g fill="none" stroke="${garis}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${gambar}</g></svg>`;
  const label = document.createElement("span");
  label.className = "pin-lokasi-label";
  label.textContent = nama;
  if (info) {
    const kecil = document.createElement("small");
    kecil.textContent = info;
    label.append(" ", kecil);
  }
  wrap.append(label);
  return L.divIcon({ className: "leaflet-custom-icon", html: wrap, iconSize: [44, 54], iconAnchor: [22, 52] });
}

function buatPopup(judul: string, baris: string[]) {
  const wrap = document.createElement("div");
  wrap.className = "leaflet-popup-kartu";
  const strong = document.createElement("strong");
  strong.textContent = judul;
  wrap.append(strong);
  for (const teks of baris) {
    const div = document.createElement("div");
    div.textContent = teks;
    wrap.append(div);
  }
  return wrap;
}

/** Peta lokasi: hanya titik usaha catering dan titik tiap desa pemasok. */
export default function PetaLeaflet({ buyer, desa }: { buyer: BuyerLocation; desa: DesaPemasok[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.LayerGroup | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const [basemap, setBasemap] = useState<"osm" | "satelit">("osm");

  // Data portal disegarkan tiap 5 detik; peta hanya digambar ulang bila isinya berubah.
  const kunci = JSON.stringify([buyer.name, buyer.address, buyer.lat, buyer.lng, desa]);
  const kunciPosisi = JSON.stringify([buyer.lat, buyer.lng, desa.map((d) => [d.lat, d.lng])]);
  const titikRef = useRef<[number, number][]>([]);
  titikRef.current = [[buyer.lat, buyer.lng], ...desa.map((d): [number, number] => [d.lat, d.lng])];

  const lihatSemua = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    // Ruang untuk pin (54px), labelnya, dan tombol peta yang di desktop berada di dalam peta.
    const tombolDiDalam = map.getSize().x > 480;
    map.fitBounds(L.latLngBounds(titikRef.current), {
      paddingTopLeft: [78, tombolDiDalam ? 142 : 90],
      paddingBottomRight: [78, 50],
      maxZoom: 14,
      animate: false,
    });
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const map = L.map(el, {
      center: titikRef.current[0],
      zoom: 12,
      zoomSnap: 0.25,
      scrollWheelZoom: false,
      // Di layar sentuh, satu jari tetap menggulir halaman; dua jari menggeser dan memperbesar peta.
      dragging: !window.matchMedia("(pointer: coarse)").matches,
      touchZoom: true,
    });
    mapRef.current = map;
    markerRef.current = L.layerGroup().addTo(map);
    const pantau = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      lihatSemua();
    });
    pantau.observe(el);
    return () => {
      pantau.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      tileRef.current = null;
    };
  }, [lihatSemua]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    tileRef.current?.remove();
    tileRef.current = (
      basemap === "osm"
        ? L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap",
          })
        : L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
            maxZoom: 18,
            attribution: "&copy; Esri World Imagery",
          })
    ).addTo(map);
  }, [basemap]);

  useEffect(() => {
    const group = markerRef.current;
    if (!group) return;
    group.clearLayers();
    for (const d of desa) {
      L.marker([d.lat, d.lng], {
        icon: buatIkon(d.nama, d.kg ? `${d.kg.toLocaleString("id-ID")} kg` : "", d.warna, d.warnaIkon, DAUN, d.lat > buyer.lat ? "label-atas" : ""),
        alt: d.kg ? `${d.nama}, ${d.kg} kg` : d.nama,
      })
        .bindPopup(buatPopup(d.nama, d.rincian), { offset: [0, -44] })
        .addTo(group);
    }
    L.marker([buyer.lat, buyer.lng], {
      icon: buatIkon(buyer.name, "", "#132a1b", "#b7e35a", PANCI, "pin-catering"),
      alt: buyer.name,
      zIndexOffset: 500,
    })
      .bindPopup(buatPopup(buyer.name, [buyer.address]), { offset: [0, -44] })
      .addTo(group);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunci]);

  useEffect(() => {
    lihatSemua();
  }, [kunciPosisi, lihatSemua]);

  return (
    <div className="peta-leaflet-wrap">
      <div ref={containerRef} className="peta-leaflet-canvas" role="region" aria-label="Peta lokasi catering dan desa pemasok" />
      <div className="peta-hud-kanan" role="group" aria-label="Pilih tampilan peta">
        {(["osm", "satelit"] as const).map((b) => (
          <button
            key={b}
            type="button"
            className={`hud-btn${basemap === b ? " aktif" : ""}`}
            aria-pressed={basemap === b}
            onClick={() => setBasemap(b)}
          >
            {b === "osm" ? "Peta" : "Satelit"}
          </button>
        ))}
        <button type="button" className="hud-btn" onClick={lihatSemua}>
          Lihat semua
        </button>
      </div>
    </div>
  );
}
