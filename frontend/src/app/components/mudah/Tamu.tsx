"use client";

// Halaman untuk pengunjung yang belum masuk: katalog dan cara kerja.

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { Role } from "@/lib/types";
import katalog from "../../pembeli/catalog.json";
import { readGuestCart, saveGuestCart, type Belanjaan } from "../../pembeli/guestCart";
import { Belanja } from "./Belanja";
import { Galat, KotakIkon } from "./Dasar";
import type { NamaIkon } from "./gambar";

function BingkaiTamu({ tujuan, children }: { tujuan: [string, string][]; children: ReactNode }) {
  return (
    <div className="md md-buka">
      <header className="md-atas">
        <strong>PanenSelaras</strong>
        <nav aria-label="Menu utama">
          {tujuan.map(([href, nama]) => (
            <Link key={href} href={href}>{nama}</Link>
          ))}
        </nav>
      </header>
      <main id="main-content" tabIndex={-1}>{children}</main>
    </div>
  );
}

export function Katalog() {
  const [isi, setIsi] = useState<Belanjaan[]>([]);
  const [gagal, setGagal] = useState(false);
  useEffect(() => setIsi(readGuestCart()), []);
  return (
    <BingkaiTamu tujuan={[["/tentang", "Cara kerja"], ["/login", "Masuk"]]}>
      {gagal && <Galat>Peramban ini tidak bisa menyimpan belanjaan, jadi pilihan Anda tidak terbawa saat masuk.</Galat>}
      <Belanja
        tamu
        kelompok={katalog}
        isi={isi}
        ubah={(baru) => {
          setIsi(baru);
          setGagal(!saveGuestCart(baru));
        }}
        lanjut={() => window.location.assign("/login")}
      />
    </BingkaiTamu>
  );
}

const ALUR: [NamaIkon, string, string][] = [
  ["keranjang", "Catering memesan", "Pilih sayur sendiri, atau tulis menu dan jumlah porsi. Asisten menghitung bahannya."],
  ["kelompok", "Ketua kelompok menerima", "Pesanan dibagi ke petani yang stoknya ada."],
  ["daun", "Petani menjawab", "Boleh sanggup semua, sebagian, atau tidak bisa. Kekurangannya dicarikan ke petani lain."],
  ["uang", "Harga disepakati", "Ketua menentukan harga. Catering boleh setuju, menawar, atau menolak."],
  ["truk", "Panen dikirim", "Tiap desa menyiapkan panennya sampai diterima di dapur."],
];
const RUMAH: Record<Role, string> = { pembeli: "/", ketua: "/ketua", petani: "/petani", juri: "/juri" };

export function Tentang({ peran }: { peran?: Role }) {
  return (
    <BingkaiTamu tujuan={peran ? [[RUMAH[peran], "Kembali ke beranda"]] : [["/", "Belanja"], ["/login", "Masuk"]]}>
      <div className="md-sempit">
        <h1>Cara kerja PanenSelaras</h1>
        <p className="md-ket">Satu pesanan dapur dipenuhi banyak petani. Komputer menghitung, manusia yang memutuskan.</p>
        <ol className="md-daftar">
          {ALUR.map(([ikon, judul, ket], i) => (
            <li key={judul} className="md-kartu md-item">
              <KotakIkon nama={ikon} />
              <span>
                <b>{i + 1}. {judul}</b>
                <small>{ket}</small>
              </span>
            </li>
          ))}
        </ol>
        <h2>Siapa melihat apa</h2>
        <section className="md-kartu">
          <ul className="md-tumpuk">
            <li>Petani hanya melihat bagiannya sendiri.</li>
            <li>Ketua melihat pesanan dan stok kelompoknya.</li>
            <li>Catering melihat pesanannya dan jumlah stok desa.</li>
            <li>Juri melihat semua pesanan dan catatan sistem.</li>
          </ul>
        </section>
        <p className="md-ket">Data di sini adalah simulasi wilayah Magelang.</p>
        <Link className="md-btn hijau" href={peran ? RUMAH[peran] : "/login"}>{peran ? "Buka portal saya" : "Masuk"}</Link>
      </div>
    </BingkaiTamu>
  );
}
