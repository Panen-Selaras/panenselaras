// Membaca porsi, tanggal, batas biaya, dan bahan dari kalimat bebas, tanpa AI.

import { COMMODITIES, COMMODITY_KEYS, type Commodity } from "./types";
import type { Berat } from "./resep";

export interface Bacaan {
  menu: string;
  porsi?: number;
  tanggal?: string;
  batas?: number;
  bahan: Berat[];
  /** Bahan ditulis dengan berat pecahan. Pesanan memakai kg bulat. */
  pecahan: boolean;
}

export const NAMA_BAHAN = new Map<string, Commodity>(
  COMMODITY_KEYS.flatMap((k) => [
    [k, k] as const,
    [COMMODITIES[k].label.toLowerCase(), k] as const,
  ]),
);
for (const [nama, k] of [
  ["cabai", "cabai-rawit"], ["cabe rawit", "cabai-rawit"], ["cabe", "cabai-rawit"], ["rawit", "cabai-rawit"],
  ["bawang", "bawang-merah"], ["brambang", "bawang-merah"], ["sawi", "sawi-hijau"], ["caisim", "sawi-hijau"],
  ["jagung", "jagung-manis"], ["kentang", "kentang"],
] as [string, Commodity][]) NAMA_BAHAN.set(nama, k);

const POLA_BAHAN = [...NAMA_BAHAN.keys()].sort((a, b) => b.length - a.length).join("|");
const POLA_ANGKA = "\\d{1,3}(?:\\.\\d{3})+|\\d+(?:[.,]\\d+)?";
export const angka = (t: string) =>
  /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, "")) : Number(t.replace(",", "."));

const HARI = ["minggu", "senin", "selasa", "rabu", "kamis", "jumat", "sabtu"];
const BULAN = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"];
const POLA_BULAN = BULAN.map((b) => (b.length > 3 ? `${b}|${b.slice(0, 3)}` : b)).join("|") + "|agu|ags";
const geser = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

function susunTanggal(hari: number, bulan: number, tahun: number | undefined, hariIni: string): string | undefined {
  let y = tahun ?? Number(hariIni.slice(0, 4));
  const buat = () => {
    const d = new Date(Date.UTC(y, bulan - 1, hari));
    return d.getUTCMonth() === bulan - 1 && d.getUTCDate() === hari ? d.toISOString().slice(0, 10) : undefined;
  };
  const iso = buat();
  if (iso && !tahun && iso < hariIni) {
    y += 1;
    return buat();
  }
  return iso;
}

/** Mengembalikan tanggal dan potongan teks yang dipakai. "Jumat depan" berarti Jumat pada pekan berikutnya. */
function bacaTanggal(teks: string, hariIni: string): { tanggal?: string; potong: string } | undefined {
  let m = teks.match(/\b(\d{4})-(\d\d)-(\d\d)\b/);
  if (m) return { tanggal: susunTanggal(+m[3], +m[2], +m[1], hariIni), potong: m[0] };
  m = teks.match(new RegExp(`\\b(?:tanggal |tgl )?(\\d{1,2}) (${POLA_BULAN})\\b(?: (\\d{4}))?`));
  if (m) {
    const n = /^(agu|ags)/.test(m[2]) ? 7 : BULAN.findIndex((b) => b.startsWith(m![2].slice(0, 3)));
    return { tanggal: susunTanggal(+m[1], n + 1, m[3] ? +m[3] : undefined, hariIni), potong: m[0] };
  }
  m = teks.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  if (m) return { tanggal: susunTanggal(+m[1], +m[2], m[3] ? +m[3] : undefined, hariIni), potong: m[0] };
  m = teks.match(/\b(hari ini|besok lusa|besok|lusa)\b/);
  if (m) return { tanggal: geser(hariIni, m[1] === "hari ini" ? 0 : m[1] === "besok" ? 1 : 2), potong: m[0] };
  m = teks.match(/\b(\d{1,2}) hari lagi\b/);
  if (m) return { tanggal: geser(hariIni, +m[1]), potong: m[0] };
  // "minggu depan" bisa berarti pekan depan atau hari Minggu, jadi sengaja tidak ditebak.
  m = teks.match(/\b(hari )?(senin|selasa|rabu|kamis|jum'?at|sabtu|ahad|minggu)\b( depan| ini)?/);
  if (m && !(m[2] === "minggu" && !m[1])) {
    const target = m[2] === "ahad" ? 0 : HARI.indexOf(m[2].replace("'", ""));
    const kini = new Date(hariIni).getUTCDay();
    if (m[3] === " depan") {
      const senin = geser(hariIni, 7 - ((kini + 6) % 7));
      return { tanggal: geser(senin, (target + 6) % 7), potong: m[0] };
    }
    return { tanggal: geser(hariIni, (target - kini + 7) % 7 || 7), potong: m[0] };
  }
  return undefined;
}

export function baca(asli: string, hariIni: string): Bacaan {
  let teks = ` ${asli.toLowerCase().replace(/\s+/g, " ").trim()} `;
  const hasil: Bacaan = { menu: "", bahan: [], pecahan: false };

  const batas = teks.match(
    new RegExp(`(?:maks(?:imal|imum)?|budget|bujet|anggaran|batas(?: biaya)?|paling (?:banyak|mahal)|tidak lebih dari|di bawah)[^\\d,.]{0,14}(${POLA_ANGKA}) ?(juta|jt|ribu|rb|k)?\\b(?! ?(?:porsi|kg|kilo|orang|\\/))`),
  );
  if (batas) {
    const kali = /^j/.test(batas[2] ?? "") ? 1e6 : batas[2] ? 1e3 : 1;
    const n = Math.round(angka(batas[1]) * kali);
    if (n > 0) hasil.batas = n;
    teks = teks.replace(batas[0], " , ");
  }

  const tanggal = bacaTanggal(teks, hariIni);
  if (tanggal) {
    if (tanggal.tanggal) hasil.tanggal = tanggal.tanggal;
    teks = teks.replace(tanggal.potong, " , ");
  }

  const porsi = teks.match(new RegExp(`(${POLA_ANGKA}) ?(ribu |rb )?(?:porsi|orang|kotak|boks|box|pax|bungkus)\\b`));
  if (porsi) {
    const n = angka(porsi[1]) * (porsi[2] ? 1000 : 1);
    if (Number.isSafeInteger(n) && n > 0) hasil.porsi = n;
    teks = teks.replace(porsi[0], " , ");
  }

  const pola = new RegExp(`(${POLA_ANGKA}) ?(?:kg|kilo(?:gram)?) (${POLA_BAHAN})\\b|\\b(${POLA_BAHAN}):? (${POLA_ANGKA}) ?(?:kg|kilo(?:gram)?)\\b`, "g");
  teks = teks.replace(pola, (_, a, b, c, d) => {
    const kg = angka(a ?? d);
    const commodity = NAMA_BAHAN.get(b ?? c)!;
    if (!Number.isInteger(kg)) hasil.pecahan = true;
    const ada = hasil.bahan.find((x) => x.commodity === commodity);
    if (ada) ada.kg += kg;
    else hasil.bahan.push({ commodity, kg });
    return " , ";
  });

  hasil.menu = teks
    .replace(/["“”.!?;:]/g, " , ")
    .replace(/\b(tolong|mohon|saya|kami|aku|mau|ingin|perlu|butuh|buatkan|buat|masakan|masak|pesankan|pesan|beli|siapkan|menu|untuk|kirim|dikirim|tanggal|tgl|hari|acara|cari|yang|paling|dekat|terdekat|dan|ya)\b/g, " ")
    .split(",")
    .map((x) => x.replace(/\s+/g, " ").trim())
    .find((x) => /\p{L}{3}/u.test(x)) ?? "";
  return hasil;
}

/** Semua angka yang memang ditulis pengguna, untuk menolak angka karangan. */
export function angkaDitulis(teks: string): Set<number> {
  const hasil = new Set<number>();
  for (const m of teks.toLowerCase().matchAll(new RegExp(`(${POLA_ANGKA}) ?(juta|jt|ribu|rb|k\\b)?`, "g"))) {
    const n = angka(m[1]);
    hasil.add(n);
    if (m[2]) hasil.add(Math.round(n * (/^j/.test(m[2]) ? 1e6 : 1e3)));
  }
  return hasil;
}

/** Merapikan catatan resep: nama, porsi, berat tiap sayur, dan bahan yang tidak tersedia. */
export function rapikanResep(teks: unknown): { name: string; portions?: number; items: Berat[]; lain: string[] } {
  const asli = typeof teks === "string" ? teks.trim() : "";
  if (asli.length < 3) throw new Error("Tempel dulu tulisannya.");
  if (asli.length > 1000) throw new Error("Tulisannya terlalu panjang. Paling banyak 1.000 huruf.");
  const hasil = baca(asli, "2000-01-01");
  const lain: string[] = [];
  for (const m of asli.toLowerCase().matchAll(new RegExp(`([\\p{L}][\\p{L} ]*?):? (${POLA_ANGKA}) ?(?:kg|kilo(?:gram)?)\\b`, "gu"))) {
    const nama = m[1].trim().replace(/^(dan|serta) /, "");
    if (!NAMA_BAHAN.has(nama) && ![...NAMA_BAHAN.keys()].some((k) => nama.endsWith(k))) lain.push(`${nama} ${m[2]} kg`);
  }
  if (!hasil.bahan.length) throw new Error("Belum ada sayur yang terbaca. Tulis misalnya: kentang 6 kilo, wortel 4 kilo.");
  const awal = asli.split(/[:\n,]/)[0].replace(new RegExp(`(?:untuk )?(?:${POLA_ANGKA}) ?(?:porsi|orang).*$`, "i"), "").trim();
  const name = /\d/.test(awal) || NAMA_BAHAN.has(awal.toLowerCase()) ? "" : awal.slice(0, 60);
  return { name: name.charAt(0).toUpperCase() + name.slice(1), portions: hasil.porsi, items: hasil.bahan, lain };
}
