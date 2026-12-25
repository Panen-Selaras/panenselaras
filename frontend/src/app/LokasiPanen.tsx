"use client";

// Asal panen per desa: porsi pasokan dan peta lokasi catering + desa pemasok.

import dynamic from "next/dynamic";
import { haversineKm } from "@/lib/client-tools";
import type { AppState, BuyerLocation, Farmer, Order } from "@/lib/types";

const PetaLeaflet = dynamic(() => import("./PetaLeaflet"), {
  ssr: false,
  loading: () => <div className="peta-rute-loading">Memuat peta lokasi...</div>,
});

export interface DesaPemasok {
  nama: string;
  kg: number;
  petani: number;
  lat: number;
  lng: number;
  jarakKm: number;
  warna: string;
  warnaIkon: string;
  rincian: string[];
}

const WARNA_DESA = [
  ["#2f8f4e", "#ffffff"],
  ["#f4b63a", "#2b1c06"],
  ["#e8623d", "#2b1006"],
  ["#2f7f9e", "#ffffff"],
  ["#8b5a9f", "#ffffff"],
] as const;

type LokasiState = Pick<AppState, "buyer" | "farmers"> & { buyers?: BuyerLocation[] };

const angka = (n: number, digit = 0) =>
  n.toLocaleString("id-ID", { minimumFractionDigits: digit, maximumFractionDigits: digit });
// "Desa Tamanagung" dan "Desa Tamanagung, Muntilan" adalah desa yang sama.
const namaPendek = (nama: string) => nama.split(",")[0].trim().replace(/^desa\s+/i, "").replace(/\s+/g, " ");
const kunciDesa = (nama: string) => namaPendek(nama).toLowerCase();

/** Kelompokkan petani per desa (kg 0 = tanpa angka pasokan); titik desa adalah titik tengah kebun petaninya. */
function kelompokkanDesa(buyer: BuyerLocation, isi: { farmer: Farmer; kg: number }[]): DesaPemasok[] {
  const perDesa = new Map<string, { farmer: Farmer; kg: number }[]>();
  for (const baris of isi) {
    const kunci = kunciDesa(baris.farmer.village);
    perDesa.set(kunci, [...(perDesa.get(kunci) ?? []), baris]);
  }
  return [...perDesa.values()]
    .map((baris) => ({ baris, kg: baris.reduce((s, b) => s + b.kg, 0) }))
    .sort((a, b) => b.kg - a.kg)
    .map(({ baris, kg }, i) => {
      const lat = baris.reduce((s, b) => s + b.farmer.lat, 0) / baris.length;
      const lng = baris.reduce((s, b) => s + b.farmer.lng, 0) / baris.length;
      const jarakKm = haversineKm(buyer, { lat, lng });
      const [warna, warnaIkon] = WARNA_DESA[i % WARNA_DESA.length];
      return {
        nama: namaPendek(baris[0].farmer.village),
        kg,
        petani: baris.length,
        lat,
        lng,
        jarakKm,
        warna,
        warnaIkon,
        rincian: [
          `${kg ? `${angka(kg)} kg, ` : ""}${angka(jarakKm, 1)} km dari catering`,
          ...baris.map((b) => (b.kg ? `${b.farmer.name}: ${angka(b.kg)} kg` : b.farmer.name)),
        ],
      };
    });
}

/** Desa yang memasok satu pesanan, dari yang terbanyak. */
export function desaPesanan(state: LokasiState, order: Order): DesaPemasok[] {
  const perPetani = new Map<string, number>();
  for (const q of order.quotas) {
    if (q.status !== "keluar" && q.kg > 0) perPetani.set(q.farmerId, (perPetani.get(q.farmerId) ?? 0) + q.kg);
  }
  return kelompokkanDesa(
    pembeli(state, order),
    state.farmers.flatMap((farmer) => {
      const kg = perPetani.get(farmer.id);
      return kg ? [{ farmer, kg }] : [];
    }),
  );
}
const pembeli = (state: LokasiState, order: Order) => state.buyers?.find((b) => b.id === order.buyerId) ?? state.buyer;

export function PetaPesanan({ state, order }: { state: LokasiState; order: Order }) {
  return <PetaLeaflet buyer={pembeli(state, order)} desa={desaPesanan(state, order)} />;
}
