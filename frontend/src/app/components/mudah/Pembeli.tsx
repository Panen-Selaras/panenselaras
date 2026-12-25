"use client";

// Kerangka tampilan "Mudah" untuk pembeli: menu, beranda, profil, dan pemberitahuan.
// Belanja, Pesanan, dan Lokasi sementara masih memakai layar lama lewat `buka`.

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { besar, namaPesanan, statusPesanan, susunKartu } from "@/lib/kartu";
import { COMMODITY_KEYS, getOrderItems, isOrderHistory, type ScopedAppState } from "@/lib/types";
import type { LayarPembeli } from "../hp/Portal";
import { Asisten } from "./Asisten";
import { angkaTeks, Baris, Dapur, Ikon, Kepala, KotakIkon, namaBahan, Sayur, tanggalLengkap, Tombol, wib, type Portal } from "./Dasar";
import type { NamaIkon } from "./gambar";
import { Resep } from "./Resep";

type Layar = { nama: "beranda" | "profil" | "kabar" } | { nama: "asisten"; teks?: string } | { nama: "resep"; menu?: string };
const KUNCI_MENU = "ps-menu-tutup";

export function KembaliBeranda({ onClick }: { onClick: () => void }) {
  return (
    <div className="md-lama">
      <button type="button" onClick={onClick}>
        <Ikon nama="kiri" /> Kembali ke beranda
      </button>
    </div>
  );
}

const salam = () => {
  const jam = new Date(Date.now() + 7 * 3600000).getUTCHours();
  return jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";
};

export function PembeliMudah({ portal, state, buka }: { portal: Portal; state: ScopedAppState; buka: (layar: LayarPembeli) => void }) {
  const [layar, setLayar] = useState<Layar>({ nama: "beranda" });
  const [tutup, setTutup] = useState(false);
  useEffect(() => setTutup(localStorage.getItem(KUNCI_MENU) === "1"), []);
  const ke = (l: Layar) => {
    setLayar(l);
    window.scrollTo({ top: 0 });
  };
  const beranda = () => ke({ nama: "beranda" });
  const menu: { nama: string; ikon: NamaIkon; aktif: boolean; aksi: () => void }[] = [
    { nama: "Beranda", ikon: "rumah", aktif: ["beranda", "asisten", "kabar"].includes(layar.nama), aksi: beranda },
    { nama: "Belanja", ikon: "keranjang", aktif: false, aksi: () => buka("pesan") },
    { nama: "Pesanan", ikon: "nota", aktif: false, aksi: () => buka("pesanan") },
    { nama: "Profil", ikon: "orang", aktif: ["profil", "resep"].includes(layar.nama), aksi: () => ke({ nama: "profil" }) },
  ];

  let isi: ReactNode;
  if (layar.nama === "asisten") {
    isi = (
      <Asisten
        portal={portal}
        akun={state.user.id}
        awal={layar.teks}
        kembali={beranda}
        bukaBelanja={() => buka("pesan")}
        bukaPesanan={() => buka("pesanan")}
        isiResep={(nama) => ke({ nama: "resep", menu: nama })}
      />
    );
  } else if (layar.nama === "resep") {
    isi = <Resep portal={portal} resep={state.recipes ?? []} awalNama={layar.menu} kembali={() => ke({ nama: "profil" })} pesan={(teks) => ke({ nama: "asisten", teks })} />;
  } else if (layar.nama === "profil") {
    isi = <Profil portal={portal} state={state} resep={() => ke({ nama: "resep" })} buka={buka} />;
  } else if (layar.nama === "kabar") {
    isi = (
      <>
        <Kepala judul="Pemberitahuan" kembali={beranda} />
        <div className="md-tumpuk">
          {state.notifications.length === 0 && <p className="md-ket">Belum ada pemberitahuan.</p>}
          {[...state.notifications].sort((a, b) => b.id - a.id).slice(0, 30).map((n) => (
            <section key={n.id} className="md-kartu">
              {n.text}
              <p className="md-ket">{new Date(n.time).toLocaleString("id-ID", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</p>
            </section>
          ))}
        </div>
      </>
    );
  } else {
    isi = <Beranda state={state} asisten={() => ke({ nama: "asisten" })} kabar={() => ke({ nama: "kabar" })} buka={buka} />;
  }
  const penuh = layar.nama === "asisten" || layar.nama === "resep";
  return (
    <div className={`md${tutup ? " tutup" : ""}${penuh ? " penuh" : ""}`}>
      <button
        type="button"
        className="md-hamburger"
        aria-expanded={!tutup}
        aria-controls="md-menu"
        aria-label={tutup ? "Tampilkan menu" : "Sembunyikan menu"}
        onClick={() => {
          setTutup(!tutup);
          localStorage.setItem(KUNCI_MENU, tutup ? "0" : "1");
        }}
      >
        <Ikon nama="menu" s={28} tebal={2.4} />
      </button>
      <nav id="md-menu" className="md-menu" aria-label="Menu utama">
        <strong>PanenSelaras</strong>
        {menu.map((m) => (
          <button key={m.nama} type="button" aria-current={m.aktif ? "page" : undefined} onClick={m.aksi}>
            <span>
              <Ikon nama={m.ikon} s={26} tebal={2} />
            </span>
            {m.nama}
          </button>
        ))}
      </nav>
      <main id="main-content" tabIndex={-1}>
        {isi}
      </main>
    </div>
  );
}

function Beranda({ state, asisten, kabar, buka }: { state: ScopedAppState; asisten: () => void; kabar: () => void; buka: (l: LayarPembeli) => void }) {
  const perlu = susunKartu(state).length;
  const berjalan = state.orders.filter((o) => !isOrderHistory(o));
  const stok = COMMODITY_KEYS.map((c) => ({ c, kg: state.groupSupplySummary.reduce((n, g) => n + (g.stockByCommodity[c] ?? 0), 0) }));
  return (
    <>
      <header className="md-salam">
        <Dapur />
        <div>
          <p>{salam()}</p>
          <h1>{state.buyer.name}</h1>
        </div>
        <button type="button" className="md-bulat" aria-label="Pemberitahuan" onClick={kabar}>
          <Ikon nama="lonceng" tebal={2} />
        </button>
      </header>
      <div className="md-beranda">
        <div className="md-tumpuk">
          <section className="md-ajak">
            <h2>Mau masak apa?</h2>
            <p>Tulis saja. Asisten yang menghitung bahan dan mengecek stok desa.</p>
            <Tombol gaya="kuning" onClick={asisten}>Tulis kebutuhan</Tombol>
          </section>
          {perlu > 0 && <Baris gambar={<KotakIkon nama="tanya" />} judul={`${perlu} hal menunggu jawaban Anda`} ket="Buka untuk menjawab" onClick={() => buka("jawab")} />}
          <Baris gambar={<KotakIkon nama="keranjang" />} judul="Pilih bahan sendiri" ket="Belanja seperti biasa" onClick={() => buka("pesan")} />
        </div>
        <div>
          <h2>Pesanan berjalan</h2>
          <div className="md-tumpuk">
            {berjalan.length === 0 && <p className="md-ket">Belum ada pesanan berjalan.</p>}
            {berjalan.slice(0, 3).map((o) => (
              <Baris key={o.id} gambar={<Sayur bahan={getOrderItems(o)[0].commodity} />} judul={besar(namaPesanan(o))} ket={`${statusPesanan(o)}, kirim ${tanggalLengkap(o.deliveryDate.slice(0, 10))}`} onClick={() => buka("pesanan")} />
            ))}
            {berjalan.length > 3 && <Tombol onClick={() => buka("pesanan")}>Lihat semua, {berjalan.length} pesanan</Tombol>}
          </div>
        </div>
      </div>
      <h2>Stok siap hari ini</h2>
      <div className="md-stok">
        {[...stok].sort((a, b) => Number(b.kg > 0) - Number(a.kg > 0)).map(({ c, kg }) => (
          <div key={c} className={kg ? "" : "kosong"}>
            <Sayur bahan={c} s={42} />
            <span>
              <b>{namaBahan(c)}</b>
              <small>{kg ? `${angkaTeks(kg)} kg` : "Habis"}</small>
            </span>
          </div>
        ))}
      </div>
      <p className="md-ket">{tanggalLengkap(wib())}</p>
    </>
  );
}

function Profil({ portal, state, resep, buka }: { portal: Portal; state: ScopedAppState; resep: () => void; buka: (l: LayarPembeli) => void }) {
  const [yakin, setYakin] = useState(false);
  return (
    <div className="md-sempit">
      <Kepala judul="Profil" />
      <div className="md-tumpuk">
        <section className="md-ajak md-orang">
          <Dapur s={76} />
          <div>
            <h2>{state.buyer.name}</h2>
            <p>Pembeli</p>
            <p>{state.user.email}</p>
          </div>
        </section>
        <Baris gambar={<KotakIkon nama="buku" />} judul="Resep saya" ket="Takaran masakan Anda" onClick={resep} />
        <Baris gambar={<KotakIkon nama="pin" />} judul="Lokasi usaha" ket="Ubah alamat kirim" onClick={() => buka("lokasi")} />
        <Baris gambar={<KotakIkon nama="nota" />} judul="Pesanan" ket="Yang berjalan dan yang sudah selesai" onClick={() => buka("pesanan")} />
        <Link href="/tentang" className="md-baris">
          <KotakIkon nama="tanya" />
          <span>
            <b>Cara kerja PanenSelaras</b>
            <small>Panduan langkah demi langkah</small>
          </span>
          <Ikon nama="kanan" />
        </Link>
        {yakin ? (
          <section className="md-kartu tengah">
            <h2>Keluar dari akun ini?</h2>
            <div className="md-dua">
              <Tombol onClick={() => setYakin(false)}>Tidak jadi</Tombol>
              <Tombol gaya="merah" onClick={() => void portal.logout()}>Ya, keluar</Tombol>
            </div>
          </section>
        ) : (
          <Tombol gaya="merah" onClick={() => setYakin(true)}>
            <Ikon nama="keluar" /> Keluar dari akun
          </Tombol>
        )}
      </div>
    </div>
  );
}
