"use client";

// Portal ketua kelompok: keputusan yang menunggu, pesanan, dan stok seluruh desa.

import { useState, type ReactNode } from "react";
import { kgTeks, susunKartu, type Kartu } from "@/lib/kartu";
import { batasJawab, jumlah, kapanDiisi, stokGabungan } from "@/lib/stok";
import { COMMODITIES, isOrderHistory, type ScopedAppState } from "@/lib/types";
import { Bingkai, Kabar, namaOrang, Profil, Salam, Wajah } from "./Bingkai";
import { Baris, Ikon, KotakIkon, Sayur, Tombol, type Portal } from "./Dasar";
import { perluPesanan } from "./Jawab";
import { BarisPesanan, Pesanan } from "./Pesanan";
import { StokDesa } from "./StokDesa";

type Layar = "beranda" | "pesanan" | "stok" | "profil" | "kabar";

const AJAKAN: Partial<Record<Kartu["jenis"], [string, string]>> = {
  terima: ["Pesanan baru", "Lihat dan jawab"],
  harga: ["Semua petani sudah menjawab", "Isi harga"],
  jemput: ["Kontrak sudah terbit", "Atur penjemputan"],
  berangkat: ["Panen sedang dijemput", "Atur pengiriman"],
};

export function KetuaMudah({ portal, state }: { portal: Portal; state: ScopedAppState }) {
  const [layar, setLayar] = useState<Layar>("beranda");
  const [pilih, setPilih] = useState<string | null>(null);
  const ke = (l: Layar, id: string | null = null) => {
    setLayar(l);
    setPilih(id);
    window.scrollTo({ top: 0 });
  };
  const nama = namaOrang(state.user.name);
  const kelompok = state.groups.find((g) => g.id === state.user.groupId);
  const petani = state.farmers.filter((f) => f.groupId === state.user.groupId);
  const kartu = susunKartu(state).filter(perluPesanan);

  let isi: ReactNode;
  if (layar === "pesanan") isi = <Pesanan state={state} portal={portal} pilih={pilih} setPilih={(id) => ke("pesanan", id)} />;
  else if (layar === "stok") isi = <StokDesa petani={petani} orders={state.orders} judul="Stok desa" pilih={pilih} setPilih={(id) => ke("stok", id)} />;
  else if (layar === "kabar") isi = <Kabar state={state} kembali={() => ke("beranda")} />;
  else if (layar === "profil") {
    isi = (
      <Profil portal={portal} state={state} gambar={<Wajah nama={nama} s={76} />} nama={nama} peran="Ketua kelompok">
        <Baris gambar={<KotakIkon nama="kelompok" />} judul={kelompok?.name ?? "Kelompok tani"} ket={`${petani.length} petani`} onClick={() => ke("stok")} />
      </Profil>
    );
  } else {
    const stok = jumlah(stokGabungan(petani, state.orders));
    const belum = petani.filter((f) => !kapanDiisi(f.stockUpdatedAt).hariIni).length;
    const jalan = state.orders.filter((o) => !isOrderHistory(o) && !kartu.some((k) => k.orderId === o.id));
    isi = (
      <>
        <Salam gambar={<Wajah nama={nama} />} nama={nama} kabar={() => ke("kabar")} />
        <div className="md-beranda">
          <div>
            <h2>{kartu.length ? `${kartu.length} hal perlu Anda putuskan` : "Tidak ada yang menunggu"}</h2>
            <div className="md-tumpuk">
              {kartu.length === 0 && (
                <section className="md-kartu tengah">
                  <Ikon nama="cek" s={34} tebal={2.6} />
                  <b>Semua sudah diputuskan</b>
                  <p className="md-ket">Pesanan baru akan muncul di sini.</p>
                </section>
              )}
              {kartu.map((k) => {
                const o = state.orders.find((x) => x.id === k.orderId);
                const [judul, tombol] = AJAKAN[k.jenis] ?? ["", "Lihat"];
                return (
                  <section key={k.id} className="md-kartu md-tumpuk">
                    <div className="md-item">
                      <Sayur bahan={k.bahan[0]} s={56} />
                      <span>
                        {judul}
                        <strong>
                          {k.bahan.length === 1 ? `${kgTeks(o?.totalKg ?? 0)} ${COMMODITIES[k.bahan[0]].label.toLowerCase()}` : `${kgTeks(o?.totalKg ?? 0)}, ${k.bahan.length} sayur`}
                        </strong>
                        <small>{k.konteks}</small>
                      </span>
                    </div>
                    {k.batas && (
                      <p className="md-aman">
                        <Ikon nama="jam" tebal={2} /> Jawab sebelum {batasJawab(k.batas)}
                      </p>
                    )}
                    <Tombol gaya="hijau" onClick={() => ke("pesanan", k.orderId)}>{tombol}</Tombol>
                  </section>
                );
              })}
            </div>
          </div>
          <div>
            <h2>Stok desa hari ini</h2>
            <div className="md-tumpuk">
              <button type="button" className="md-ajak md-ketuk" onClick={() => ke("stok")}>
                <span>
                  Total {petani.length} petani
                  <strong>{kgTeks(stok.kg)}</strong>
                  {kgTeks(stok.kg - stok.dipesan)} belum dipesan
                </span>
                <Ikon nama="kanan" />
              </button>
              {belum > 0 && <Baris gambar={<KotakIkon nama="jam" />} judul={`${belum} petani belum mengisi stok`} ket="Lihat siapa saja" onClick={() => ke("stok")} />}
            </div>
            <h2>Sedang berjalan</h2>
            <div className="md-tumpuk">
              {jalan.length === 0 && <p className="md-ket">Belum ada pesanan lain yang berjalan.</p>}
              {jalan.slice(0, 3).map((o) => (
                <BarisPesanan key={o.id} order={o} state={state} onClick={() => ke("pesanan", o.id)} />
              ))}
              {jalan.length > 3 && <Tombol onClick={() => ke("pesanan")}>Lihat semua, {jalan.length} pesanan</Tombol>}
            </div>
          </div>
        </div>
      </>
    );
  }
  return (
    <Bingkai
      portal={portal}
      menu={[
        { nama: "Beranda", ikon: "rumah", aktif: ["beranda", "kabar"].includes(layar), aksi: () => ke("beranda") },
        { nama: "Pesanan", ikon: "nota", aktif: layar === "pesanan", aksi: () => ke("pesanan") },
        { nama: "Stok", ikon: "kotak", aktif: layar === "stok", aksi: () => ke("stok") },
        { nama: "Profil", ikon: "orang", aktif: layar === "profil", aksi: () => ke("profil") },
      ]}
    >
      {isi}
    </Bingkai>
  );
}
