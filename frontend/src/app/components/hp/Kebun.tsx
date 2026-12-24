"use client";

// Stok: kebun milik petani yang bisa digeser, dan daftar stok anggota untuk ketua serta juri.

import { useState } from "react";
import { kgTeks } from "@/lib/kartu";
import { COMMODITIES, COMMODITY_KEYS, type Commodity, type Farmer, type FarmerGroup, type ScopedAppState } from "@/lib/types";
import { GambarBahan } from "../Panen";
import { BalokStok, Tombol, warna, type Portal } from "./Dasar";

export function LokasiHP({
  portal,
  awal,
  label,
  pilihan,
}: {
  portal: Portal;
  awal: { lat: number; lng: number; label: string };
  label: string;
  pilihan: { label: string; address: string; lat: number; lng: number }[];
}) {
  const [draf, setDraf] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const isi = draf ?? awal;
  const sah = isi.label.trim() !== "" && Number.isFinite(isi.lat) && Number.isFinite(isi.lng);
  return (
    <form
      className="hp-formulir"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await portal.act({ type: "registerLocation", lat: isi.lat, lng: isi.lng, label: isi.label.trim() }, "Lokasi disimpan.")) setDraf(null);
      }}
    >
      <label className="hp-isian">
        {label}
        <input type="text" required value={isi.label} onChange={(e) => setDraf({ ...isi, label: e.target.value })} />
      </label>
      <div className="hp-saklar" role="group" aria-label="Pilih daerah">
        {pilihan.map((p) => (
          <button key={p.label} type="button" aria-pressed={p.lat === isi.lat && p.lng === isi.lng} onClick={() => setDraf({ lat: p.lat, lng: p.lng, label: p.address })}>
            {p.label.replace(/ \(.*/, "")}
          </button>
        ))}
      </div>
      <details className="hp-lipat">
        <summary>Titik peta persis</summary>
        <div className="hp-dua">
          {(["lat", "lng"] as const).map((k) => (
            <label key={k} className="hp-isian">
              {k === "lat" ? "Latitude" : "Longitude"}
              <input
                type="number"
                step="any"
                required
                value={Number.isFinite(isi[k]) ? isi[k] : ""}
                onChange={(e) => setDraf({ ...isi, [k]: e.target.value === "" ? NaN : Number(e.target.value) })}
              />
            </label>
          ))}
        </div>
      </details>
      <Tombol type="submit" utama disabled={portal.busy || !draf || !sah}>
        Simpan lokasi
      </Tombol>
    </form>
  );
}

export function KebunSaya({ portal, state, petani }: { portal: Portal; state: ScopedAppState; petani: Farmer }) {
  // Hanya angka yang disentuh yang menjadi draf; sisanya mengikuti server.
  const [stok, setStok] = useState<Partial<Record<Commodity, number>>>({});
  const [siap, setSiap] = useState<boolean>();
  const [lahan, setLahan] = useState<number>();
  const kg = (c: Commodity) => stok[c] ?? petani.stock[c] ?? 0;
  const siapKini = siap ?? petani.readyForHarvest !== false;
  const lahanKini = lahan ?? petani.landHa;
  const berubah = Object.keys(stok).length > 0 || siap !== undefined || lahan !== undefined;
  const sah = COMMODITY_KEYS.every((c) => Number.isSafeInteger(kg(c))) && lahanKini >= 0.1;

  async function simpan() {
    const ok = await portal.act(
      { type: "updateStock", landHa: lahanKini, readyForHarvest: siapKini, stock: Object.fromEntries(COMMODITY_KEYS.map((c) => [c, kg(c)])) },
      "Stok kebun disimpan.",
    );
    if (!ok) return;
    setStok({});
    setSiap(undefined);
    setLahan(undefined);
  }

  return (
    <>
      <label className="hp-siap">
        <span>
          <b>{siapKini ? "Siap panen" : "Belum siap"}</b>
          {siapKini ? "Catering bisa memesan stok Anda" : "Stok Anda belum bisa dipesan"}
        </span>
        <input type="checkbox" role="switch" checked={siapKini} onChange={(e) => setSiap(e.target.checked)} />
      </label>
      <ul className="hp-kebun">
        {COMMODITY_KEYS.map((c) => {
          const nilai = kg(c);
          const maks = Math.max(200, Math.ceil(((petani.stock[c] ?? 0) * 1.5) / 50) * 50);
          const dipesan = state.farmerStockDetails?.find((r) => r.commodity === c)?.reservedKg ?? 0;
          const teks = Number.isFinite(nilai) ? String(nilai) : "";
          return (
            <li key={c} style={warna(c)}>
              <GambarBahan commodity={c} />
              <b>{COMMODITIES[c].label}</b>
              <label>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label={`Stok ${COMMODITIES[c].label} dalam kg`}
                  value={teks}
                  style={{ width: `${Math.max(teks.length, 1) + 0.8}ch` }}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const angka = e.target.value.replace(/\D/g, "").slice(0, 7);
                    setStok({ ...stok, [c]: angka ? Number(angka) : NaN });
                  }}
                />
                kg
              </label>
              <input
                type="range"
                aria-label={`Geser stok ${COMMODITIES[c].label}`}
                aria-valuetext={`${teks} kg`}
                min={0}
                max={maks}
                step={5}
                value={Math.min(maks, Number.isFinite(nilai) ? nilai : 0)}
                onChange={(e) => setStok({ ...stok, [c]: Number(e.target.value) })}
              />
              {dipesan > 0 && <small>{kgTeks(dipesan)} sudah dipesan</small>}
            </li>
          );
        })}
      </ul>
      <label className="hp-isian">
        Luas lahan (ha)
        <input
          type="number"
          inputMode="decimal"
          step="0.1"
          min={0.1}
          value={Number.isFinite(lahanKini) ? lahanKini : ""}
          onChange={(e) => setLahan(e.target.value === "" ? NaN : Number(e.target.value))}
        />
      </label>
      {berubah && (
        <div className="hp-tombol lengket">
          <Tombol utama disabled={portal.busy || !sah} onClick={() => void simpan()}>
            {portal.busy ? "Menyimpan…" : "Simpan kebun"}
          </Tombol>
        </div>
      )}
    </>
  );
}

export function StokAnggota({ petani, kelompok }: { petani: Farmer[]; kelompok?: FarmerGroup[] }) {
  const [cari, setCari] = useState("");
  const [saring, setSaring] = useState("");
  const [asal, setAsal] = useState("");
  const kata = cari.trim().toLowerCase();
  const tampil = petani.filter(
    (f) =>
      (!asal || f.groupId === asal) &&
      (!saring || (f.readyForHarvest !== false) === (saring === "siap")) &&
      [f.name, f.village, ...COMMODITY_KEYS.filter((c) => (f.stock[c] ?? 0) > 0).map((c) => COMMODITIES[c].label)].join(" ").toLowerCase().includes(kata),
  );
  const total = Object.fromEntries(COMMODITY_KEYS.map((c) => [c, tampil.reduce((s, f) => s + (f.stock[c] ?? 0), 0)]));
  return (
    <>
      <label className="hp-isian">
        Cari petani, desa, atau bahan
        <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} />
      </label>
      {kelompok && (
        <label className="hp-isian">
          Kelompok
          <select value={asal} onChange={(e) => setAsal(e.target.value)}>
            <option value="">Semua kelompok</option>
            {kelompok.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="hp-saklar" role="group" aria-label="Kesiapan panen">
        {[["", "Semua"], ["siap", "Siap panen"], ["belum", "Belum siap"]].map(([v, nama]) => (
          <button key={v} type="button" aria-pressed={saring === v} onClick={() => setSaring(v)}>
            {nama}
          </button>
        ))}
      </div>
      {tampil.length === 0 ? (
        <p>Tidak ada petani yang cocok.</p>
      ) : (
        <>
          <h2>Stok {tampil.length} petani</h2>
          <BalokStok stok={total} />
          <h2>Per petani</h2>
          {tampil.map((f) => (
            <details key={f.id} className="hp-lipat">
              <summary>
                {f.name}
                <small>
                  {f.village}, {f.landHa.toLocaleString("id-ID")} ha. {f.readyForHarvest !== false ? "Siap panen" : "Belum siap"}
                </small>
              </summary>
              <BalokStok stok={f.stock} />
            </details>
          ))}
        </>
      )}
    </>
  );
}
