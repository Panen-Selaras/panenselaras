// Hitungan stok untuk layar petani, ketua, dan juri. Tanpa React, supaya bisa diuji langsung.

import { COMMODITY_KEYS, type Commodity, type Farmer, type Order } from "./types";

/** Kg yang sudah dipesan, sama dengan hitungan server: pesanan batal dan yang sudah diterima tidak dihitung. */
export function dipesan(orders: Order[], farmerId: string, commodity?: Commodity): number {
  return orders
    .filter((o) => o.status !== "gagal" && o.deliveryStatus !== "diterima")
    .flatMap((o) => o.quotas.map((q) => ({ ...q, commodity: q.commodity ?? o.commodity })))
    .filter((q) => q.farmerId === farmerId && q.status !== "keluar" && (!commodity || q.commodity === commodity))
    .reduce((n, q) => n + q.kg, 0);
}

export interface BarisStok {
  commodity: Commodity;
  kg: number;
  dipesan: number;
}

/** Stok tiap sayur milik beberapa petani. Yang habis pindah ke belakang. */
export function stokGabungan(petani: Farmer[], orders: Order[]): BarisStok[] {
  const baris = COMMODITY_KEYS.map((commodity) => ({
    commodity,
    kg: petani.reduce((n, f) => n + (f.stock[commodity] ?? 0), 0),
    dipesan: petani.reduce((n, f) => n + dipesan(orders, f.id, commodity), 0),
  }));
  return [...baris.filter((b) => b.kg > 0), ...baris.filter((b) => b.kg <= 0)];
}

export const jumlah = (baris: BarisStok[]) => ({
  kg: baris.reduce((n, b) => n + b.kg, 0),
  dipesan: baris.reduce((n, b) => n + b.dipesan, 0),
});

const hariWib = (d: Date) => Math.floor((d.getTime() + 7 * 3600000) / 86400000);
/** "Diisi hari ini, 07.10", "Diisi kemarin", "Diisi 3 hari lalu", atau "Belum pernah diisi". */
export function kapanDiisi(iso: string | undefined, kini = new Date()): { teks: string; hariIni: boolean } {
  if (!iso) return { teks: "Belum pernah diisi", hariIni: false };
  const d = new Date(iso);
  const selisih = hariWib(kini) - hariWib(d);
  if (selisih <= 0) {
    const jam = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
    return { teks: `Diisi hari ini, ${jam}`, hariIni: true };
  }
  return { teks: selisih === 1 ? "Diisi kemarin" : `Diisi ${selisih} hari lalu`, hariIni: false };
}

/** "15.00 hari ini", "09.00 besok", atau "09.00, 3 Januari". */
export function batasJawab(iso: string, kini = new Date()): string {
  const d = new Date(iso);
  const jam = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
  const selisih = hariWib(d) - hariWib(kini);
  if (selisih === 0) return `${jam} hari ini`;
  if (selisih === 1) return `${jam} besok`;
  return `${jam}, ${d.toLocaleDateString("id-ID", { day: "numeric", month: "long", timeZone: "Asia/Jakarta" })}`;
}
