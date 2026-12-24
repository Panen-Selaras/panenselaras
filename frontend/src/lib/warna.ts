import type { Commodity } from "./types";

/** Warna kartu tiap bahan: [latar, teks]. Kontrasnya diuji di test/kartu.test.cjs. */
export const WARNA: Record<Commodity, [string, string]> = {
  "cabai-rawit": ["#ff6a4d", "#2a0600"],
  "bawang-merah": ["#f492bb", "#32051b"],
  tomat: ["#ff9a52", "#2d0f00"],
  wortel: ["#ffc23d", "#2d1b00"],
  kentang: ["#dcb47e", "#2a1703"],
  kangkung: ["#5ccf9c", "#02251a"],
  bayam: ["#7fd069", "#08240c"],
  "sawi-hijau": ["#b9e04f", "#182600"],
  buncis: ["#8ed8d0", "#04261f"],
  "jagung-manis": ["#ffe14d", "#2b2200"],
};
