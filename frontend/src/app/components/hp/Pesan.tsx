"use client";

// Memesan bahan: pilih bahan, geser jumlahnya, lalu periksa. Dipakai pembeli dan tamu.

import { useState } from "react";
import { besar, hargaSah, jangkauanHarga, kgSah, kgTeks, PENDEK } from "@/lib/kartu";
import { COMMODITIES, COMMODITY_KEYS, formatRupiah, type Commodity, type ScopedAppState } from "@/lib/types";
import type { ShoppingLine } from "../../pembeli/Belanja";
import { GambarBahan } from "../Panen";
import { BalokStok, Geser, Rangka, Tombol, warna } from "./Dasar";

type Kelompok = ScopedAppState["groupSupplySummary"][number];
export type ItemPesanan = { commodity: Commodity; totalKg: number; pricePerKg: number };
const BATAS = [30, 120, 360, 1440, 1];
const wib = (hari = 0) => new Date(Date.now() + 7 * 3600000 + hari * 86400000).toISOString().slice(0, 10);
const jumlahKg = (l: ShoppingLine[]) => l.reduce((s, x) => s + x.totalKg, 0);
const nilai = (l: ShoppingLine[]) => l.reduce((s, x) => s + x.totalKg * x.pricePerKg, 0);

/** Satu bahan: jumlah, kelompok acuan, dan harga acuan. groupId "" berarti pemasok bebas. */
function PilihJumlah({
  bahan,
  kelompok,
  baris,
  ubah,
  tutup,
}: {
  bahan: Commodity;
  kelompok: Kelompok[];
  baris: ShoppingLine[];
  ubah: (l: ShoppingLine[]) => void;
  tutup: () => void;
}) {
  const milik = baris.filter((l) => l.commodity === bahan);
  const [dari, setDari] = useState(milik[0]?.groupId ?? "");
  const stok = (id: string) =>
    id ? (kelompok.find((g) => g.groupId === id)?.stockByCommodity[bahan] ?? 0) : kelompok.reduce((s, g) => s + (g.stockByCommodity[bahan] ?? 0), 0);
  const [isi, setIsi] = useState<Record<string, number>>(() => Object.fromEntries(milik.map((l) => [l.groupId, l.totalKg])));
  const [harga, setHarga] = useState(milik[0]?.pricePerKg ?? COMMODITIES[bahan].defaultPrice);
  const [ubahHarga, setUbahHarga] = useState(false);
  const tersedia = stok(dari);
  const kg = isi[dari] ?? Math.max(1, Math.min(30, tersedia));
  const ada = milik.some((l) => l.groupId === dari);
  const sah = kgSah(kg, dari ? tersedia : undefined);

  if (ubahHarga) {
    const [min, maks] = jangkauanHarga(COMMODITIES[bahan].defaultPrice);
    // Server menerima harga pesanan per kelipatan Rp500.
    const bisa = hargaSah(harga) && harga % 500 === 0;
    return (
      <Rangka
        tanya={`Harga acuan ${PENDEK[bahan]}?`}
        bahan={[bahan]}
        tombol={
          <Tombol utama disabled={!bisa} onClick={() => setUbahHarga(false)}>
            Pakai harga ini
          </Tombol>
        }
      >
        <p>Harga akhir disepakati bersama ketua. Ongkir belum termasuk.</p>
        <Geser label="Harga acuan per kg" rp satuan="/kg" nilai={harga} ubah={setHarga} min={min} maks={maks} langkah={500} kanan={bisa ? undefined : "Kelipatan Rp500"} />
      </Rangka>
    );
  }
  return (
    <Rangka
      tanya={`Berapa kilo ${PENDEK[bahan]}?`}
      konteks={tersedia ? `Stok ${kgTeks(tersedia)}` : "Stok sedang kosong"}
      bahan={[bahan]}
      tombol={
        <>
          <Tombol
            onClick={() => {
              if (ada) ubah(baris.filter((l) => !(l.commodity === bahan && l.groupId === dari)));
              tutup();
            }}
          >
            {ada ? "Hapus" : "Kembali"}
          </Tombol>
          <Tombol
            utama
            disabled={!sah}
            onClick={() => {
              const baru = { commodity: bahan, groupId: dari, totalKg: kg, pricePerKg: harga };
              const lain = baris.filter((l) => !(l.commodity === bahan && l.groupId === dari));
              // Bahan yang sama selalu memakai satu harga acuan.
              ubah([...lain.map((l) => (l.commodity === bahan ? { ...l, pricePerKg: harga } : l)), baru]);
              tutup();
            }}
          >
            {sah ? `Masukkan ${kgTeks(kg)}` : "Masukkan"}
          </Tombol>
        </>
      }
      kecil={
        <button type="button" onClick={() => setUbahHarga(true)}>
          Ubah harga, {formatRupiah(harga)}/kg
        </button>
      }
    >
      <label className="hp-isian">
        Ambil dari
        <select value={dari} onChange={(e) => setDari(e.target.value)}>
          <option value="">Kelompok terdekat yang punya stok</option>
          {kelompok
            .filter((g) => (g.stockByCommodity[bahan] ?? 0) > 0 || g.groupId === dari)
            .map((g) => (
              <option key={g.groupId} value={g.groupId}>
                {g.groupName}, {kgTeks(g.stockByCommodity[bahan] ?? 0)}
              </option>
            ))}
        </select>
      </label>
      <Geser
        label={`Jumlah ${PENDEK[bahan]} dalam kg`}
        satuan="kg"
        nilai={kg}
        ubah={(n) => setIsi({ ...isi, [dari]: n })}
        min={1}
        maks={Math.max(2, tersedia)}
        kanan={sah ? formatRupiah(kg * harga) : dari ? `Isi 1 sampai ${tersedia}` : "Minimal 1 kg"}
      />
    </Rangka>
  );
}

export function PesanHP({
  kelompok,
  baris,
  ubah,
  busy = false,
  tujuan,
  kirim,
  masuk,
  asisten,
}: {
  kelompok: Kelompok[];
  baris: ShoppingLine[];
  ubah: (l: ShoppingLine[]) => void;
  busy?: boolean;
  tujuan?: string;
  kirim?: (items: ItemPesanan[], tanggal: string, menit: number) => Promise<boolean>;
  /** Tamu harus masuk dulu sebelum mengirim. */
  masuk?: () => void;
  asisten?: React.ReactNode;
}) {
  const [pilih, setPilih] = useState<Commodity | null>(null);
  const [periksa, setPeriksa] = useState(false);
  const [tanggal, setTanggal] = useState(() => wib(7));
  const [menit, setMenit] = useState(120);
  const namaKelompok = (id: string) => (id ? (kelompok.find((g) => g.groupId === id)?.groupName ?? "Kelompok tidak tersedia") : "Kelompok terdekat");
  const kurang = (l: ShoppingLine) => l.groupId !== "" && l.totalKg > (kelompok.find((g) => g.groupId === l.groupId)?.stockByCommodity[l.commodity] ?? 0);
  const ke = (aksi: () => void) => {
    aksi();
    window.scrollTo({ top: 0 });
  };

  if (pilih) return <PilihJumlah key={pilih} bahan={pilih} kelompok={kelompok} baris={baris} ubah={ubah} tutup={() => ke(() => setPilih(null))} />;

  if (periksa && baris.length) {
    const lewat = tanggal < wib();
    const salah = baris.some(kurang);
    const ajukan = async () => {
      const items = COMMODITY_KEYS.flatMap((commodity) => {
        const milik = baris.filter((l) => l.commodity === commodity);
        return milik.length ? [{ commodity, totalKg: jumlahKg(milik), pricePerKg: milik[0].pricePerKg }] : [];
      });
      if (await kirim?.(items, tanggal, menit)) {
        ubah([]);
        setPeriksa(false);
      }
    };
    return (
      <section className="hp-isi">
        <h1>{formatRupiah(nilai(baris))}</h1>
        <p>{kgTeks(jumlahKg(baris))}, belum termasuk ongkir. Harga akhir disepakati bersama ketua.</p>
        <ul className="hp-daftar">
          {baris.map((l) => (
            <li key={l.commodity + l.groupId}>
              <button type="button" style={warna(l.commodity)} disabled={busy} onClick={() => ke(() => setPilih(l.commodity))}>
                <GambarBahan commodity={l.commodity} />
                <span>
                  <b>
                    {kgTeks(l.totalKg)} {PENDEK[l.commodity]}
                  </b>
                  {kurang(l) ? "Stok kelompok ini tidak cukup, ubah jumlahnya" : namaKelompok(l.groupId)}
                </span>
                <span>Ubah</span>
              </button>
            </li>
          ))}
        </ul>
        {kirim && (
          <>
            <label className="hp-isian">
              Tanggal kirim
              <input type="date" min={wib()} value={tanggal} disabled={busy} onChange={(e) => setTanggal(e.target.value)} />
            </label>
            {lewat && <p role="alert">Pilih hari ini atau setelahnya.</p>}
            <label className="hp-isian">
              Batas menjawab tiap tahap
              <select value={menit} disabled={busy} onChange={(e) => setMenit(Number(e.target.value))}>
                {BATAS.map((m) => (
                  <option key={m} value={m}>
                    {m === 1 ? "1 menit (simulasi)" : m < 60 ? `${m} menit` : `${m / 60} jam`}
                  </option>
                ))}
              </select>
            </label>
            <p>Dikirim ke {tujuan}. Kelompok yang Anda pilih menjadi acuan stok, pemasoknya ditentukan otomatis.</p>
          </>
        )}
        <div className="hp-tombol lengket">
          <Tombol disabled={busy} onClick={() => ke(() => setPeriksa(false))}>
            Tambah
          </Tombol>
          {kirim ? (
            <Tombol utama disabled={busy || salah || lewat} onClick={() => void ajukan()}>
              {busy ? "Mengirim…" : "Kirim pesanan"}
            </Tombol>
          ) : (
            <Tombol utama disabled={salah} onClick={masuk}>
              Masuk untuk memesan
            </Tombol>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="hp-isi">
      <h1>Mau pesan apa?</h1>
      {masuk && <p>Stok di sini contoh. Masuk sebagai pembeli untuk melihat stok terkini.</p>}
      <ul className="hp-rak">
        {COMMODITY_KEYS.map((c) => {
          const kg = jumlahKg(baris.filter((l) => l.commodity === c));
          const stok = kelompok.reduce((s, g) => s + (g.stockByCommodity[c] ?? 0), 0);
          return (
            <li key={c}>
              <button type="button" style={warna(c)} className={kg ? "terisi" : ""} onClick={() => ke(() => setPilih(c))}>
                <GambarBahan commodity={c} />
                <b>{besar(PENDEK[c])}</b>
                <span>{kg ? `${kgTeks(kg)} dipesan` : `${formatRupiah(COMMODITIES[c].defaultPrice)}/kg`}</span>
                <span>{stok ? `Stok ${kgTeks(stok)}` : "Stok kosong"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {asisten}
      <h2>Kelompok tani</h2>
      {kelompok.map((g) => (
        <details key={g.groupId} className="hp-lipat">
          <summary>
            {g.groupName}
            <small>
              Ketua {g.leaderName}, {g.farmerCount} petani, {g.jarakKm.toLocaleString("id-ID")} km
            </small>
          </summary>
          <BalokStok stok={g.stockByCommodity} />
        </details>
      ))}
      {baris.length > 0 && (
        <div className="hp-tombol lengket">
          <Tombol utama onClick={() => ke(() => setPeriksa(true))}>
            Periksa {kgTeks(jumlahKg(baris))}, {formatRupiah(nilai(baris))}
          </Tombol>
        </div>
      )}
    </section>
  );
}
