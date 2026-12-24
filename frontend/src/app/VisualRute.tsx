"use client";

// Visual pengiriman interaktif (Leaflet + OpenStreetMap):
// Membaca lokasi pembeli (Usaha Catering) dan petani secara dinamis dari AppState,
// menghitung urutan & jarak jemput deterministik (selaras dengan lib/tools.ts),
// serta menampilkan jalur jalan asli OSRM, animasi truk (dengan kontrol jeda), dan timeline jemput.

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { haversineKm } from "@/lib/client-tools";
import { COMMODITIES, type AppState, type BuyerLocation, type FarmerGroup, type Order } from "@/lib/types";

const PetaLeaflet = dynamic(() => import("./PetaLeaflet"), {
  ssr: false,
  loading: () => <div className="peta-rute-loading">Memuat peta interaktif OpenStreetMap...</div>,
});

const ROAD_FACTOR = 1.35;
const BERANGKAT_MENIT = 7 * 60 + 22;
const KECEPATAN_KMH = 22;

export interface TitikJemput {
  farmerId: string;
  name: string;
  village: string;
  groupId: string;
  kg: number;
  lat: number;
  lng: number;
  labelSide: "left" | "right" | "top";
  jarakKm: number;
  jamLabel: string;
  urutan: number;
}

export interface TampilanRute {
  titik: TitikJemput[];
  totalKm: number;
  jarakPulangKm: number;
  kembaliLabel: string;
}

function jamDariMenit(menit: number): string {
  const total = Math.round(menit);
  const j = Math.floor(total / 60);
  const m = total % 60;
  return `${String(j).padStart(2, "0")}.${String(m).padStart(2, "0")}`;
}

type RuteState = Pick<AppState, "buyer" | "farmers"> & {
  buyers?: BuyerLocation[];
  groups?: FarmerGroup[];
};

function resolveOrderBuyer(state: RuteState, order: Order): BuyerLocation {
  return state.buyers?.find((b) => b.id === order.buyerId) ?? state.buyer;
}

/** Hitung urutan jemput, jarak per ruas, dan jam jemput dari state pesanan. */
export function hitungTampilanRute(state: RuteState, order: Order): TampilanRute {
  const buyer = resolveOrderBuyer(state, order);
  const perFarmerKg = new Map<string, number>();
  for (const q of order.quotas) {
    if (q.status === "keluar" || q.kg <= 0) continue;
    perFarmerKg.set(q.farmerId, (perFarmerKg.get(q.farmerId) ?? 0) + q.kg);
  }
  const kandidat = [...perFarmerKg.entries()].map(([farmerId, kg]) => {
    const farmer = state.farmers.find((f) => f.id === farmerId);
    return {
      farmerId,
      groupId: farmer?.groupId ?? order.primaryGroupId,
      name: farmer?.name ?? farmerId,
      village: farmer?.village ?? "Wilayah kelompok desa",
      kg,
      lat: farmer?.lat ?? -7.555,
      lng: farmer?.lng ?? 110.277,
      labelSide: farmer?.labelSide ?? ("top" as const),
    };
  });

  const titik: TitikJemput[] = [];
  let kini: { lat: number; lng: number } = buyer;
  let menit = BERANGKAT_MENIT;
  let totalKm = 0;
  const sisa = [...kandidat];

  while (sisa.length > 0) {
    sisa.sort((a, b) => haversineKm(kini, a) - haversineKm(kini, b));
    const next = sisa.shift()!;
    const jarakKm = haversineKm(kini, next) * ROAD_FACTOR;
    totalKm += jarakKm;
    menit += (jarakKm / KECEPATAN_KMH) * 60;
    titik.push({
      ...next,
      jarakKm,
      jamLabel: jamDariMenit(menit),
      urutan: titik.length + 1,
    });
    menit += 15 + 0.2 * next.kg;
    kini = next;
  }

  const jarakPulangKm = titik.length ? haversineKm(kini, buyer) * ROAD_FACTOR : 0;
  totalKm += jarakPulangKm;
  menit += (jarakPulangKm / KECEPATAN_KMH) * 60;
  return { titik, totalKm, jarakPulangKm, kembaliLabel: jamDariMenit(menit) };
}

const fmtKm = (km: number) =>
  km.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function VisualRute({ state, order }: { state: RuteState; order: Order }) {
  const buyer = useMemo(() => resolveOrderBuyer(state, order), [state, order]);
  const rute = useMemo(() => hitungTampilanRute(state, order), [state, order]);
  const titik = rute.titik;
  const activePrice = order.proposedPricePerKg || order.pricePerKg;

  const [putaran, setPutaran] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [selectedFarmerId, setSelectedFarmerId] = useState<string | null>(null);
  const [fase, setFase] = useState<{ ruas: number; progres: number; memuat: boolean; selesai: boolean }>({
    ruas: 0,
    progres: 0,
    memuat: false,
    selesai: false,
  });

  const elapsedOffsetRef = useRef(0);

  const ruasJarak = useMemo(() => {
    const pts = [buyer, ...titik, buyer];
    return pts.slice(1).map((p, i) => haversineKm(pts[i], p));
  }, [buyer, titik]);
  const totalUnit = ruasJarak.reduce((s, d) => s + d, 0) || 1;

  useEffect(() => {
    elapsedOffsetRef.current = 0;
    setIsPaused(false);
  }, [putaran, order.id, order.revision, titik.length, buyer.lat, buyer.lng]);

  useEffect(() => {
    if (titik.length === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setFase({ ruas: ruasJarak.length, progres: 1, memuat: false, selesai: true });
      return;
    }
    if (isPaused) return;

    const jadwal: { mulai: number; durasi: number; ruas: number; memuat: boolean }[] = [];
    let t = 350;
    ruasJarak.forEach((d, i) => {
      const durasi = Math.max(700, (d / totalUnit) * 8000);
      jadwal.push({ mulai: t, durasi, ruas: i, memuat: false });
      t += durasi;
      if (i < titik.length) {
        jadwal.push({ mulai: t, durasi: 1000, ruas: i, memuat: true });
        t += 1000;
      }
    });
    const totalDurasi = t + 200;
    if (elapsedOffsetRef.current >= totalDurasi) {
      setFase({ ruas: ruasJarak.length, progres: 1, memuat: false, selesai: true });
      return;
    }

    const startTimestamp = performance.now() - elapsedOffsetRef.current;
    let raf = 0;
    const tick = (now: number) => {
      const elapsed = now - startTimestamp;
      elapsedOffsetRef.current = elapsed;
      if (elapsed >= totalDurasi) {
        setFase({ ruas: ruasJarak.length, progres: 1, memuat: false, selesai: true });
        return;
      }
      const aktif = [...jadwal].reverse().find((j) => elapsed >= j.mulai) ?? jadwal[0];
      const progres = Math.min(1, Math.max(0, (elapsed - aktif.mulai) / aktif.durasi));
      setFase({ ruas: aktif.ruas, progres, memuat: aktif.memuat, selesai: false });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [putaran, isPaused, order.id, order.revision, titik.length, buyer.lat, buyer.lng]);

  const titikSelesai = fase.selesai ? titik.length : Math.min(titik.length, fase.ruas);
  const muatanKg = titik
    .slice(0, fase.selesai ? titik.length : fase.ruas + (fase.memuat ? 1 : 0))
    .reduce((s, t) => s + t.kg, 0);

  const statusTitik = useCallback(
    (i: number): string => {
      if (fase.selesai || i < fase.ruas) return "Selesai";
      if (i === fase.ruas && fase.memuat) return "Dijemput";
      if (i === fase.ruas) return "Truk menuju";
      return "Menunggu";
    },
    [fase.ruas, fase.memuat, fase.selesai],
  );

  if (titik.length === 0) {
    return (
      <p className="redup" style={{ fontWeight: 600 }}>
        Belum ada titik jemput karena semua petani keluar dari pesanan ini.
      </p>
    );
  }

  return (
    <div className="visual-rute">
      <PetaLeaflet
        buyer={buyer}
        titik={titik}
        pricePerKg={activePrice}
        fase={fase}
        muatanKg={muatanKg}
        statusTitik={statusTitik}
        selectedFarmerId={selectedFarmerId}
        onSelectFarmer={setSelectedFarmerId}
        focusTrigger={focusTrigger}
      />

      <div className="rute-ringkas">
        <strong>
          {fase.selesai ? titik.length : titikSelesai} dari {titik.length} titik selesai
        </strong>
        <span>
          Total {fmtKm(rute.totalKm)} km · estimasi kembali ±{rute.kembaliLabel}
        </span>
        <div className="rute-aksi">
          <button
            type="button"
            className="btn btn-kecil"
            onClick={() => {
              setSelectedFarmerId(null);
              setFocusTrigger((f) => f + 1);
            }}
          >
            Fokus semua
          </button>
          {!fase.selesai && (
            <button
              type="button"
              className="btn btn-kecil"
              aria-pressed={isPaused}
              onClick={() => setIsPaused((p) => !p)}
            >
              {isPaused ? "Lanjutkan animasi" : "Jeda animasi"}
            </button>
          )}
          <button
            type="button"
            className="btn btn-kecil"
            onClick={() => {
              elapsedOffsetRef.current = 0;
              setIsPaused(false);
              setPutaran((p) => p + 1);
            }}
          >
            Putar ulang rute
          </button>
        </div>
      </div>

      <ol className="timeline-jemput">
        {titik.map((t, i) => {
          const st = statusTitik(i);
          const aktif = selectedFarmerId === t.farmerId;
          const kelLain = t.groupId !== order.primaryGroupId;
          const namaKel = state.groups?.find((g) => g.id === t.groupId)?.name;
          const rincianBahan = order.quotas
            .filter((q) => q.farmerId === t.farmerId && q.status !== "keluar" && q.kg > 0)
            .map((q) => `${q.kg} kg ${COMMODITIES[q.commodity ?? order.commodity].label}`);
          return (
            <li
              key={t.farmerId}
              className={`timeline-item status-${st.toLowerCase().replace(" ", "-")}${aktif ? " terpilih" : ""}`}
            >
              <button
                type="button"
                className="timeline-btn"
                onClick={() => setSelectedFarmerId(t.farmerId)}
                title={`Lihat lokasi ${t.name} di peta`}
              >
                <span className="timeline-jam">{t.jamLabel}</span>
                <span className="timeline-titik" aria-hidden="true">
                  {st === "Selesai" ? "✓" : t.urutan}
                </span>
                <span className="timeline-isi">
                  <strong>
                    {t.name}
                    {kelLain && namaKel ? ` (${namaKel})` : ""}
                  </strong>
                  <span className="redup">
                    {" "}
                    · {rincianBahan.length > 1 ? rincianBahan.join(", ") : `${t.kg} kg`} · ruas {fmtKm(t.jarakKm)} km
                  </span>
                </span>
                <span className={`badge badge-jemput-${st.toLowerCase().replace(" ", "-")}`}>{st}</span>
              </button>
            </li>
          );
        })}
        <li className="timeline-item">
          <div className="timeline-static-row">
            <span className="timeline-jam">{rute.kembaliLabel}</span>
            <span className="timeline-titik timeline-titik-gudang" aria-hidden="true">
              M
            </span>
            <span className="timeline-isi">
              <strong>Kembali ke {buyer.name}</strong>
              <span className="redup"> · ruas {fmtKm(rute.jarakPulangKm)} km</span>
            </span>
            <span className="badge badge-info">{fase.selesai ? "Selesai" : "Menunggu"}</span>
          </div>
        </li>
      </ol>
    </div>
  );
}
