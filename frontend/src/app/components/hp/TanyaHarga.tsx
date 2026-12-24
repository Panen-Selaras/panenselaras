"use client";

// Menentukan harga satu bahan per layar, lalu memeriksa semuanya sekali sebelum dikirim.

import { useState, type ReactNode } from "react";
import { hargaSah, jangkauanHarga, kgTeks, PENDEK, besar, type HargaBahan } from "@/lib/kartu";
import { COMMODITIES, formatRupiah, type Commodity } from "@/lib/types";
import { Geser, Rangka, Tombol } from "./Dasar";

export type Harga = Partial<Record<Commodity, number>>;

export function TanyaHarga({
  bahan,
  konteks,
  posisi,
  info,
  tanyaAkhir,
  peringatan,
  tombolKirim,
  catatanAwal = "",
  kirim,
  kembali,
  busy,
  kecil,
}: {
  bahan: HargaBahan[];
  konteks?: ReactNode;
  posisi?: [number, number];
  info?: (h: HargaBahan) => ReactNode;
  tanyaAkhir: string;
  /** Pesan bila harga yang dipilih punya akibat, misalnya petani harus setuju lagi. */
  peringatan?: (harga: Harga) => string | undefined;
  tombolKirim: (harga: Harga) => string;
  catatanAwal?: string;
  kirim: (harga: Harga, catatan: string | undefined) => void;
  /** Kembali dari langkah pertama. */
  kembali?: () => void;
  busy: boolean;
  kecil?: ReactNode;
}) {
  const [langkah, setLangkah] = useState(0);
  const [harga, setHarga] = useState<Harga>(() => Object.fromEntries(bahan.map((h) => [h.commodity, h.awal])));
  const [catatan, setCatatan] = useState(catatanAwal);
  const h = bahan[langkah];

  if (h) {
    const nilai = harga[h.commodity] ?? NaN;
    const [min, maks] = jangkauanHarga(h.awal);
    return (
      <Rangka
        tanya={`${besar(PENDEK[h.commodity])}, harga berapa?`}
        konteks={konteks}
        bahan={[h.commodity]}
        posisi={posisi}
        kecil={kecil}
        tombol={
          <>
            {(langkah > 0 || kembali) && (
              <Tombol disabled={busy} onClick={() => (langkah > 0 ? setLangkah(langkah - 1) : kembali?.())}>
                Kembali
              </Tombol>
            )}
            <Tombol utama disabled={busy || !hargaSah(nilai)} onClick={() => setLangkah(langkah + 1)}>
              Lanjut
            </Tombol>
          </>
        }
      >
        {info?.(h)}
        <Geser
          label="Harga per kg"
          rp
          satuan="/kg"
          nilai={nilai}
          ubah={(n) => setHarga({ ...harga, [h.commodity]: n })}
          min={min}
          maks={maks}
          langkah={500}
          kunci={busy}
          kanan={hargaSah(nilai) ? formatRupiah(nilai * h.kg) : "Minimal Rp500"}
        />
      </Rangka>
    );
  }

  const awas = peringatan?.(harga);
  return (
    <Rangka
      tanya={tanyaAkhir}
      konteks={konteks}
      bahan={bahan.map((b) => b.commodity)}
      posisi={posisi}
      tombol={
        <>
          <Tombol disabled={busy} onClick={() => setLangkah(bahan.length - 1)}>
            Kembali
          </Tombol>
          <Tombol utama disabled={busy} onClick={() => kirim(harga, catatan.trim() || undefined)}>
            {busy ? "Mengirim…" : tombolKirim(harga)}
          </Tombol>
        </>
      }
    >
      <ul className="hp-baris">
        {bahan.map((b) => (
          <li key={b.commodity}>
            <span>
              {COMMODITIES[b.commodity].label} {kgTeks(b.kg)}
            </span>
            <b>{formatRupiah(harga[b.commodity] ?? 0)}/kg</b>
          </li>
        ))}
      </ul>
      {awas && <p className="hp-catatan">{awas}</p>}
      <label className="hp-isian">
        Catatan (boleh kosong)
        <textarea rows={2} maxLength={500} value={catatan} disabled={busy} onChange={(e) => setCatatan(e.target.value)} />
      </label>
    </Rangka>
  );
}
