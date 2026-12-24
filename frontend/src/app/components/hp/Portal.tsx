"use client";

// Rangkaian layar HP untuk tiap peran.

import { useState, type ReactNode } from "react";
import { statusPesanan, susunKartu, namaPesanan, besar, type Kartu } from "@/lib/kartu";
import { isOrderHistory, type ScopedAppState } from "@/lib/types";
import { kelompokkanDesa, PetaDesa } from "../../LokasiPanen";
import { auditDisplay } from "../../juri/audit";
import type { ShoppingLine } from "../../pembeli/Belanja";
import { LOCATION_PRESETS, teksBersih } from "../PortalShared";
import { Impact, Procurement } from "../Review";
import { Bingkai } from "./Bingkai";
import { Tombol, type Portal } from "./Dasar";
import { KebunSaya, LokasiHP, StokAnggota } from "./Kebun";
import { PesanHP } from "./Pesan";
import { PesananHP, RincianPesanan } from "./Pesanan";
import { RincianJadwal, TanamHP } from "./Tanam";
import { Tumpukan } from "./Tumpukan";

interface Props {
  portal: Portal;
  state: ScopedAppState;
}

/** Pindah menu, membuka kartu tertentu, dan membuka rincian pesanan. */
function useLayar<T extends string>(awal: T) {
  const [aktif, setAktif] = useState<T>(awal);
  const [fokus, setFokus] = useState("");
  const [buka, setBuka] = useState("");
  const atas = () => window.scrollTo({ top: 0 });
  return {
    aktif,
    fokus,
    buka,
    setBuka: (id: string) => {
      setBuka(id);
      atas();
    },
    pindah: (key: T) => {
      setAktif(key);
      setFokus("");
      setBuka("");
      atas();
    },
    jawab: (id: string) => {
      setFokus(id);
      setAktif("jawab" as T);
      atas();
    },
  };
}

function rinciKartu({ portal, state }: Props) {
  return function Rinci(k: Kartu, kembali: () => void): ReactNode {
    const order = state.orders.find((o) => o.id === k.orderId);
    if (order) return <RincianPesanan order={order} state={state} portal={portal} kembali={kembali} />;
    const jadwal = "scheduleId" in k ? state.schedules.find((j) => j.id === k.scheduleId) : undefined;
    return jadwal ? <RincianJadwal jadwal={jadwal} state={state} kembali={kembali} /> : <Tombol onClick={kembali}>Kembali</Tombol>;
  };
}

/** Satu baris per pesanan berjalan, di layar "Selesai semua". */
function Berjalan({ state, buka }: { state: ScopedAppState; buka: (id: string) => void }) {
  const orders = state.orders.filter((o) => !isOrderHistory(o));
  if (!orders.length) return null;
  return (
    <ul className="hp-berjalan" aria-label="Pesanan berjalan">
      {orders.map((o) => (
        <li key={o.id}>
          <button type="button" onClick={() => buka(o.id)}>
            {besar(namaPesanan(o))}
            <span>{statusPesanan(o)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PetaniHP({ portal, state }: Props) {
  const l = useLayar<"jawab" | "pesanan" | "tanam" | "kebun">("jawab");
  const petani = state.farmers[0];
  const bukaPesanan = (id: string) => {
    l.pindah("pesanan");
    l.setBuka(id);
  };
  return (
    <Bingkai
      portal={portal}
      state={state}
      aktif={l.aktif}
      pindah={l.pindah}
      menu={[
        { key: "jawab", nama: "Jawab", ikon: "jawab", jumlah: susunKartu(state).length },
        { key: "pesanan", nama: "Pesanan", ikon: "pesanan" },
        { key: "tanam", nama: "Tanam", ikon: "tanam" },
        { key: "kebun", nama: "Kebun", ikon: "kelompok" },
      ]}
    >
      {l.aktif === "jawab" && (
        <Tumpukan
          key={l.fokus}
          portal={portal}
          state={state}
          fokus={l.fokus}
          rincian={rinciKartu({ portal, state })}
          selesai={
            <>
              <Tombol utama onClick={() => l.pindah("kebun")}>Perbarui stok</Tombol>
              <Berjalan state={state} buka={bukaPesanan} />
            </>
          }
        />
      )}
      {l.aktif === "pesanan" && (
        <PesananHP state={state} portal={portal} buka={l.buka} setBuka={l.setBuka} jawab={l.jawab} kosong="Belum ada pesanan. Jaga stok kebun tetap baru supaya cepat dapat bagian." />
      )}
      {l.aktif === "tanam" && <TanamHP portal={portal} state={state} jawab={l.jawab} />}
      {l.aktif === "kebun" && petani && (
        <section className="hp-isi">
          <h1>Kebun saya</h1>
          <KebunSaya portal={portal} state={state} petani={petani} />
          <h2>Lokasi jemput</h2>
          <LokasiHP portal={portal} label="Nama desa" awal={{ lat: petani.lat, lng: petani.lng, label: petani.village }} pilihan={LOCATION_PRESETS.slice(3)} />
        </section>
      )}
    </Bingkai>
  );
}

export function KetuaHP({ portal, state: semua }: Props) {
  const l = useLayar<"jawab" | "pesanan" | "anggota" | "tanam">("jawab");
  const state = { ...semua, orders: semua.orders.filter((o) => o.totalKg >= 1 || isOrderHistory(o)) };
  return (
    <Bingkai
      portal={portal}
      state={state}
      aktif={l.aktif}
      pindah={l.pindah}
      menu={[
        { key: "jawab", nama: "Jawab", ikon: "jawab", jumlah: susunKartu(state).length },
        { key: "pesanan", nama: "Pesanan", ikon: "pesanan" },
        { key: "anggota", nama: "Anggota", ikon: "anggota" },
        { key: "tanam", nama: "Tanam", ikon: "tanam" },
      ]}
    >
      {l.aktif === "jawab" && (
        <Tumpukan
          key={l.fokus}
          portal={portal}
          state={state}
          fokus={l.fokus}
          rincian={rinciKartu({ portal, state })}
          selesai={
            <>
              <Tombol utama onClick={() => l.pindah("pesanan")}>Lihat pesanan</Tombol>
              <Berjalan
                state={state}
                buka={(id) => {
                  l.pindah("pesanan");
                  l.setBuka(id);
                }}
              />
            </>
          }
        />
      )}
      {l.aktif === "pesanan" && (
        <PesananHP state={state} portal={portal} buka={l.buka} setBuka={l.setBuka} jawab={l.jawab} kosong="Belum ada pesanan untuk kelompok Anda." />
      )}
      {l.aktif === "anggota" && (
        <section className="hp-isi">
          <h1>Anggota</h1>
          <StokAnggota petani={state.farmers.filter((f) => f.groupId === state.user.groupId)} />
        </section>
      )}
      {l.aktif === "tanam" && <TanamHP portal={portal} state={state} jawab={l.jawab} />}
    </Bingkai>
  );
}

export type LayarPembeli = "jawab" | "pesan" | "pesanan" | "tanam" | "lokasi";

export function PembeliHP({
  portal,
  state,
  awal,
  baris,
  ubahBaris,
}: Props & { awal: LayarPembeli; baris: ShoppingLine[]; ubahBaris: (l: ShoppingLine[]) => void }) {
  const l = useLayar<LayarPembeli>(awal);
  return (
    <Bingkai
      portal={portal}
      state={state}
      aktif={l.aktif}
      pindah={l.pindah}
      menu={[
        { key: "jawab", nama: "Jawab", ikon: "jawab", jumlah: susunKartu(state).length },
        { key: "pesan", nama: "Pesan", ikon: "belanja" },
        { key: "pesanan", nama: "Pesanan", ikon: "pesanan" },
        { key: "tanam", nama: "Jadwal tanam", ikon: "tanam" },
        { key: "lokasi", nama: "Lokasi catering", ikon: "lokasi" },
      ]}
    >
      {l.aktif === "jawab" && (
        <Tumpukan
          key={l.fokus}
          portal={portal}
          state={state}
          fokus={l.fokus}
          rincian={rinciKartu({ portal, state })}
          selesai={
            <>
              <Tombol utama onClick={() => l.pindah("pesan")}>Pesan bahan</Tombol>
              <Berjalan
                state={state}
                buka={(id) => {
                  l.pindah("pesanan");
                  l.setBuka(id);
                }}
              />
            </>
          }
        />
      )}
      {l.aktif === "pesan" && (
        <PesanHP
          kelompok={state.groupSupplySummary}
          baris={baris}
          ubah={ubahBaris}
          busy={portal.busy}
          tujuan={state.buyer.address}
          kirim={async (items, deliveryDate, responseWindowMinutes) => {
            const ok = await portal.act({ type: "createOrder", items, deliveryDate, responseWindowMinutes }, "Pesanan dikirim. Menunggu ketua kelompok.");
            if (ok) l.pindah("pesanan");
            return !!ok;
          }}
          asisten={
            <details className="hp-lipat">
              <summary>
                Tulis ke asisten
                <small>Cek stok atau pesan dengan kalimat biasa</small>
              </summary>
              <Procurement busy={portal.busy} act={portal.act} />
            </details>
          }
        />
      )}
      {l.aktif === "pesanan" && (
        <PesananHP state={state} portal={portal} buka={l.buka} setBuka={l.setBuka} jawab={l.jawab} kosong="Belum ada pesanan berjalan.">
          <Tombol onClick={() => l.pindah("pesan")}>Pesan bahan</Tombol>
        </PesananHP>
      )}
      {l.aktif === "tanam" && <TanamHP portal={portal} state={state} />}
      {l.aktif === "lokasi" && (
        <section className="hp-isi">
          <h1>Lokasi catering</h1>
          <LokasiHP
            portal={portal}
            label="Alamat catering"
            awal={{ lat: state.buyer.lat, lng: state.buyer.lng, label: state.buyer.address }}
            pilihan={LOCATION_PRESETS.slice(0, 3)}
          />
          {state.farmers.length > 0 && <PetaDesa buyer={state.buyer} desa={kelompokkanDesa(state.buyer, state.farmers.map((farmer) => ({ farmer, kg: 0 })))} />}
        </section>
      )}
    </Bingkai>
  );
}

function LogHP({ state }: { state: ScopedAppState }) {
  const [cari, setCari] = useState("");
  const [batas, setBatas] = useState(20);
  const kata = cari.trim().toLowerCase();
  const cocok = [...state.logs]
    .reverse()
    .map(auditDisplay)
    .filter((log) => [log.reference, log.tool, log.input, log.output].join(" ").toLowerCase().includes(kata));
  return (
    <section className="hp-isi">
      <h1>Log agen</h1>
      <p>
        {state.logs.length} catatan. Gemini {state.geminiActive ? "aktif" : "tidak aktif, memakai hitungan tetap"}. Cuaca{" "}
        {state.weatherSource === "open-meteo" ? "Open-Meteo" : "estimasi"}.
      </p>
      <label className="hp-isian">
        Cari catatan
        <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} />
      </label>
      {cocok.length === 0 && <p>Tidak ada catatan yang cocok.</p>}
      {cocok.slice(0, batas).map((log) => (
        <details key={log.id} className="hp-lipat">
          <summary>
            {log.tool}
            <small>
              {log.reference ? `${log.reference}, ` : ""}
              {new Date(log.time).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </small>
          </summary>
          <p>
            <b>Masuk</b> {teksBersih(log.input)}
          </p>
          <p>
            <b>Keluar</b> {teksBersih(log.output)}
          </p>
        </details>
      ))}
      {cocok.length > batas && <Tombol onClick={() => setBatas(batas + 20)}>Tampilkan 20 lagi</Tombol>}
    </section>
  );
}

export function JuriHP({ portal, state, reset }: Props & { reset: () => void }) {
  const l = useLayar<"proses" | "stok" | "tanam" | "log">("proses");
  return (
    <Bingkai
      portal={portal}
      state={state}
      aktif={l.aktif}
      pindah={l.pindah}
      tambahan={{ nama: "Reset data demo", aksi: reset }}
      menu={[
        { key: "proses", nama: "Proses", ikon: "pesanan" },
        { key: "stok", nama: "Stok", ikon: "kelompok" },
        { key: "tanam", nama: "Tanam", ikon: "tanam" },
        { key: "log", nama: "Log", ikon: "log" },
      ]}
    >
      {l.aktif === "proses" && (
        <PesananHP state={state} portal={portal} judul="Proses" buka={l.buka} setBuka={l.setBuka} jawab={() => {}} kosong="Tidak ada pesanan berjalan.">
          <Impact state={state} />
          <Tombol disabled={portal.busy} onClick={reset}>
            Reset data demo
          </Tombol>
        </PesananHP>
      )}
      {l.aktif === "stok" && (
        <section className="hp-isi">
          <h1>Stok petani</h1>
          <StokAnggota petani={state.farmers} kelompok={state.groups} />
        </section>
      )}
      {l.aktif === "tanam" && <TanamHP portal={portal} state={state} />}
      {l.aktif === "log" && <LogHP state={state} />}
    </Bingkai>
  );
}
