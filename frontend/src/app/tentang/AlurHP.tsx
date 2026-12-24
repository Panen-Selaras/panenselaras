"use client";

import type { Commodity } from "@/lib/types";
import { GambarBahan, useMobile } from "../components/Panen";

const ALUR: [Commodity, string, string][] = [
  ["bayam", "Catering memesan", "Pilih bahan, jumlah, dan tanggal kirim."],
  ["tomat", "Ketua menyetujui", "Pesanan dibagi ke petani yang punya stok."],
  ["wortel", "Petani menjawab kuota", "Boleh penuh, sebagian, atau menolak. Kekurangannya dicarikan petani lain."],
  ["bawang-merah", "Harga disepakati", "Ketua dan catering bisa saling menawar sebelum kontrak terbit."],
  ["jagung-manis", "Panen dikirim", "Tiap desa menyiapkan panennya sampai diterima dapur."],
];

/** Ringkasan alur untuk HP; di desktop penjelasan lengkap di bawahnya sudah cukup. */
export default function AlurHP() {
  if (!useMobile()) return null;
  return (
    <ol className="alur-hp">
      {ALUR.map(([bahan, judul, isi]) => (
        <li key={judul}>
          <GambarBahan commodity={bahan} />
          <div>
            <strong>{judul}</strong>
            <p>{isi}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
