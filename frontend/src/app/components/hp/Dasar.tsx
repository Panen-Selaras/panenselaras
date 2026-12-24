"use client";

// Bagian kecil yang dipakai semua layar HP: warna, gambar, geseran angka, dan rangka kartu.

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { kgTeks } from "@/lib/kartu";
import { COMMODITIES, COMMODITY_KEYS, type Commodity } from "@/lib/types";
import { WARNA } from "@/lib/warna";
import type { usePortalState } from "../PortalShared";
import { GambarBahan } from "../Panen";

export type Portal = ReturnType<typeof usePortalState>;
export type Act = Portal["act"];

export const warna = (c: Commodity) => ({ "--w": WARNA[c][0], "--t": WARNA[c][1] }) as CSSProperties;

export function Tombol({
  utama,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { utama?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={`hp-btn${utama ? " utama" : ""}`} {...rest}>
      {children}
    </button>
  );
}

/** Satu lajur berwarna per bahan. */
export function Lajur({ bahan }: { bahan: Commodity[] }) {
  return (
    <div className="hp-lajur" aria-hidden="true">
      {bahan.slice(0, 4).map((c) => (
        <span key={c} style={warna(c)}>
          <GambarBahan commodity={c} />
        </span>
      ))}
    </div>
  );
}

/** Angka besar yang bisa diketik, dengan geseran di bawahnya. Kosong disimpan sebagai NaN. */
export function Geser({
  label,
  nilai,
  ubah,
  min,
  maks,
  langkah = 1,
  rp = false,
  satuan,
  kanan,
  kunci,
}: {
  label: string;
  nilai: number;
  ubah: (n: number) => void;
  min: number;
  maks: number;
  langkah?: number;
  rp?: boolean;
  satuan: string;
  kanan?: ReactNode;
  kunci?: boolean;
}) {
  const teks = Number.isFinite(nilai) ? nilai.toLocaleString("id-ID") : "";
  const posisi = Math.min(maks, Math.max(min, Number.isFinite(nilai) ? nilai : min));
  return (
    <div className="hp-geser">
      <div className="hp-angka">
        <label>
          {rp && <span>Rp</span>}
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-label={label}
            value={teks}
            disabled={kunci}
            style={{ width: `${Math.max(teks.length, 1) + 0.6}ch` }}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const angka = e.target.value.replace(/\D/g, "").slice(0, 9);
              ubah(angka ? Number(angka) : NaN);
            }}
          />
          <span>{satuan}</span>
        </label>
        {kanan && <span aria-live="polite">{kanan}</span>}
      </div>
      {maks > min && (
        <input
          type="range"
          aria-label={`Geser ${label.toLowerCase()}`}
          aria-valuetext={`${rp ? "Rp" : ""}${teks} ${satuan}`}
          min={min}
          max={maks}
          step={langkah}
          value={posisi}
          disabled={kunci}
          onChange={(e) => ubah(Number(e.target.value))}
        />
      )}
    </div>
  );
}

/** Sisa waktu menjawab, dalam kata-kata. */
export function SisaWaktu({ batas }: { batas: string }) {
  const [kini, setKini] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setKini(Date.now()), 10000);
    return () => clearInterval(id);
  }, []);
  const menit = Math.floor((Date.parse(batas) - kini) / 60000);
  if (!Number.isFinite(menit)) return null;
  const hari = Math.floor(menit / 1440);
  const jam = Math.floor((menit % 1440) / 60);
  const teks =
    menit < 0
      ? "Waktu habis"
      : menit === 0
        ? "Sisa kurang dari 1 menit"
        : `Sisa ${[hari && `${hari} hari`, jam && `${jam} jam`, !hari && menit % 60 && `${menit % 60} menit`].filter(Boolean).join(" ")}`;
  return <p className="hp-sisa">{teks}</p>;
}

/** Satu layar penuh berisi satu pertanyaan. */
export function Rangka({
  tanya,
  konteks,
  bahan,
  posisi,
  batas,
  kecil,
  tombol,
  children,
}: {
  tanya: string;
  konteks?: ReactNode;
  bahan: Commodity[];
  /** [ke berapa, dari berapa] */
  posisi?: [number, number];
  batas?: string;
  kecil?: ReactNode;
  tombol: ReactNode;
  children?: ReactNode;
}) {
  const judul = useRef<HTMLHeadingElement | null>(null);
  const pertama = useRef(true);
  useEffect(() => {
    // Pertanyaan baru dibacakan pembaca layar, tetapi halaman yang baru dibuka tidak merebut fokus.
    if (pertama.current) pertama.current = false;
    else judul.current?.focus({ preventScroll: true });
  }, [tanya]);
  return (
    <article className="hp-kartu" style={warna(bahan[0] ?? "bayam")}>
      {posisi && posisi[1] > 1 && (
        <div className="hp-titik" role="img" aria-label={`Kartu ${posisi[0]} dari ${posisi[1]}`}>
          {Array.from({ length: Math.min(posisi[1], 8) }, (_, i) => (
            <i key={i} className={i < posisi[0] ? "isi" : ""} />
          ))}
        </div>
      )}
      {konteks && <p className="hp-konteks">{konteks}</p>}
      {batas && <SisaWaktu batas={batas} />}
      <h1 ref={judul} tabIndex={-1} className={tanya.length > 24 ? "panjang" : ""}>
        {tanya}
      </h1>
      <Lajur bahan={bahan} />
      {children}
      <div className="hp-tombol">{tombol}</div>
      {kecil && <div className="hp-kecil">{kecil}</div>}
    </article>
  );
}

export function PilihBahan({ pilih, ubah }: { pilih: Commodity; ubah: (c: Commodity) => void }) {
  return (
    <div className="hp-pilih-bahan" role="group" aria-label="Pilih bahan">
      {COMMODITY_KEYS.map((c) => (
        <button key={c} type="button" aria-pressed={pilih === c} style={warna(c)} onClick={() => ubah(c)}>
          <GambarBahan commodity={c} />
          {COMMODITIES[c].label}
        </button>
      ))}
    </div>
  );
}

/** Stok sebagai balok berwarna, dari yang terbanyak. */
export function BalokStok({ stok }: { stok: Partial<Record<Commodity, number>> }) {
  const isi = COMMODITY_KEYS.map((c) => [c, stok[c] ?? 0] as const).filter(([, kg]) => kg > 0).sort((a, b) => b[1] - a[1]);
  if (!isi.length) return <p>Stok kosong.</p>;
  return (
    <ul className="hp-balok">
      {isi.map(([c, kg]) => (
        <li key={c} style={warna(c)}>
          <span className="hp-balok-isi" style={{ width: `${Math.max(12, (kg / isi[0][1]) * 100)}%` }}>
            <GambarBahan commodity={c} />
          </span>
          <b>{COMMODITIES[c].label}</b>
          <span>{kgTeks(kg)}</span>
        </li>
      ))}
    </ul>
  );
}
