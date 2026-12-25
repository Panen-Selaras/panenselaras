"use client";

// Memilih sayur, memeriksa, lalu mengirim pesanan. Dipakai pembeli dan pengunjung yang belum masuk.

import { useState } from "react";
import { hargaSah, kgSah, kgTeks } from "@/lib/kartu";
import { COMMODITIES, COMMODITY_KEYS, formatRupiah, type Commodity, type ScopedAppState } from "@/lib/types";
import type { Belanjaan } from "../../pembeli/guestCart";
import { Lembar } from "./Bingkai";
import { AturAngka, Fakta, Galat, Ikon, Info, Kepala, namaBahan, Sayur, tanggalLengkap, Tombol, wib, type Portal } from "./Dasar";

const BATAS = [30, 120, 360, 1440, 1];
const LANGKAH_KG = 5;
export const nilaiBelanja = (isi: Belanjaan[]) => isi.reduce((n, x) => n + x.totalKg * x.pricePerKg, 0);
const beratBelanja = (isi: Belanjaan[]) => isi.reduce((n, x) => n + x.totalKg, 0);
type Ubah = (isi: Belanjaan[]) => void;
const ganti = (isi: Belanjaan[], baru: Belanjaan) =>
  isi.some((x) => x.commodity === baru.commodity) ? isi.map((x) => (x.commodity === baru.commodity ? baru : x)) : [...isi, baru];

function UbahSayur({ awal, stok, ada, simpan, hapus, tutup }: { awal: Belanjaan; stok: number; ada: boolean; simpan: (x: Belanjaan) => void; hapus: () => void; tutup: () => void }) {
  const [kg, setKg] = useState(awal.totalKg);
  const [harga, setHarga] = useState(awal.pricePerKg);
  // Server menerima harga pesanan per kelipatan Rp500.
  const hargaBisa = hargaSah(harga) && harga % 500 === 0;
  const nama = namaBahan(awal.commodity);
  return (
    <Lembar judul={nama} tutup={tutup}>
      <div className="md-item">
        <Sayur bahan={awal.commodity} />
        <span>
          {formatRupiah(awal.pricePerKg)} per kg
          <small>Ada {kgTeks(stok)}</small>
        </span>
      </div>
      <AturAngka label={`berat ${nama.toLowerCase()}`} satuan="kg" nilai={kg} ubah={setKg} />
      <p className="md-ket tengah">Ketuk angkanya untuk mengetik</p>
      <div className="md-cepat">
        {[10, 50, 100].map((n) => (
          <Tombol key={n} gaya="muda" onClick={() => setKg((kg || 0) + n)}>+{n}</Tombol>
        ))}
      </div>
      {kg > stok && <Info ikon="tanya">Stok baru ada {kgTeks(stok)}. Kekurangannya ditanyakan dulu kepada Anda.</Info>}
      <details className="md-lipat">
        <summary>Ubah harga yang Anda harapkan</summary>
        <AturAngka label="harga per kg" rp langkah={500} min={500} nilai={harga} ubah={setHarga} />
        {!hargaBisa && <small>Isi kelipatan Rp500, misalnya {formatRupiah(COMMODITIES[awal.commodity].defaultPrice)}.</small>}
      </details>
      <Tombol gaya="hijau" disabled={!kgSah(kg) || !hargaBisa} onClick={() => simpan({ ...awal, totalKg: kg, pricePerKg: harga })}>
        {kgSah(kg) && hargaBisa ? `Simpan, ${formatRupiah(kg * harga)}` : "Simpan"}
      </Tombol>
      {ada ? <Tombol gaya="merah" onClick={hapus}>Hapus dari belanjaan</Tombol> : <Tombol onClick={tutup}>Kembali</Tombol>}
    </Lembar>
  );
}

export function Belanja({ kelompok, isi, ubah, lanjut, tamu }: { kelompok: ScopedAppState["groupSupplySummary"]; isi: Belanjaan[]; ubah: Ubah; lanjut: () => void; tamu?: boolean }) {
  const [buka, setBuka] = useState<Commodity | null>(null);
  const stok = (c: Commodity) => kelompok.reduce((n, g) => n + (g.stockByCommodity[c] ?? 0), 0);
  const urut = [...COMMODITY_KEYS].sort((a, b) => Number(stok(b) > 0) - Number(stok(a) > 0));
  const milik = (c: Commodity) => isi.find((x) => x.commodity === c);
  const buang = (c: Commodity) => ubah(isi.filter((x) => x.commodity !== c));
  const baru = (c: Commodity): Belanjaan => ({ commodity: c, totalKg: Math.max(1, Math.min(10, stok(c))), pricePerKg: COMMODITIES[c].defaultPrice });
  return (
    <>
      <Kepala judul="Belanja" sub={tamu ? "Stok contoh. Masuk untuk melihat stok hari ini." : "Stok desa hari ini"} />
      <div className="md-belanja">
        <ul className="md-etalase">
          {urut.map((c) => {
            const x = milik(c);
            const ada = stok(c);
            const nama = namaBahan(c);
            return (
              <li key={c} className={`md-kartu${ada ? "" : " kosong"}`}>
                <Sayur bahan={c} s={52} />
                <span>
                  <b>{nama}</b>
                  <small>{formatRupiah(x?.pricePerKg ?? COMMODITIES[c].defaultPrice)}</small>
                  <small>{ada ? `Ada ${kgTeks(ada)}` : "Stok habis"}</small>
                </span>
                {x ? (
                  <div className="md-geser">
                    <button type="button" aria-label={`Kurangi ${nama}`} onClick={() => (x.totalKg > LANGKAH_KG ? ubah(ganti(isi, { ...x, totalKg: x.totalKg - LANGKAH_KG })) : buang(c))}>
                      <Ikon nama="kurang" tebal={2.6} />
                    </button>
                    <button type="button" className="angka" aria-label={`${nama} ${x.totalKg} kg, ubah`} onClick={() => setBuka(c)}>
                      <b>{x.totalKg.toLocaleString("id-ID")}</b> kg
                    </button>
                    <button type="button" className="tambah" aria-label={`Tambah ${nama}`} onClick={() => ubah(ganti(isi, { ...x, totalKg: x.totalKg + LANGKAH_KG }))}>
                      <Ikon nama="tambah" tebal={2.6} />
                    </button>
                  </div>
                ) : (
                  ada > 0 && (
                    <Tombol gaya="muda" aria-label={`Tambah ${nama}`} onClick={() => ubah([...isi, baru(c)])}>Tambah</Tombol>
                  )
                )}
              </li>
            );
          })}
        </ul>
        <aside className={`md-bawah${isi.length ? "" : " md-hanya-panel"}`}>
          <h2 className="md-hanya-panel">Belanjaan Anda</h2>
          {isi.length ? (
            <>
              <ul className="md-takaran md-hanya-panel">
                {isi.map((x) => (
                  <li key={x.commodity}>
                    <span>{namaBahan(x.commodity)}</span>
                    <b>{kgTeks(x.totalKg)}</b>
                  </li>
                ))}
              </ul>
              <div className="md-ringkas">
                <p>
                  <small>{isi.length} sayur, {kgTeks(beratBelanja(isi))}</small>
                  <b>{formatRupiah(nilaiBelanja(isi))}</b>
                </p>
                <Tombol gaya="kuning" onClick={lanjut}>{tamu ? "Masuk untuk memesan" : "Lanjut"}</Tombol>
              </div>
            </>
          ) : (
            <p className="md-ket">Belum ada. Ketuk Tambah pada sayur yang Anda butuhkan.</p>
          )}
        </aside>
      </div>
      {buka && (
        <UbahSayur
          key={buka}
          awal={milik(buka) ?? baru(buka)}
          ada={Boolean(milik(buka))}
          stok={stok(buka)}
          tutup={() => setBuka(null)}
          hapus={() => {
            buang(buka);
            setBuka(null);
          }}
          simpan={(x) => {
            ubah(ganti(isi, x));
            setBuka(null);
          }}
        />
      )}
    </>
  );
}

export function PeriksaPesanan({ portal, state, isi, kembali, lokasi, terkirim }: { portal: Portal; state: ScopedAppState; isi: Belanjaan[]; kembali: () => void; lokasi: () => void; terkirim: () => void }) {
  const [tanggal, setTanggal] = useState(() => wib(3));
  const [lain, setLain] = useState(false);
  const [menit, setMenit] = useState(120);
  const [gagal, setGagal] = useState(false);
  const stok = (c: Commodity) => state.groupSupplySummary.reduce((n, g) => n + (g.stockByCommodity[c] ?? 0), 0);
  const kurang = isi.filter((x) => x.totalKg > stok(x.commodity));
  const sah = isi.length > 0 && tanggal >= wib();
  async function kirim() {
    setGagal(false);
    if (await portal.act({ type: "createOrder", items: isi, deliveryDate: tanggal, responseWindowMinutes: menit }, "Pesanan terkirim.")) terkirim();
    else setGagal(true);
  }
  return (
    <div className="md-sempit">
      <Kepala judul="Periksa pesanan" kembali={kembali} />
      <div className="md-tumpuk">
        <section className="md-kartu">
          {isi.map((x) => (
            <div key={x.commodity} className="md-item md-jarak">
              <Sayur bahan={x.commodity} s={42} />
              <span>
                <b>{namaBahan(x.commodity)}</b>
                <small>{kgTeks(x.totalKg)} x {formatRupiah(x.pricePerKg)}</small>
              </span>
              <b>{formatRupiah(x.totalKg * x.pricePerKg)}</b>
            </div>
          ))}
          <p className="md-total">
            <span>Perkiraan</span>
            <span>{formatRupiah(nilaiBelanja(isi))}</span>
          </p>
        </section>
        {kurang.length > 0 && <Info ikon="tanya">Stok {kurang.map((x) => namaBahan(x.commodity).toLowerCase()).join(", ")} belum cukup. Anda akan ditanya dulu sebelum pesanan dilanjutkan.</Info>}
        <h2>Kapan dikirim?</h2>
        <div className="md-hari" role="group" aria-label="Tanggal kirim">
          {[1, 2, 3].map((n) => {
            const t = wib(n);
            const [hari, tgl] = tanggalLengkap(t).split(", ");
            return (
              <button key={t} type="button" className="md-pilih" aria-pressed={!lain && tanggal === t} onClick={() => { setLain(false); setTanggal(t); }}>
                <b>{n === 1 ? "Besok" : hari}</b>
                <small>{tgl.split(" ").map((s, i) => (i ? s.slice(0, 3) : s)).join(" ")}</small>
              </button>
            );
          })}
        </div>
        {lain ? (
          <label className="md-isian">
            <b>Tanggal kirim</b>
            <input type="date" min={wib()} value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </label>
        ) : (
          <Tombol onClick={() => setLain(true)}>Pilih tanggal lain</Tombol>
        )}
        {tanggal < wib() && <Galat>Pilih hari ini atau setelahnya.</Galat>}
        <h2>Dikirim ke</h2>
        <button type="button" className="md-baris" onClick={lokasi}>
          <span className="md-kotak"><Ikon nama="pin" s={26} tebal={2} /></span>
          <span>
            <b>{state.buyer.name}</b>
            <small>{state.buyer.address}</small>
          </span>
          <Ikon nama="ubah" tebal={2} />
        </button>
        <details className="md-lipat">
          <summary>Batas waktu menjawab</summary>
          <label className="md-isian">
            <b>Ketua dan petani menjawab paling lama</b>
            <select value={menit} onChange={(e) => setMenit(Number(e.target.value))}>
              {BATAS.map((m) => (
                <option key={m} value={m}>{m === 1 ? "1 menit, untuk simulasi" : m < 60 ? `${m} menit` : `${m / 60} jam`}</option>
              ))}
            </select>
          </label>
        </details>
        <Fakta isi={[["Dari", "Kelompok tani terdekat"], ["Ongkos kirim", "Belum termasuk"]]} />
      </div>
      <div className="md-bawah">
        <p className="tengah">Harga pasti ditentukan ketua kelompok</p>
        {gagal && <Galat>{portal.toast?.error ? portal.toast.text : "Pesanan belum terkirim. Coba lagi."}</Galat>}
        <Tombol gaya="kuning" disabled={portal.busy || !sah} onClick={() => void kirim()}>{portal.busy ? "Mengirim…" : "Kirim pesanan"}</Tombol>
      </div>
    </div>
  );
}
