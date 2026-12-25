"use client";

// Layar HP sebelum masuk: katalog dan cara kerja.

import type { ReactNode } from "react";
import Link from "next/link";
import type { Commodity, PublicUser, ScopedAppState } from "@/lib/types";
import type { ShoppingLine } from "../../pembeli/Belanja";
import { useMobile } from "../Panen";
import { ROLE_HOME } from "../PortalShared";
import { BingkaiTamu } from "./Bingkai";
import { Lajur, warna } from "./Dasar";
import { PesanHP } from "./Pesan";

export function KatalogHP({
  kelompok,
  baris,
  ubah,
  gagalSimpan,
}: {
  kelompok: ScopedAppState["groupSupplySummary"];
  baris: ShoppingLine[];
  ubah: (l: ShoppingLine[]) => void;
  gagalSimpan: boolean;
}) {
  return (
    <BingkaiTamu aktif="katalog">
      {gagalSimpan && <p role="alert" className="hp-salah">Browser ini tidak bisa menyimpan daftar. Pilihan Anda tidak terbawa saat masuk.</p>}
      <PesanHP kelompok={kelompok} baris={baris} ubah={ubah} masuk={() => window.location.assign("/login")} />
    </BingkaiTamu>
  );
}

const ALUR: [Commodity, string, string][] = [
  ["bayam", "Catering memesan", "Pilih bahan, jumlah, dan tanggal kirim."],
  ["tomat", "Ketua menerima", "Pesanan dibagi ke petani yang punya stok."],
  ["wortel", "Petani menjawab", "Boleh sanggup semua, sebagian, atau menolak. Kekurangannya dicarikan petani lain."],
  ["bawang-merah", "Harga disepakati", "Ketua dan catering bisa saling menawar sebelum kontrak terbit."],
  ["jagung-manis", "Panen dikirim", "Tiap desa menyiapkan panennya sampai diterima dapur."],
];

/** Di HP menampilkan versi ringkas; di desktop menampilkan halaman lengkap apa adanya. */
export function PilihTentang({ user, children }: { user: PublicUser | null; children: ReactNode }) {
  if (!useMobile()) return children;
  return (
    <BingkaiTamu aktif="tentang" user={user}>
      <section className="hp-isi">
        <h1>Cara kerja</h1>
        <p>Satu pesanan dapur dipenuhi banyak petani. Komputer menghitung pembagiannya, orang yang memutuskan.</p>
        <ol className="hp-alur">
          {ALUR.map(([bahan, judul, isi]) => (
            <li key={judul} style={warna(bahan)}>
              <Lajur bahan={[bahan]} />
              <div>
                <h2>{judul}</h2>
                <p>{isi}</p>
              </div>
            </li>
          ))}
        </ol>
        <h2>Siapa melihat apa</h2>
        <ul className="hp-baris">
          <li>Catering memesan bahan, menawar harga, dan menerbitkan kontrak.</li>
          <li>Ketua mengurus pesanan, harga, jadwal, dan penjemputan kelompoknya.</li>
          <li>Petani menjawab bagiannya sendiri tanpa melihat data petani lain.</li>
          <li>Juri memantau semua pesanan dan catatan agen.</li>
        </ul>
        <p>Jadwal tanam memakai prakiraan cuaca Open-Meteo dan disahkan ketua. Semua data di sini simulasi wilayah Magelang.</p>
        <Link className="hp-btn utama" href={user ? ROLE_HOME[user.role] : "/login"}>
          {user ? "Buka portal saya" : "Masuk"}
        </Link>
      </section>
    </BingkaiTamu>
  );
}
