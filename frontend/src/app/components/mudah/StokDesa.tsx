"use client";

// Stok seluruh petani dalam satu kelompok: per sayur, per petani, dan rincian tiap petani.

import { useState } from "react";
import { kgTeks } from "@/lib/kartu";
import { jumlah, kapanDiisi, stokGabungan, type BarisStok } from "@/lib/stok";
import { COMMODITY_KEYS, type Farmer, type Order } from "@/lib/types";
import { Wajah } from "./Bingkai";
import { angkaTeks, Fakta, Ikon, Info, Kepala, namaBahan, Saklar, Sayur, tanggalLengkap, wib } from "./Dasar";

/** Sayur dengan stok, dan bilah kecil untuk bagian yang sudah dipesan. */
export function BarisSayur({ baris }: { baris: BarisStok[] }) {
  return (
    <ul className="md-etalase">
      {baris.map((b) => (
        <li key={b.commodity} className={`md-kartu${b.kg ? "" : " kosong"}`}>
          <Sayur bahan={b.commodity} s={46} />
          <div className="md-isi-bilah">
            <p>
              <b>{namaBahan(b.commodity)}</b>
              <b>{b.kg ? kgTeks(b.kg) : "Habis"}</b>
            </p>
            {b.kg > 0 && (
              <>
                <span className="md-bilah" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (b.dipesan / b.kg) * 100)}%` }} />
                </span>
                <small>{b.dipesan ? `${kgTeks(b.dipesan)} sudah dipesan` : "Belum ada yang memesan"}</small>
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function TotalStok({ baris, judul }: { baris: BarisStok[]; judul: string }) {
  const { kg, dipesan } = jumlah(baris);
  return (
    <section className="md-ajak md-total-stok">
      <p>{judul}</p>
      <strong>{kgTeks(kg)}</strong>
      <div>
        <span>Sudah dipesan <b>{kgTeks(dipesan)}</b></span>
        <span>Belum dipesan <b>{kgTeks(kg - dipesan)}</b></span>
      </div>
    </section>
  );
}

function RinciPetani({ petani: f, orders, kembali }: { petani: Farmer; orders: Order[]; kembali: () => void }) {
  const baris = stokGabungan([f], orders);
  const { kg, dipesan } = jumlah(baris);
  const kapan = kapanDiisi(f.stockUpdatedAt);
  return (
    <div className="md-sempit">
      <Kepala judul={f.name} sub={f.village} kembali={kembali} />
      <div className="md-tumpuk">
        <section className="md-kartu">
          <div className="md-item md-jarak">
            <Wajah nama={f.name} s={56} />
            <span>
              <small>Stok sekarang</small>
              <strong>{kgTeks(kg)}</strong>
            </span>
          </div>
          <Fakta isi={[["Sudah dipesan", kgTeks(dipesan)], ["Belum dipesan", kgTeks(kg - dipesan)], ["Pembaruan stok", kapan.teks], ["Luas lahan", `${f.landHa.toLocaleString("id-ID")} hektare`]]} />
        </section>
        {f.readyForHarvest === false && <Info ikon="tanya">Petani ini menandai stoknya belum siap, jadi belum bisa dipesan.</Info>}
        {!kapan.hariIni && <Info ikon="jam">{kapan.teks}, jadi angkanya mungkin sudah berubah.</Info>}
        <h2>Stok tiap sayur</h2>
        <BarisSayur baris={baris.filter((b) => b.kg > 0 || !f.tanaman || f.tanaman.includes(b.commodity))} />
      </div>
    </div>
  );
}

export function StokDesa({ petani, orders, judul, pilih, setPilih, children }: { petani: Farmer[]; orders: Order[]; judul: string; pilih: string | null; setPilih: (id: string | null) => void; children?: React.ReactNode }) {
  const [cara, setCara] = useState<"sayur" | "petani">("sayur");
  const f = petani.find((x) => x.id === pilih);
  if (f) return <RinciPetani petani={f} orders={orders} kembali={() => setPilih(null)} />;
  const baris = stokGabungan(petani, orders);
  const belum = petani.filter((x) => !kapanDiisi(x.stockUpdatedAt).hariIni).length;
  const urut = [...petani].sort((a, b) => jumlah(stokGabungan([b], orders)).kg - jumlah(stokGabungan([a], orders)).kg);
  return (
    <>
      <Kepala judul={judul} sub={tanggalLengkap(wib())} />
      <div className="md-tumpuk">
        {children}
        <TotalStok baris={baris} judul={`Stok ${petani.length} petani`} />
        {belum > 0 && <Info ikon="jam">{belum} petani belum mengisi stok hari ini.</Info>}
        <Saklar label="Cara melihat stok" pilihan={[["sayur", "Per sayur"], ["petani", "Per petani"]]} nilai={cara} ubah={setCara} />
        <div className="md-hp">
          {cara === "sayur" ? (
            <BarisSayur baris={baris} />
          ) : (
            <div className="md-tumpuk">
              {urut.map((x) => {
                const n = jumlah(stokGabungan([x], orders));
                return (
                  <button key={x.id} type="button" className="md-baris" onClick={() => setPilih(x.id)}>
                    <Wajah nama={x.name} />
                    <span>
                      <b>{x.name}</b>
                      <small>{kgTeks(n.kg)}, {kgTeks(n.dipesan)} dipesan</small>
                      <small>{kapanDiisi(x.stockUpdatedAt).teks}</small>
                    </span>
                    <Ikon nama="kanan" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="md-desktop">
          {cara === "sayur" ? (
            <BarisSayur baris={baris} />
          ) : (
            <div className="md-kartu md-tabel">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Petani</th>
                    {COMMODITY_KEYS.map((c) => (
                      <th key={c} scope="col">
                        <Sayur bahan={c} s={36} />
                        {namaBahan(c)}
                      </th>
                    ))}
                    <th scope="col">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {urut.map((x) => {
                    const n = jumlah(stokGabungan([x], orders));
                    return (
                      <tr key={x.id}>
                        <th scope="row">
                          <button type="button" onClick={() => setPilih(x.id)}>
                            <b>{x.name}</b>
                            <small>{kapanDiisi(x.stockUpdatedAt).teks}</small>
                          </button>
                        </th>
                        {COMMODITY_KEYS.map((c) => (
                          <td key={c} className={x.stock[c] ? "" : "nol"}>{angkaTeks(x.stock[c] ?? 0)}</td>
                        ))}
                        <td><b>{angkaTeks(n.kg)}</b></td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  {([["Total", (b: BarisStok) => b.kg], ["Dipesan", (b: BarisStok) => b.dipesan], ["Sisa", (b: BarisStok) => b.kg - b.dipesan]] as const).map(([nama, ambil]) => (
                    <tr key={nama}>
                      <th scope="row">{nama}</th>
                      {COMMODITY_KEYS.map((c) => (
                        <td key={c}>{angkaTeks(ambil(baris.find((b) => b.commodity === c)!))}</td>
                      ))}
                      <td><b>{angkaTeks(baris.reduce((s, b) => s + ambil(b), 0))}</b></td>
                    </tr>
                  ))}
                </tfoot>
              </table>
              <small>Semua angka dalam kg. Ketuk nama petani untuk melihat rinciannya.</small>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
