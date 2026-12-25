"use client";

// Bagian kecil tampilan "Mudah": ikon, gambar sayur, tombol, dan isian yang dipakai semua layar.

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { COMMODITIES, formatRupiah, type Commodity } from "@/lib/types";
import type { usePortalState } from "../portal";
import { DAPUR, IKON, SAYUR, type NamaIkon } from "./gambar";

export type Portal = ReturnType<typeof usePortalState>;
export type IsiBerat = { commodity: Commodity; teks: string };

export const namaBahan = (c: Commodity) => COMMODITIES[c].label;
export const angkaTeks = (n: number) => n.toLocaleString("id-ID");
export const satuDesimal = (n: number) => Math.round(n * 10) / 10;
export const bacaKg = (teks: string) => (/^\d+([.,]\d)?$/.test(teks.trim()) ? Number(teks.trim().replace(",", ".")) : NaN);
export const tanggalLengkap = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });
export const wib = (hari = 0) => new Date(Date.now() + 7 * 3600000 + hari * 86400000).toISOString().slice(0, 10);
export { formatRupiah };

/** Kesalahan dari server. `status` dipakai untuk membedakan sesi yang sudah hilang. */
export class GagalMinta extends Error {
  constructor(pesan: string, readonly status: number) { super(pesan); }
}

export async function minta<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => {
    throw new GagalMinta("Tidak tersambung ke server. Periksa internet Anda, lalu coba lagi.", 0);
  });
  if (res.status === 401) window.location.assign("/login");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new GagalMinta(data.error ?? "Server sedang bermasalah. Coba lagi.", res.status);
  return data as T;
}
export const pesanGagal = (e: unknown) => (e instanceof Error ? e.message : "Belum berhasil. Coba lagi.");

export function Ikon({ nama, s = 24, tebal = 2.2 }: { nama: NamaIkon; s?: number; tebal?: number }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={tebal} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={IKON[nama]} />
    </svg>
  );
}

export function Sayur({ bahan, s = 48 }: { bahan: Commodity; s?: number }) {
  const [latar, isi] = SAYUR[bahan];
  return (
    <svg className="md-sayur" width={s} height={s} viewBox="0 0 64 64" aria-hidden="true" style={{ background: latar, borderRadius: s * 0.3 }}>
      <g transform="translate(3.5 3.5) scale(.89)" dangerouslySetInnerHTML={{ __html: isi }} />
    </svg>
  );
}

export function Dapur({ s = 48 }: { s?: number }) {
  return (
    <svg className="md-sayur" width={s} height={s} viewBox="0 0 64 64" aria-hidden="true" style={{ background: "#fbdccb", borderRadius: "50%" }}>
      <g transform="translate(7 7) scale(.78)" dangerouslySetInnerHTML={{ __html: DAPUR }} />
    </svg>
  );
}

export function Tombol({
  gaya = "putih",
  ...sisa
}: ButtonHTMLAttributes<HTMLButtonElement> & { gaya?: "kuning" | "hijau" | "muda" | "putih" | "merah" }) {
  return <button type="button" {...sisa} className={`md-btn ${gaya}`} />;
}

export function Kepala({ judul, kembali, sub }: { judul: string; kembali?: () => void; sub?: string }) {
  return (
    <header className="md-kepala">
      {kembali && (
        <button type="button" className="md-bulat" aria-label="Kembali" onClick={kembali}>
          <Ikon nama="kiri" />
        </button>
      )}
      <div>
        <h1>{judul}</h1>
        {sub && <p>{sub}</p>}
      </div>
    </header>
  );
}

export function Info({ ikon, children }: { ikon: NamaIkon; children: ReactNode }) {
  return (
    <div className="md-info">
      <Ikon nama={ikon} s={26} tebal={2} />
      <span>{children}</span>
    </div>
  );
}

export function Galat({ children }: { children?: ReactNode }) {
  return children ? (
    <p className="md-galat" role="alert">
      {children}
    </p>
  ) : null;
}

/** Baris yang bisa diketuk: gambar atau ikon, judul, keterangan, panah. */
export function Baris({ gambar, judul, ket, onClick, aktif, mati }: { gambar: ReactNode; judul: string; ket?: string; onClick: () => void; aktif?: boolean; mati?: boolean }) {
  return (
    <button type="button" className="md-baris" disabled={mati} onClick={onClick} aria-current={aktif || undefined}>
      {gambar}
      <span>
        <b>{judul}</b>
        {ket && <small>{ket}</small>}
      </span>
      <Ikon nama="kanan" />
    </button>
  );
}
export const KotakIkon = ({ nama }: { nama: NamaIkon }) => (
  <span className="md-kotak">
    <Ikon nama={nama} s={26} tebal={2} />
  </span>
);

/** Berat tiap sayur dengan tombol kurang dan tambah. Dengan `porsi`, takaran gram per porsi ikut tampil. */
export function AturBerat({ isi, ubah, porsi, bulat }: { isi: IsiBerat[]; ubah: (isi: IsiBerat[]) => void; porsi?: number; bulat?: boolean }) {
  const ganti = (c: Commodity, teks: string) => ubah(isi.map((x) => (x.commodity === c ? { ...x, teks } : x)));
  const geser = (x: IsiBerat, n: number) => {
    const kini = bacaKg(x.teks) || 0;
    // Di bawah 1 kg, tombol kurang tidak mengubah apa pun supaya berat tidak menjadi nol.
    const baru = satuDesimal(kini + n);
    if (baru > 0) ganti(x.commodity, String(baru).replace(".", ","));
  };
  return (
    <ul className="md-berat">
      {isi.map((x) => {
        const kg = bacaKg(x.teks);
        return (
          <li key={x.commodity}>
            <Sayur bahan={x.commodity} s={42} />
            <span>
              <b>{namaBahan(x.commodity)}</b>
              {porsi ? <small>{kg ? `${angkaTeks(satuDesimal((kg * 1000) / porsi))} gram` : "Isi beratnya"}</small> : null}
            </span>
            <button type="button" aria-label={`Kurangi ${namaBahan(x.commodity)}`} onClick={() => geser(x, -1)}>
              <Ikon nama="kurang" tebal={2.6} />
            </button>
            <label>
              <input
                type="text"
                inputMode={bulat ? "numeric" : "decimal"}
                aria-label={`Berat ${namaBahan(x.commodity)} dalam kg`}
                value={x.teks}
                onFocus={(e) => e.target.select()}
                onChange={(e) => ganti(x.commodity, e.target.value.replace(bulat ? /\D/g : /[^\d.,]/g, "").slice(0, 6))}
              />
              kg
            </label>
            <button type="button" className="tambah" aria-label={`Tambah ${namaBahan(x.commodity)}`} onClick={() => geser(x, 1)}>
              <Ikon nama="tambah" tebal={2.6} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
export const jumlahBerat = (isi: IsiBerat[]) => angkaTeks(satuDesimal(isi.reduce((n, x) => n + (bacaKg(x.teks) || 0), 0)));
export const keBerat = (isi: IsiBerat[]) => isi.map((x) => ({ commodity: x.commodity, kg: bacaKg(x.teks) }));
export const dariBerat = (isi: { commodity: Commodity; kg: number }[]): IsiBerat[] => isi.map((x) => ({ commodity: x.commodity, teks: String(x.kg).replace(".", ",") }));
export const beratSah = (isi: IsiBerat[]) => isi.length > 0 && isi.every((x) => bacaKg(x.teks) > 0);

/** Satu angka besar dengan tombol kurang dan tambah. Angkanya juga bisa diketik. */
export function AturAngka({ label, nilai, ubah, langkah = 1, min = 1, maks = 9_999_999, satuan, rp }: {
  label: string; nilai: number; ubah: (n: number) => void; langkah?: number; min?: number; maks?: number; satuan?: string; rp?: boolean;
}) {
  const geser = (n: number) => ubah(Math.min(maks, Math.max(min, (Number.isFinite(nilai) ? nilai : 0) + n)));
  return (
    <div className="md-angka">
      <button type="button" aria-label={`Kurangi ${label}`} onClick={() => geser(-langkah)}>
        <Ikon nama="kurang" s={28} tebal={2.6} />
      </button>
      <label>
        {rp && "Rp"}
        <input
          type="text"
          inputMode="numeric"
          aria-label={label}
          value={Number.isFinite(nilai) ? angkaTeks(nilai) : ""}
          style={{ width: `${Math.max(1, Number.isFinite(nilai) ? angkaTeks(nilai).length : 1) + 0.6}ch` }}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const teks = e.target.value.replace(/\D/g, "").slice(0, 7);
            ubah(teks ? Number(teks) : NaN);
          }}
        />
        {satuan}
      </label>
      <button type="button" className="tambah" aria-label={`Tambah ${label}`} onClick={() => geser(langkah)}>
        <Ikon nama="tambah" s={28} tebal={2.6} />
      </button>
    </div>
  );
}

/** Dua pilihan tampilan bersebelahan. */
export function Saklar<T extends string>({ label, pilihan, nilai, ubah }: { label: string; pilihan: [T, string][]; nilai: T; ubah: (v: T) => void }) {
  return (
    <div className="md-saklar" role="group" aria-label={label}>
      {pilihan.map(([v, nama]) => (
        <button key={v} type="button" aria-pressed={nilai === v} onClick={() => ubah(v)}>
          {nama}
        </button>
      ))}
    </div>
  );
}

/** Pasangan nama dan nilai, satu per baris. */
export function Fakta({ isi }: { isi: [ReactNode, ReactNode][] }) {
  return (
    <dl className="md-fakta">
      {isi.map(([a, b], i) => (
        <div key={i}>
          <dt>{a}</dt>
          <dd>{b}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PilihSayur({ dipilih, ubah }: { dipilih: Commodity[]; ubah: (c: Commodity) => void }) {
  return (
    <div className="md-dua">
      {(Object.keys(COMMODITIES) as Commodity[]).map((c) => {
        const ada = dipilih.includes(c);
        return (
          <button key={c} type="button" className="md-pilih" aria-pressed={ada} onClick={() => ubah(c)}>
            <Sayur bahan={c} s={42} />
            <b>{namaBahan(c)}</b>
            {ada && (
              <span>
                <Ikon nama="cek" s={18} tebal={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function SetelahIni({ isi }: { isi: string[] }) {
  return (
    <section className="md-kartu">
      <h2>Setelah ini</h2>
      <ol className="md-urut">
        {isi.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ol>
    </section>
  );
}

export function Selesai({ judul, ket, lanjut, gambar, children }: { judul: string; ket: string; lanjut: string[]; gambar?: ReactNode; children: ReactNode }) {
  return (
    <div className="md-selesai">
      <div className="md-selesai-gambar">
        {gambar ?? <Dapur s={112} />}
        <span>
          <Ikon nama="cek" s={28} tebal={3} />
        </span>
      </div>
      <h1>{judul}</h1>
      <p>{ket}</p>
      <SetelahIni isi={lanjut} />
      <div className="md-tumpuk">{children}</div>
    </div>
  );
}
