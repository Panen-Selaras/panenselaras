"use client";

// Jadwal tanam: tiap giliran digambar sebagai rentang dari tanam sampai panen.

import { useState } from "react";
import { kgSah, kgTeks, PENDEK, susunKartu, besar } from "@/lib/kartu";
import type { Commodity, Schedule, ScopedAppState } from "@/lib/types";
import { ScheduleSummary } from "../Review";
import { WeatherGrid } from "../PortalShared";
import { Geser, Lajur, PilihBahan, Tombol, warna, type Portal } from "./Dasar";
import { KepalaRinci } from "./Pesanan";

const pendek = (iso: string) => new Date(iso.slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" });
const STATUS = { menunggu: "Menunggu jawaban", disetujui: "Setuju", keluar: "Menolak" } as const;

function statusJadwal(j: Schedule) {
  if (j.chairApprovedAt) return "Disahkan ketua";
  if (j.coverageNote) return "Belum lengkap";
  return j.items.some((i) => i.status === "menunggu") ? "Menunggu petani" : "Menunggu ketua";
}

function IsiJadwal({ jadwal: j, state }: { jadwal: Schedule; state: ScopedAppState }) {
  const giliran = [...j.items].sort((a, b) => a.plantDate.localeCompare(b.plantDate));
  const awal = Math.min(...giliran.map((i) => Date.parse(i.plantDate)));
  const akhir = Math.max(...giliran.map((i) => Date.parse(i.harvestDate)), awal + 1);
  const letak = (iso: string) => ((Date.parse(iso) - awal) / (akhir - awal)) * 100;
  return (
    <>
      <ol className="hp-giliran" style={warna(j.commodity)}>
        {giliran.map((g, i) => (
          <li key={g.slotId ?? i} className={g.status}>
            <b>{state.user.role === "petani" ? "Giliran Anda" : (state.farmers.find((f) => f.id === g.farmerId)?.name ?? "Petani mitra")}</b>
            <span>{g.harvestedAt ? `Panen ${kgTeks(g.harvestedKg ?? 0)}` : STATUS[g.status]}</span>
            <div className="hp-rentang" aria-hidden="true">
              <i style={{ left: `${letak(g.plantDate)}%`, width: `${Math.max(6, letak(g.harvestDate) - letak(g.plantDate))}%` }} />
            </div>
            <small>
              Tanam {pendek(g.plantDate)}, panen {pendek(g.harvestDate)}, {kgTeks(g.kg)}
            </small>
          </li>
        ))}
      </ol>
      <details className="hp-lipat">
        <summary>Rincian dan cuaca</summary>
        <ScheduleSummary schedule={j} state={state} />
        <WeatherGrid weather={j.weather} source={state.weatherSource} />
        <p>
          {j.id}, revisi {j.revision}
        </p>
      </details>
    </>
  );
}

export function RincianJadwal({ jadwal: j, state, kembali }: { jadwal: Schedule; state: ScopedAppState; kembali: () => void }) {
  return (
    <article className="hp-rinci">
      <KepalaRinci bahan={[j.commodity]} judul={`Jadwal ${PENDEK[j.commodity]}`} kembali={kembali}>
        <p className="hp-konteks">
          {kgTeks(j.weeklyKg)} tiap minggu. {statusJadwal(j)}
        </p>
      </KepalaRinci>
      <div className="hp-isi">
        <IsiJadwal jadwal={j} state={state} />
      </div>
    </article>
  );
}

function BuatJadwal({ portal, ketua, tutup }: { portal: Portal; ketua: boolean; tutup: () => void }) {
  const [bahan, setBahan] = useState<Commodity>("tomat");
  const [kg, setKg] = useState(80);
  const [hasil, setHasil] = useState("");
  return (
    <form
      className="hp-formulir"
      onSubmit={async (e) => {
        e.preventDefault();
        const yieldKgHa = ketua && Number(hasil) > 0 ? Number(hasil) : undefined;
        if (await portal.act({ type: "createSchedule", commodity: bahan, weeklyKg: kg, yieldKgHa }, "Jadwal disusun dan dikirim ke petani.")) tutup();
      }}
    >
      <h2>Jadwal baru</h2>
      <PilihBahan pilih={bahan} ubah={setBahan} />
      <div className="hp-panel" style={warna(bahan)}>
        <Geser label="Kebutuhan tiap minggu dalam kg" satuan="kg tiap minggu" nilai={kg} ubah={setKg} min={10} maks={300} langkah={5} />
      </div>
      {ketua && (
        <label className="hp-isian">
          Perkiraan hasil kg per ha (boleh kosong)
          <input type="number" inputMode="numeric" min={1} value={hasil} onChange={(e) => setHasil(e.target.value)} />
        </label>
      )}
      <div className="hp-tombol">
        <Tombol disabled={portal.busy} onClick={tutup}>
          Batal
        </Tombol>
        <Tombol type="submit" utama disabled={portal.busy || !kgSah(kg)}>
          {portal.busy ? "Menyusun…" : "Susun jadwal"}
        </Tombol>
      </div>
    </form>
  );
}

export function TanamHP({ portal, state, jawab }: { portal: Portal; state: ScopedAppState; jawab?: (idKartu: string) => void }) {
  const [buat, setBuat] = useState(false);
  const { role } = state.user;
  const kartu = susunKartu(state);
  const bisaBuat = role === "ketua" || role === "pembeli";
  return (
    <section className="hp-isi">
      <h1>Jadwal tanam</h1>
      {buat ? (
        <BuatJadwal portal={portal} ketua={role === "ketua"} tutup={() => setBuat(false)} />
      ) : (
        bisaBuat && <Tombol onClick={() => setBuat(true)}>Buat jadwal baru</Tombol>
      )}
      {state.schedules.length === 0 && <p>{role === "petani" ? "Belum ada giliran tanam untuk Anda." : "Belum ada jadwal tanam."}</p>}
      {state.schedules.map((j) => (
        <article key={j.id} className="hp-jadwal">
          <header style={warna(j.commodity)}>
            <Lajur bahan={[j.commodity]} />
            <div>
              <h2>{besar(PENDEK[j.commodity])}</h2>
              <p>
                {kgTeks(j.weeklyKg)} tiap minggu. {statusJadwal(j)}
              </p>
            </div>
          </header>
          {jawab &&
            kartu
              .filter((k) => "scheduleId" in k && k.scheduleId === j.id)
              .map((k) => (
                <Tombol key={k.id} utama onClick={() => jawab(k.id)}>
                  Jawab: {k.tanya}
                </Tombol>
              ))}
          <IsiJadwal jadwal={j} state={state} />
        </article>
      ))}
    </section>
  );
}
