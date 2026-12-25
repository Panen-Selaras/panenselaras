"use client";

// Portal pembeli: beranda, asisten, belanja, pesanan, resep, dan profil.

import { useEffect, useState, type ReactNode } from "react";
import { susunKartu } from "@/lib/kartu";
import { COMMODITY_KEYS, isOrderHistory, type ScopedAppState } from "@/lib/types";
import { readGuestCart, saveGuestCart, type Belanjaan } from "../../pembeli/guestCart";
import { Asisten } from "./Asisten";
import { Belanja, PeriksaPesanan } from "./Belanja";
import { Bingkai, Kabar, Profil, Salam } from "./Bingkai";
import { angkaTeks, Baris, Dapur, KotakIkon, namaBahan, Sayur, Selesai, tanggalLengkap, Tombol, wib, type Portal } from "./Dasar";
import { Batalkan, perluPesanan } from "./Jawab";
import { Lokasi } from "./Lokasi";
import { BarisPesanan, Pesanan } from "./Pesanan";
import { Resep } from "./Resep";

type Layar =
  | { nama: "beranda" | "belanja" | "periksa" | "terkirim" | "pesanan" | "profil" | "kabar" }
  | { nama: "asisten"; teks?: string }
  | { nama: "resep"; menu?: string }
  | { nama: "lokasi"; dari: "profil" | "periksa" };

export function PembeliMudah({ portal, state }: { portal: Portal; state: ScopedAppState }) {
  const [layar, setLayar] = useState<Layar>({ nama: "beranda" });
  const [pilih, setPilih] = useState<string | null>(null);
  const [isiBelanja, setIsiBelanja] = useState<Belanjaan[]>([]);
  const ke = (l: Layar, id: string | null = null) => {
    setLayar(l);
    setPilih(id);
    window.scrollTo({ top: 0 });
  };
  // Belanjaan yang disusun sebelum masuk ikut terbawa.
  useEffect(() => {
    const bawaan = readGuestCart();
    if (!bawaan.length) return;
    setIsiBelanja(bawaan);
    setLayar({ nama: "belanja" });
    saveGuestCart([]);
  }, []);
  const beranda = () => ke({ nama: "beranda" });
  const pesanan = (id: string | null = null) => ke({ nama: "pesanan" }, id);
  const terbaru = state.orders.reduce<(typeof state.orders)[number] | undefined>((a, o) => (!a || o.createdAt > a.createdAt ? o : a), undefined);

  let isi: ReactNode;
  if (layar.nama === "asisten") {
    isi = (
      <Asisten
        portal={portal}
        akun={state.user.id}
        awal={layar.teks}
        kembali={beranda}
        bukaBelanja={() => ke({ nama: "belanja" })}
        bukaPesanan={() => pesanan()}
        isiResep={(nama) => ke({ nama: "resep", menu: nama })}
      />
    );
  } else if (layar.nama === "resep") {
    isi = <Resep portal={portal} resep={state.recipes ?? []} awalNama={layar.menu} kembali={() => ke({ nama: "profil" })} pesan={(teks) => ke({ nama: "asisten", teks })} />;
  } else if (layar.nama === "belanja") {
    isi = <Belanja kelompok={state.groupSupplySummary} isi={isiBelanja} ubah={setIsiBelanja} lanjut={() => ke({ nama: "periksa" })} />;
  } else if (layar.nama === "periksa") {
    isi = (
      <PeriksaPesanan
        portal={portal}
        state={state}
        isi={isiBelanja}
        kembali={() => ke({ nama: "belanja" })}
        lokasi={() => ke({ nama: "lokasi", dari: "periksa" })}
        terkirim={() => {
          setIsiBelanja([]);
          portal.setToast(null);
          ke({ nama: "terkirim" });
        }}
      />
    );
  } else if (layar.nama === "terkirim") {
    isi = (
      <Selesai judul="Pesanan terkirim" ket={terbaru ? `Dikirim ${tanggalLengkap(terbaru.deliveryDate.slice(0, 10))}` : ""} lanjut={["Ketua kelompok menerima pesanan", "Petani menjawab sanggup berapa", "Anda menyetujui harganya"]}>
        <Tombol gaya="hijau" onClick={() => pesanan(terbaru?.id ?? null)}>Lihat pesanan</Tombol>
        {terbaru?.status === "menunggu-persetujuan-ketua" && (
          <Batalkan
            portal={portal}
            kirim={async () => {
              if (await portal.act({ type: "cancelPending", orderId: terbaru.id }, "Pesanan dibatalkan.")) beranda();
            }}
          />
        )}
      </Selesai>
    );
  } else if (layar.nama === "pesanan") {
    isi = <Pesanan state={state} portal={portal} pilih={pilih} setPilih={pesanan} kosong="Belum ada pesanan. Mulai dari Belanja atau tulis kebutuhan Anda di beranda." />;
  } else if (layar.nama === "lokasi") {
    const kembali = () => ke({ nama: layar.dari });
    isi = <Lokasi portal={portal} judul="Lokasi usaha" label="Alamat kirim" awal={{ lat: state.buyer.lat, lng: state.buyer.lng, label: state.buyer.address }} kembali={kembali} />;
  } else if (layar.nama === "profil") {
    isi = (
      <Profil portal={portal} state={state} gambar={<Dapur s={76} />} nama={state.buyer.name} peran="Pembeli">
        <Baris gambar={<KotakIkon nama="buku" />} judul="Resep saya" ket="Takaran masakan Anda" onClick={() => ke({ nama: "resep" })} />
        <Baris gambar={<KotakIkon nama="pin" />} judul="Lokasi usaha" ket={state.buyer.address} onClick={() => ke({ nama: "lokasi", dari: "profil" })} />
      </Profil>
    );
  } else if (layar.nama === "kabar") {
    isi = <Kabar state={state} kembali={beranda} />;
  } else {
    isi = <Beranda state={state} asisten={() => ke({ nama: "asisten" })} kabar={() => ke({ nama: "kabar" })} belanja={() => ke({ nama: "belanja" })} pesanan={pesanan} />;
  }
  return (
    <Bingkai
      portal={portal}
      penuh={["asisten", "resep", "periksa", "lokasi"].includes(layar.nama)}
      menu={[
        { nama: "Beranda", ikon: "rumah", aktif: ["beranda", "asisten", "kabar"].includes(layar.nama), aksi: beranda },
        { nama: "Belanja", ikon: "keranjang", aktif: ["belanja", "periksa"].includes(layar.nama), aksi: () => ke({ nama: "belanja" }) },
        { nama: "Pesanan", ikon: "nota", aktif: ["pesanan", "terkirim"].includes(layar.nama), aksi: () => pesanan() },
        { nama: "Profil", ikon: "orang", aktif: ["profil", "resep", "lokasi"].includes(layar.nama), aksi: () => ke({ nama: "profil" }) },
      ]}
    >
      {isi}
    </Bingkai>
  );
}

function Beranda({ state, asisten, kabar, belanja, pesanan }: { state: ScopedAppState; asisten: () => void; kabar: () => void; belanja: () => void; pesanan: (id?: string | null) => void }) {
  const perlu = susunKartu(state).filter(perluPesanan);
  const idPerlu = new Set(perlu.map((k) => k.orderId));
  const berjalan = state.orders.filter((o) => !isOrderHistory(o)).sort((a, b) => Number(idPerlu.has(b.id)) - Number(idPerlu.has(a.id)));
  const stok = COMMODITY_KEYS.map((c) => ({ c, kg: state.groupSupplySummary.reduce((n, g) => n + (g.stockByCommodity[c] ?? 0), 0) }));
  return (
    <>
      <Salam gambar={<Dapur />} nama={state.buyer.name} kabar={kabar} />
      <div className="md-beranda">
        <div className="md-tumpuk">
          <section className="md-ajak">
            <h2>Mau masak apa?</h2>
            <p>Tulis saja. Asisten yang menghitung bahan dan mengecek stok desa.</p>
            <Tombol gaya="kuning" onClick={asisten}>Tulis kebutuhan</Tombol>
          </section>
          {perlu.length > 0 && <Baris gambar={<KotakIkon nama="tanya" />} judul={`${perlu.length} hal menunggu jawaban Anda`} ket="Buka untuk menjawab" onClick={() => pesanan(perlu[0].orderId)} />}
          <Baris gambar={<KotakIkon nama="keranjang" />} judul="Pilih bahan sendiri" ket="Belanja seperti biasa" onClick={belanja} />
        </div>
        <div>
          <h2>Pesanan berjalan</h2>
          <div className="md-tumpuk">
            {berjalan.length === 0 && <p className="md-ket">Belum ada pesanan berjalan.</p>}
            {berjalan.slice(0, 3).map((o) => (
              <BarisPesanan key={o.id} order={o} state={state} perlu={idPerlu.has(o.id)} onClick={() => pesanan(o.id)} />
            ))}
            {berjalan.length > 3 && <Tombol onClick={() => pesanan()}>Lihat semua, {berjalan.length} pesanan</Tombol>}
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
