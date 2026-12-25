"use client";

// Alamat usaha atau kebun: pilih daerah, tulis alamat, simpan.

import { useState } from "react";
import { LOCATION_PRESETS } from "../portal";
import { Kepala, Tombol, type Portal } from "./Dasar";

interface Titik {
  lat: number;
  lng: number;
  label: string;
}

export function Lokasi({ portal, judul, label, awal, desa, kembali }: { portal: Portal; judul: string; label: string; awal: Titik; desa?: boolean; kembali: () => void }) {
  const [draf, setDraf] = useState<Titik | null>(null);
  const isi = draf ?? awal;
  const sah = isi.label.trim() !== "" && Number.isFinite(isi.lat) && Number.isFinite(isi.lng);
  const pilihan = desa ? LOCATION_PRESETS.slice(3) : LOCATION_PRESETS.slice(0, 3);
  return (
    <form
      className="md-sempit"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await portal.act({ type: "registerLocation", lat: isi.lat, lng: isi.lng, label: isi.label.trim() }, "Lokasi disimpan.")) kembali();
      }}
    >
      <Kepala judul={judul} kembali={kembali} />
      <div className="md-tumpuk longgar">
        <div>
          <p className="md-judul-isian">Pilih daerah</p>
          <div className="md-tumpuk" role="group" aria-label="Pilih daerah">
            {pilihan.map((p) => (
              <button key={p.label} type="button" className="md-pilih lebar" aria-pressed={p.lat === isi.lat && p.lng === isi.lng} onClick={() => setDraf({ lat: p.lat, lng: p.lng, label: p.address })}>
                <b>{p.label.replace(/ \(.*/, "")}</b>
              </button>
            ))}
          </div>
        </div>
        <label className="md-isian">
          <b>{label}</b>
          <input type="text" required value={isi.label} onChange={(e) => setDraf({ ...isi, label: e.target.value })} />
        </label>
        <details className="md-lipat">
          <summary>Isi titik peta sendiri</summary>
          <div className="md-dua">
            {(["lat", "lng"] as const).map((k) => (
              <label key={k} className="md-isian">
                <b>{k === "lat" ? "Garis lintang" : "Garis bujur"}</b>
                <input type="number" step="any" required value={Number.isFinite(isi[k]) ? isi[k] : ""} onChange={(e) => setDraf({ ...isi, [k]: e.target.value === "" ? NaN : Number(e.target.value) })} />
              </label>
            ))}
          </div>
        </details>
        <Tombol type="submit" gaya="hijau" disabled={portal.busy || !draf || !sah}>{portal.busy ? "Menyimpan…" : "Simpan lokasi"}</Tombol>
      </div>
    </form>
  );
}
