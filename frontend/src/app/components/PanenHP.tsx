"use client";

// Potongan layar khusus HP: kios desa, rak stok, bedengan tanam, dan ringkasan singkat.

import { useState, type ReactNode } from "react";
import {
  COMMODITIES,
  COMMODITY_KEYS,
  formatTanggal,
  type Commodity,
  type Schedule,
  type ScheduleItem,
  type ScopedAppState,
} from "@/lib/types";
import { GambarBahan, Lipat, PetiPanen } from "./Panen";
import { BadgeStatus, IkonCuaca, WeatherGrid, teksBersih } from "./PortalShared";
import { ScheduleSummary } from "./Review";

type Stok = Partial<Record<Commodity, number>>;

const NAMA_PENDEK: Partial<Record<Commodity, string>> = {
  "cabai-rawit": "Cabai",
  "bawang-merah": "Bawang",
  "sawi-hijau": "Sawi",
  "jagung-manis": "Jagung",
};
const angka = (n: number) => n.toLocaleString("id-ID");
const terbanyak = (stok: Stok) =>
  COMMODITY_KEYS.filter((c) => (stok[c] ?? 0) > 0).sort((a, b) => (stok[b] ?? 0) - (stok[a] ?? 0));
const jumlahkan = (daftar: Stok[]): Stok =>
  Object.fromEntries(COMMODITY_KEYS.map((c) => [c, daftar.reduce((s, d) => s + (d[c] ?? 0), 0)]));

const SAYUR_DAUN: Commodity[] = ["bayam", "kangkung", "sawi-hijau"];
/** Empat bahan terbanyak, dengan satu sayur daun saja supaya isi peti mudah dikenali. */
function isiPeti(stok: Stok) {
  const urut = terbanyak(stok);
  const daun = urut.find((c) => SAYUR_DAUN.includes(c));
  return urut.filter((c) => c === daun || !SAYUR_DAUN.includes(c)).slice(0, 4);
}

/** Stok sebagai rak kayu: gambar bahan, nama, dan kilogramnya. Bahan kosong tidak ditampilkan. */
export function RakStok({ stok }: { stok: Stok }) {
  const isi = terbanyak(stok);
  if (isi.length === 0) return <p className="rak-kosong">Belum ada stok.</p>;
  const papan: Commodity[][] = [];
  for (let i = 0; i < isi.length; i += 5) papan.push(isi.slice(i, i + 5));
  return (
    <div className="rak">
      {papan.map((baris) => (
        <ul key={baris[0]}>
          {baris.map((c) => (
            <li key={c}>
              <GambarBahan commodity={c} />
              <strong>{angka(stok[c] ?? 0)}</strong>
              <span>{NAMA_PENDEK[c] ?? COMMODITIES[c].label}</span>
            </li>
          ))}
        </ul>
      ))}
      <small>Dalam kilogram</small>
    </div>
  );
}

const TENDA = ["#d8432f", "#2f7f9e", "#e08a1e"];

/** Kios pasar tiap kelompok: tenda berwarna dan peti berisi bahan terbanyak mereka. */
export function Kios({
  urutan,
  nama,
  keterangan,
  stok,
  children,
}: {
  urutan: number;
  nama: string;
  keterangan: string;
  stok: Stok;
  children?: ReactNode;
}) {
  const warna = TENDA[Math.abs(urutan) % TENDA.length];
  return (
    <section className="kios">
      <svg className="kios-tenda" viewBox="0 0 360 46" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M${i * 36} 0H${i * 36 + 36}V28a18 18 0 0 1-36 0Z`} fill={i % 2 ? "#ffffff" : warna} />
        ))}
      </svg>
      <div className="kios-peti">
        <PetiPanen bahan={isiPeti(stok)} />
      </div>
      <div className="kios-isi">
        <h3>{nama.replace(/^Kelompok Tani /, "")}</h3>
        <p>{keterangan}</p>
        {children}
      </div>
    </section>
  );
}

/** Stok tiap petani, satu baris per orang; raknya terbuka saat disentuh. */
export function StokPetani({ petani }: { petani: ScopedAppState["farmers"] }) {
  return (
    <div className="stok-petani">
      {petani.map((f) => {
        const total = COMMODITY_KEYS.reduce((s, c) => s + (f.stock[c] ?? 0), 0);
        const siap = f.readyForHarvest !== false;
        return (
          <details key={f.id}>
            <summary>
              <span className="stok-petani-gambar" aria-hidden="true">
                {terbanyak(f.stock)
                  .slice(0, 3)
                  .map((c) => (
                    <GambarBahan key={c} commodity={c} />
                  ))}
              </span>
              <span className="stok-petani-nama">
                <strong>{f.name}</strong>
                <small>
                  {angka(total)} kg, {siap ? "siap panen" : "belum siap"}
                </small>
              </span>
            </summary>
            <p>
              {f.village}, lahan {f.landHa.toLocaleString("id-ID")} ha
            </p>
            <RakStok stok={f.stock} />
          </details>
        );
      })}
    </div>
  );
}

export function RakBersama({ judul, petani }: { judul: string; petani: ScopedAppState["farmers"] }) {
  const stok = jumlahkan(petani.map((f) => f.stock));
  const siap = petani.filter((f) => f.readyForHarvest !== false).length;
  return (
    <section className="rak-bersama">
      <h3>{judul}</h3>
      <p>
        {angka(Object.values(stok).reduce((s: number, n) => s + (n ?? 0), 0))} kg dari {petani.length} petani, {siap} siap
        panen
      </p>
      <RakStok stok={stok} />
    </section>
  );
}

const tanggalPendek = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" });

const LABEL_GILIRAN = (i: ScheduleItem) =>
  i.harvestedAt ? "Panen" : i.status === "disetujui" ? "Setuju" : i.status === "menunggu" ? "Menunggu" : "Keluar";

function Bedengan({ item }: { item: ScheduleItem }) {
  const tahap = item.status === "disetujui" ? 2 : item.status === "menunggu" ? 1 : 0;
  return (
    <svg viewBox="0 0 80 84" aria-hidden="true">
      <path d="M0 84V66Q40 50 80 66V84Z" fill="#7a4a24" />
      <path d="M10 72H.1M26 68h.1M42 72h.1M58 67h.1M72 73h.1" stroke="#5b3417" strokeWidth="5" strokeLinecap="round" />
      {tahap === 1 && (
        <g fill="none" stroke="#5aa93f" strokeWidth="4" strokeLinecap="round">
          <path d="M40 60V46" />
          <path d="M40 48C40 40 34 37 28 37 28 44 33 48 40 48ZM40 45C40 38 45 34 52 34 52 41 47 45 40 45Z" fill="#8cc951" stroke="none" />
        </g>
      )}
      {tahap === 2 && (
        <g>
          <path d="M40 60V22" stroke="#2c7a3d" strokeWidth="5" strokeLinecap="round" />
          <path d="M40 54C40 42 28 38 14 40 16 52 26 58 40 54ZM40 54C40 42 52 38 66 40 64 52 54 58 40 54Z" fill="#2c7a3d" />
          <path d="M40 38C40 26 30 22 18 23 20 34 28 40 40 38ZM40 38C40 26 50 22 62 23 60 34 52 40 40 38Z" fill="#46994a" />
          <path d="M40 26C32 20 32 10 40 3 48 10 48 20 40 26Z" fill="#8cc951" />
        </g>
      )}
    </svg>
  );
}

/** Jadwal tanam sebagai deretan bedengan: tunas berarti menunggu jawaban, tanaman rimbun berarti disetujui. */
export function KartuTanam({
  schedule,
  state,
  nama,
  children,
}: {
  schedule: Schedule;
  state: ScopedAppState;
  nama: (item: ScheduleItem) => string;
  children?: ReactNode;
}) {
  const giliran = [...schedule.items].sort((a, b) => a.plantWeek - b.plantWeek);
  const setuju = giliran.filter((i) => i.status === "disetujui").length;
  return (
    <article className="kartu-tanam">
      <header>
        <GambarBahan commodity={schedule.commodity} />
        <div>
          <h3>{COMMODITIES[schedule.commodity].label}</h3>
          <p>
            {angka(schedule.weeklyKg)} kg tiap minggu, {setuju} dari {giliran.length} giliran disetujui
          </p>
        </div>
      </header>
      <ol className="bedengan" aria-label="Giliran tanam">
        {giliran.map((item, i) => {
          const cuaca = schedule.weather.find((w) => w.week === item.plantWeek);
          return (
            <li key={item.slotId ?? i} className={`giliran-${item.status}`}>
              {cuaca && (
                <span className="bedengan-cuaca">
                  <IkonCuaca condition={cuaca.condition} />
                </span>
              )}
              <Bedengan item={item} />
              <strong>{nama(item)}</strong>
              <span>{tanggalPendek(item.plantDate)}</span>
              <em>{LABEL_GILIRAN(item)}</em>
            </li>
          );
        })}
      </ol>
      {children && <div className="kartu-tanam-aksi">{children}</div>}
      <Lipat judul="Rincian panen">
        <ul className="daftar-giliran">
          {giliran.map((item, i) => (
            <li key={item.slotId ?? i}>
              <span>
                <strong>{nama(item)}</strong>
                Panen {angka(item.kg)} kg, {formatTanggal(item.harvestDate)}
              </span>
              <BadgeStatus status={item.status} />
            </li>
          ))}
        </ul>
        <ScheduleSummary state={state} schedule={schedule} />
        <p className="teks-meta">
          {schedule.id}, revisi {schedule.revision}
        </p>
      </Lipat>
      <Lipat judul="Cuaca 12 minggu">
        <WeatherGrid weather={schedule.weather} source={state.weatherSource} />
      </Lipat>
    </article>
  );
}

/** Pengganti kartu ringkasan samping: beberapa angka besar dan kabar terakhir. */
export function RingkasHP({
  isi,
  state,
  children,
}: {
  isi: { label: string; nilai: string }[];
  state: ScopedAppState;
  children?: ReactNode;
}) {
  const kabar = state.notifications.slice(-5).reverse();
  return (
    <section className="ringkas" aria-label="Ringkasan">
      <dl>
        {isi.map((x) => (
          <div key={x.label}>
            <dt>{x.label}</dt>
            <dd>{x.nilai}</dd>
          </div>
        ))}
      </dl>
      {kabar.length > 0 && (
        <Lipat judul="Kabar terbaru" kartu>
          <ul className="kabar">
            {kabar.map((n) => (
              <li key={n.id}>
                <time dateTime={n.time}>
                  {new Date(n.time).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                </time>
                {teksBersih(n.text)}
              </li>
            ))}
          </ul>
        </Lipat>
      )}
      {children}
    </section>
  );
}

/** Satu daftar untuk melihat dan mengubah stok kebun. */
export function KebunHP({
  nilai,
  ubah,
  rincian,
  siap,
  setSiap,
  lahan,
  setLahan,
  busy,
  simpan,
}: {
  nilai: Record<Commodity, number>;
  ubah: (c: Commodity, kg: number) => void;
  rincian: NonNullable<ScopedAppState["farmerStockDetails"]>;
  siap: boolean;
  setSiap: (v: boolean) => void;
  lahan: number;
  setLahan: (v: number) => void;
  busy: boolean;
  simpan: () => void;
}) {
  const [tersentuh, setTersentuh] = useState(false);
  const set = (c: Commodity, kg: number) => {
    setTersentuh(true);
    ubah(c, Math.max(0, kg));
  };
  return (
    <form
      className="kebun"
      onSubmit={(e) => {
        e.preventDefault();
        setTersentuh(false);
        simpan();
      }}
    >
      <label className="kebun-siap">
        <span>
          <strong>{siap ? "Kebun siap panen" : "Kebun belum siap"}</strong>
          {siap ? "Pembeli bisa memesan stok Anda" : "Stok Anda belum bisa dipesan"}
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={siap}
          onChange={(e) => {
            setTersentuh(true);
            setSiap(e.target.checked);
          }}
        />
      </label>
      <ul className="kebun-daftar">
        {COMMODITY_KEYS.map((c) => {
          const terkunci = rincian.find((r) => r.commodity === c)?.reservedKg ?? 0;
          return (
            <li key={c}>
              <GambarBahan commodity={c} />
              <div>
                <strong>{COMMODITIES[c].label}</strong>
                <small>{terkunci > 0 ? `${angka(terkunci)} kg sudah dipesan` : "Belum dipesan"}</small>
              </div>
              <div className="kebun-atur">
                <button type="button" aria-label={`Kurangi ${COMMODITIES[c].label} 5 kg`} onClick={() => set(c, nilai[c] - 5)}>
                  −
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  aria-label={`Stok ${COMMODITIES[c].label} dalam kg`}
                  value={nilai[c]}
                  onChange={(e) => set(c, Number(e.target.value))}
                />
                <button type="button" aria-label={`Tambah ${COMMODITIES[c].label} 5 kg`} onClick={() => set(c, nilai[c] + 5)}>
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <label className="kebun-lahan">
        Luas lahan (ha)
        <input
          type="number"
          step="0.1"
          min={0.1}
          value={lahan}
          onChange={(e) => {
            setTersentuh(true);
            setLahan(Number(e.target.value));
          }}
        />
      </label>
      <button type="submit" className={`btn btn-utama${tersentuh ? " kebun-simpan" : ""}`} disabled={busy}>
        Simpan kebun
      </button>
    </form>
  );
}
