"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatRupiah, type BuyerLocation } from "@/lib/types";
import type { TitikJemput } from "./VisualRute";

type LatLngTuple = [number, number];

interface PetaLeafletProps {
  buyer: BuyerLocation;
  titik: TitikJemput[];
  pricePerKg: number;
  fase: { ruas: number; progres: number; memuat: boolean; selesai: boolean };
  muatanKg: number;
  statusTitik: (index: number) => string;
  selectedFarmerId: string | null;
  onSelectFarmer: (farmerId: string | null) => void;
  focusTrigger: number;
}

/** Bangun jalur lengkung cadangan jika OSRM sedang tidak terjangkau. */
function buatJalurCadangan(pts: { lat: number; lng: number }[]): LatLngTuple[][] {
  const legs: LatLngTuple[][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dLat = b.lat - a.lat;
    const dLng = b.lng - a.lng;
    const len = Math.hypot(dLat, dLng) || 1;
    const offset = Math.min(0.006, len * 0.14);
    const cLat = (a.lat + b.lat) / 2 + (-dLng / len) * offset;
    const cLng = (a.lng + b.lng) / 2 + (dLat / len) * offset;
    const seg: LatLngTuple[] = [];
    const steps = 16;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const q = 1 - t;
      seg.push([
        q * q * a.lat + 2 * q * t * cLat + t * t * b.lat,
        q * q * a.lng + 2 * q * t * cLng + t * t * b.lng,
      ]);
    }
    legs.push(seg);
  }
  return legs;
}

/** Hitung posisi dan arah hadap truk di sepanjang segmen koordinat. */
function interpolasiSegmen(
  seg: LatLngTuple[],
  progres: number,
  fallbackPos: LatLngTuple,
): { pos: LatLngTuple; menghadapKiri: boolean } {
  if (seg.length === 0) return { pos: fallbackPos, menghadapKiri: false };
  if (seg.length === 1) return { pos: seg[0], menghadapKiri: false };

  const dists: number[] = [0];
  let total = 0;
  for (let i = 1; i < seg.length; i++) {
    total += Math.hypot(seg[i][0] - seg[i - 1][0], seg[i][1] - seg[i - 1][1]);
    dists.push(total);
  }
  if (total === 0) return { pos: seg[0], menghadapKiri: false };

  const target = Math.min(1, Math.max(0, progres)) * total;
  let idx = 0;
  while (idx < dists.length - 2 && dists[idx + 1] < target) idx++;

  const span = dists[idx + 1] - dists[idx] || 1;
  const localT = (target - dists[idx]) / span;
  const a = seg[idx];
  const b = seg[idx + 1];
  return {
    pos: [a[0] + (b[0] - a[0]) * localT, a[1] + (b[1] - a[1]) * localT],
    menghadapKiri: b[1] < a[1],
  };
}

/** Buat elemen DOM popup yang aman (tanpa interpolasi HTML). */
function buatKontenPopup(t: TitikJemput, pricePerKg: number, statusLabel: string): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "leaflet-popup-kartu";

  const title = document.createElement("strong");
  title.textContent = `${t.urutan}. ${t.name}`;
  wrap.appendChild(title);

  const sub = document.createElement("div");
  sub.className = "popup-sub";
  sub.textContent = t.village;
  wrap.appendChild(sub);

  const detail = document.createElement("div");
  detail.className = "popup-detail";
  detail.textContent = `${t.kg} kg · ${formatRupiah(t.kg * pricePerKg)}`;
  wrap.appendChild(detail);

  const meta = document.createElement("div");
  meta.className = "popup-meta";
  meta.textContent = `Jemput ${t.jamLabel} · ruas ${t.jarakKm.toLocaleString("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km · ${statusLabel}`;
  wrap.appendChild(meta);

  return wrap;
}

function ikonTrukHtml(menghadapKiri: boolean): string {
  const flip = menghadapKiri ? "scaleX(-1)" : "scaleX(1)";
  return `<div class="leaflet-truk-wrap" style="transform:${flip}">
    <svg viewBox="0 0 64 40" width="46" height="29" aria-hidden="true">
      <rect x="3" y="8" width="34" height="22" rx="6" fill="#a3e635" stroke="#152818" stroke-width="3"/>
      <path d="M37 13h13l7 10v7H37z" fill="#152818" stroke="#152818" stroke-width="3" stroke-linejoin="round"/>
      <rect x="41" y="16" width="9" height="7" rx="2" fill="#e0f2fe"/>
      <circle cx="15" cy="32" r="5.5" fill="#152818" stroke="#ffffff" stroke-width="2.5"/>
      <circle cx="48" cy="32" r="5.5" fill="#152818" stroke="#ffffff" stroke-width="2.5"/>
    </svg>
  </div>`;
}

function ikonGudangHtml(buyerName: string): string {
  const safeName = buyerName.replace(/[<>&"]/g, "");
  return `<div class="leaflet-gudang-wrap">
    <div class="leaflet-gudang-ikon">
      <svg viewBox="0 0 40 36" width="26" height="24" aria-hidden="true">
        <path d="M4 16L20 4l16 12v16H4z" fill="#152818" stroke="#152818" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M2 16L20 3l18 13z" fill="#c2410c" stroke="#152818" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="15" y="19" width="10" height="13" rx="2" fill="#a3e635"/>
      </svg>
    </div>
    <span class="leaflet-gudang-label">${safeName}</span>
  </div>`;
}

function ikonPetaniHtml(t: TitikJemput, status: string, aktif: boolean): string {
  const selesai = status === "Selesai";
  const dijemput = status === "Dijemput";
  const safeName = t.name.replace(/[<>&"]/g, "");
  const cls = [
    "leaflet-pin-wrap",
    `posisi-${t.labelSide}`,
    selesai ? "is-selesai" : "",
    dijemput ? "is-dijemput" : "",
    aktif ? "is-aktif" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `<div class="${cls}">
    <div class="leaflet-pin-bulat">${selesai ? "✓" : t.urutan}</div>
    <div class="leaflet-pin-label">
      <span class="pin-label-nama">${safeName}</span>
      <span class="pin-label-info">${t.kg} kg · ${t.jamLabel}</span>
    </div>
  </div>`;
}

export default function PetaLeaflet({
  buyer,
  titik,
  pricePerKg,
  fase,
  muatanKg,
  statusTitik,
  selectedFarmerId,
  onSelectFarmer,
  focusTrigger,
}: PetaLeafletProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const markerGroupRef = useRef<L.LayerGroup | null>(null);
  const truckGroupRef = useRef<L.LayerGroup | null>(null);
  const farmerMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const truckMarkerRef = useRef<L.Marker | null>(null);

  const [basemap, setBasemap] = useState<"osm" | "satelit">("osm");
  const [modeRute, setModeRute] = useState<"osrm" | "cadangan">("cadangan");

  const pts = useMemo(() => [buyer, ...titik, buyer], [buyer, titik]);
  const [legPaths, setLegPaths] = useState<LatLngTuple[][]>(() => buatJalurCadangan(pts));
  const signature = useMemo(
    () =>
      `${buyer.lat.toFixed(4)},${buyer.lng.toFixed(4)}|` +
      titik.map((t) => `${t.farmerId}:${t.kg}:${t.lat.toFixed(4)},${t.lng.toFixed(4)}`).join(","),
    [buyer.lat, buyer.lng, titik],
  );

  // 1. Inisialisasi peta Leaflet sekali saat komponen terpasang.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [buyer.lat + 0.015, buyer.lng],
      zoom: 13,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    const routeGroup = L.layerGroup().addTo(map);
    const markerGroup = L.layerGroup().addTo(map);
    const truckGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    routeGroupRef.current = routeGroup;
    markerGroupRef.current = markerGroup;
    truckGroupRef.current = truckGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      routeGroupRef.current = null;
      markerGroupRef.current = null;
      truckGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Ganti basemap (OpenStreetMap vs Satelit Esri).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    const layer =
      basemap === "osm"
        ? L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap",
          })
        : L.tileLayer(
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            {
              maxZoom: 18,
              attribution: "&copy; Esri World Imagery",
            },
          );
    layer.addTo(map);
    tileRef.current = layer;
  }, [basemap]);

  // 3. Ambil rute jalan nyata dari OSRM tiap kali daftar titik/lokasi berubah.
  useEffect(() => {
    const fallback = buatJalurCadangan(pts);
    setLegPaths(fallback);
    setModeRute("cadangan");
    if (titik.length === 0) return;

    const ctrl = new AbortController();
    const coordStr = pts.map((p) => `${p.lng},${p.lat}`).join(";");
    const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&steps=true&geometries=geojson`;

    fetch(url, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("OSRM error"))))
      .then((data) => {
        const legs = data?.routes?.[0]?.legs;
        if (!Array.isArray(legs) || legs.length !== pts.length - 1) return;
        const parsed: LatLngTuple[][] = legs.map(
          (leg: { steps?: { geometry?: { coordinates?: [number, number][] } }[] }, idx: number) => {
            const coords: LatLngTuple[] = [];
            for (const step of leg.steps ?? []) {
              for (const c of step.geometry?.coordinates ?? []) {
                const pt: LatLngTuple = [c[1], c[0]];
                const prev = coords[coords.length - 1];
                if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) coords.push(pt);
              }
            }
            return coords.length >= 2 ? coords : fallback[idx];
          },
        );
        setLegPaths(parsed);
        setModeRute("osrm");
      })
      .catch(() => {
        // Fallback jalur lengkung tetap aktif.
      });

    return () => ctrl.abort();
  }, [signature, pts, titik.length]);

  // 4. Gambar garis rute dan sesuaikan batas kamera.
  useEffect(() => {
    const map = mapRef.current;
    const group = routeGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const allPoints = legPaths.flat();
    if (allPoints.length >= 2) {
      L.polyline(allPoints, {
        color: "#152818",
        weight: 8,
        opacity: 0.78,
        lineJoin: "round",
        lineCap: "round",
      }).addTo(group);
      L.polyline(allPoints, {
        color: "#c2410c",
        weight: 4.5,
        opacity: 0.96,
        dashArray: "12 9",
        lineJoin: "round",
        lineCap: "round",
      }).addTo(group);
    }

    const bounds = L.latLngBounds(pts.map((p) => [p.lat, p.lng] as LatLngTuple));
    const isMobile = typeof window !== "undefined" && window.innerWidth <= 640;
    map.fitBounds(bounds, {
      paddingTopLeft: isMobile ? [68, 72] : [64, 68],
      paddingBottomRight: isMobile ? [68, 66] : [64, 54],
      maxZoom: 14,
    });
  }, [legPaths, pts, focusTrigger]);

  // 5. Render pin pembeli (Usaha Catering) + pin petani.
  useEffect(() => {
    const group = markerGroupRef.current;
    if (!group) return;
    group.clearLayers();
    farmerMarkersRef.current.clear();

    L.marker([buyer.lat, buyer.lng], {
      icon: L.divIcon({
        className: "leaflet-custom-icon",
        html: ikonGudangHtml(buyer.name),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      }),
      interactive: false,
      zIndexOffset: 200,
    }).addTo(group);

    titik.forEach((t, i) => {
      const st = statusTitik(i);
      const aktif = selectedFarmerId === t.farmerId;
      const marker = L.marker([t.lat, t.lng], {
        icon: L.divIcon({
          className: "leaflet-custom-icon",
          html: ikonPetaniHtml(t, st, aktif),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
        zIndexOffset: aktif ? 650 : 450,
      }).addTo(group);

      marker.bindPopup(buatKontenPopup(t, pricePerKg, st), {
        offset: [0, -18],
        closeButton: true,
      });
      marker.on("click", () => {
        onSelectFarmer(t.farmerId);
      });
      farmerMarkersRef.current.set(t.farmerId, marker);
    });
  }, [buyer, titik, pricePerKg, fase.ruas, fase.memuat, fase.selesai, selectedFarmerId, statusTitik, onSelectFarmer]);

  // 6. Posisikan & putar truk di sepanjang jalur aktif.
  useEffect(() => {
    const group = truckGroupRef.current;
    if (!group || titik.length === 0) return;

    const homePos: LatLngTuple = [buyer.lat, buyer.lng];
    let pos: LatLngTuple = homePos;
    let menghadapKiri = false;

    if (!fase.selesai) {
      if (fase.memuat) {
        const target = pts[Math.min(pts.length - 1, fase.ruas + 1)];
        const prev = pts[Math.min(pts.length - 1, fase.ruas)];
        pos = [target.lat, target.lng];
        menghadapKiri = target.lng < prev.lng;
      } else {
        const seg = legPaths[fase.ruas] ?? [];
        const interp = interpolasiSegmen(seg, fase.progres, homePos);
        pos = interp.pos;
        menghadapKiri = interp.menghadapKiri;
      }
    }

    if (!truckMarkerRef.current) {
      truckMarkerRef.current = L.marker(pos, {
        icon: L.divIcon({
          className: "leaflet-custom-icon",
          html: ikonTrukHtml(menghadapKiri),
          iconSize: [46, 29],
          iconAnchor: [23, 18],
        }),
        interactive: false,
        zIndexOffset: 900,
      }).addTo(group);
    } else {
      truckMarkerRef.current.setLatLng(pos);
      truckMarkerRef.current.setIcon(
        L.divIcon({
          className: "leaflet-custom-icon",
          html: ikonTrukHtml(menghadapKiri),
          iconSize: [46, 29],
          iconAnchor: [23, 18],
        }),
      );
    }
  }, [buyer.lat, buyer.lng, fase, legPaths, pts, titik.length]);

  // 7. Fokuskan kamera saat pengguna mengklik baris timeline atau pin.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedFarmerId) return;
    const t = titik.find((x) => x.farmerId === selectedFarmerId);
    if (!t) return;
    map.panTo([t.lat, t.lng], { animate: true });
    const marker = farmerMarkersRef.current.get(selectedFarmerId);
    if (marker && !marker.isPopupOpen()) marker.openPopup();
  }, [selectedFarmerId, titik]);

  const statusHud = useMemo(() => {
    if (titik.length === 0) return "Tidak ada titik jemput";
    if (fase.selesai) return `Selesai jemput ${titik.length} titik`;
    const target = titik[fase.ruas];
    if (!target) return `Kembali ke ${buyer.name}`;
    return fase.memuat ? `Muat di ${target.name}` : `Menuju ${target.name}`;
  }, [buyer.name, fase, titik]);

  return (
    <div className={`peta-leaflet-wrap${basemap === "osm" ? " mode-osm" : ""}`}>
      <div ref={containerRef} className="peta-leaflet-canvas" aria-label="Peta rute interaktif OpenStreetMap" />

      <div className="peta-hud-kiri" aria-live="polite">
        <span className="hud-muatan">{muatanKg} kg</span>
        <span className="hud-status">{statusHud}</span>
        <span className="hud-sumber">{modeRute === "osrm" ? "Jalan asli (OSRM)" : "Rute perkiraan"}</span>
      </div>

      <div className="peta-hud-kanan" role="group" aria-label="Pilih tampilan peta">
        <button
          type="button"
          className={`hud-btn${basemap === "osm" ? " aktif" : ""}`}
          aria-pressed={basemap === "osm"}
          onClick={() => setBasemap("osm")}
        >
          Peta Jalan
        </button>
        <button
          type="button"
          className={`hud-btn${basemap === "satelit" ? " aktif" : ""}`}
          aria-pressed={basemap === "satelit"}
          onClick={() => setBasemap("satelit")}
        >
          Satelit
        </button>
      </div>
    </div>
  );
}
