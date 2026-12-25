// Resep katering: takaran sayur per masakan, dan hitungan kebutuhan kg untuk satu pesanan.

import { randomUUID } from "node:crypto";
import { COMMODITIES, COMMODITY_KEYS, type AppState, type Commodity, type Recipe } from "./types";

export type Berat = { commodity: Commodity; kg: number };

// Takaran di bawah masih contoh. Isi `source` setelah tim mencocokkannya dengan sumber resep.
const BAWAAN: [string, string, Partial<Record<Commodity, number>>, string?][] = [
  ["sup-sayur", "Sup sayur", { kentang: 6, wortel: 4, buncis: 3, tomat: 2 }],
  ["tumis-kangkung", "Tumis kangkung", { kangkung: 10, "cabai-rawit": 0.5, "bawang-merah": 1 }],
  ["sayur-asem", "Sayur asem", { "jagung-manis": 6, buncis: 3, tomat: 1.5 }],
  ["balado-kentang", "Balado kentang", { kentang: 12, "cabai-rawit": 1.5, "bawang-merah": 1.5, tomat: 2 }],
  ["sayur-bayam", "Sayur bayam", { bayam: 7, "jagung-manis": 4, "bawang-merah": 0.5 }],
  ["tumis-buncis-wortel", "Tumis buncis wortel", { buncis: 5, wortel: 4, "bawang-merah": 1 }],
  ["tumis-sawi", "Tumis sawi hijau", { "sawi-hijau": 9, "bawang-merah": 1, "cabai-rawit": 0.5 }],
  ["perkedel-kentang", "Perkedel kentang", { kentang: 12, "bawang-merah": 1 }],
];

export function resepBawaan(): Recipe[] {
  return BAWAAN.map(([id, name, berat, source]) => ({
    id: `bawaan-${id}`,
    name,
    portions: 100,
    items: Object.entries(berat).map(([commodity, kg]) => ({ commodity: commodity as Commodity, kg })),
    ...(source ? { source } : {}),
  }));
}

export const satuDesimal = (n: number) => Math.round(n * 10) / 10;

/** Menyamakan ejaan supaya "Sop  Sayur" dan "sup sayur" dianggap sama. */
export function kunciNama(nama: string): string {
  return nama
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\bs[ou]p\b/g, "sup")
    .replace(/\bcap ?ca[yi]\b/g, "capcay")
    .replace(/\bsayur asam\b/g, "sayur asem")
    .replace(/\s+/g, " ")
    .trim();
}

export function simpanResep(
  state: AppState,
  buyerId: string,
  masukan: { id?: string; name?: unknown; portions?: unknown; items?: unknown },
): Recipe {
  const name = typeof masukan.name === "string" ? masukan.name.trim().replace(/\s+/g, " ") : "";
  if (!kunciNama(name) || name.length > 60) throw new Error("Isi nama masakan, paling panjang 60 huruf.");
  const portions = Number(masukan.portions);
  if (!Number.isSafeInteger(portions) || portions < 1 || portions > 10000) throw new Error("Jumlah porsi harus 1 sampai 10.000.");
  if (!Array.isArray(masukan.items) || !masukan.items.length) throw new Error("Pilih minimal satu sayur.");
  const items = masukan.items.map((i: Partial<Berat> | null) => {
    const commodity = i?.commodity as Commodity;
    const kg = i?.kg;
    if (!COMMODITY_KEYS.includes(commodity)) throw new Error("Ada bahan yang tidak tersedia di sini.");
    if (typeof kg !== "number" || !Number.isFinite(kg) || kg < 0.1 || kg > 100000 || Math.abs(kg * 10 - Math.round(kg * 10)) > 1e-6)
      throw new Error(`Berat ${COMMODITIES[commodity].label} minimal 0,1 kg, dengan satu angka di belakang koma.`);
    return { commodity, kg: satuDesimal(kg) };
  });
  if (new Set(items.map((i) => i.commodity)).size !== items.length) throw new Error("Satu sayur cukup diisi sekali.");

  const lama = masukan.id ? state.recipes.find((r) => r.id === masukan.id) : undefined;
  if (masukan.id && (!lama || (lama.buyerId && lama.buyerId !== buyerId))) throw new Error("Resep tidak ditemukan.");
  // Resep bawaan tidak pernah berubah. Yang disimpan adalah salinan milik katering.
  const milik = lama?.buyerId ? lama : undefined;
  if (state.recipes.some((r) => r.buyerId === buyerId && r !== milik && kunciNama(r.name) === kunciNama(name)))
    throw new Error(`Anda sudah punya resep ${name}. Ubah yang itu atau pakai nama lain.`);
  if (milik) return Object.assign(milik, { name, portions, items });
  const resep: Recipe = { id: randomUUID(), buyerId, name, portions, items };
  state.recipes.unshift(resep);
  return resep;
}

export function hapusResep(state: AppState, buyerId: string, id: string): void {
  const i = state.recipes.findIndex((r) => r.id === id && r.buyerId === buyerId);
  if (i < 0) throw new Error("Resep ini tidak bisa dihapus.");
  state.recipes.splice(i, 1);
}

/** Resep katering didahulukan. `mirip` berisi nama lain yang mendekati bila tidak ada yang pasti. */
export function cariResep(state: AppState, buyerId: string, nama: string): { resep?: Recipe; mirip: string[] } {
  const cari = kunciNama(nama);
  const boleh = [
    ...state.recipes.filter((r) => r.buyerId === buyerId),
    ...state.recipes.filter((r) => !r.buyerId),
  ].filter((r, i, semua) => semua.findIndex((x) => kunciNama(x.name) === kunciNama(r.name)) === i);
  const pas = boleh.find((r) => kunciNama(r.name) === cari);
  if (pas || !cari) return { resep: pas, mirip: [] };
  const kata = cari.split(" ");
  const cocok = boleh.filter((r) => {
    const punya = kunciNama(r.name).split(" ");
    return kata.every((k) => punya.includes(k));
  });
  return cocok.length === 1 ? { resep: cocok[0], mirip: [] } : { mirip: cocok.map((r) => r.name) };
}

/** Kebutuhan satu pesanan dalam kg bulat, selalu dibulatkan ke atas. */
export function hitungBahan(resep: Pick<Recipe, "portions" | "items">, porsi: number): Berat[] {
  return resep.items.map(({ commodity, kg }) => ({
    commodity,
    kg: Math.max(1, Math.ceil(Math.round((kg * porsi * 1e6) / resep.portions) / 1e6)),
  }));
}
