"use client";

// Bagian tampilan HP: peti hasil panen, pemilih pesanan, dan ikon menu bawah.

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { COMMODITIES, formatTanggal, getOrderItems, type Commodity, type Order } from "@/lib/types";

const KUERI_HP = "(max-width: 680px)";
function langganan(ubah: () => void) {
  const m = window.matchMedia(KUERI_HP);
  m.addEventListener("change", ubah);
  return () => m.removeEventListener("change", ubah);
}
export function useMobile() {
  return useSyncExternalStore(
    langganan,
    () => window.matchMedia(KUERI_HP).matches,
    () => false,
  );
}

const IKON = {
  pesanan: "M5 4h14v17H5zM9 9h6M9 13h6",
  kelompok: "M12 21v-9M12 13C12 8 8 6 4 6c0 5 3 8 8 7zM12 11c0-5 4-7 8-7 0 5-3 8-8 7z",
  belanja: "M3 4h3l2 11h10l2-8H7M9 18.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2M17 18.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2",
  riwayat: "M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5M12 8v4.5l3 2",
  tanam: "M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4",
  lokasi: "M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
  anggota: "M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 5.5a3.3 3.3 0 0 1 0 6.3M18 14.5c2 .8 3.2 2.7 3.5 5.5",
  akun: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c1-5 4-7 8-7s7 2 8 7",
  log: "M4 5h16v14H4zM7.5 9.5l3 2.5-3 2.5M13 15h4",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5.5M12 7.5v.1",
  lainnya: "M5 12h.1M12 12h.1M19 12h.1",
} as const;
export type NamaIkon = keyof typeof IKON;

export function Ikon({ nama }: { nama: NamaIkon }) {
  return (
    <svg className="ikon-nav" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={nama === "lainnya" ? 3.5 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d={IKON[nama]} />
    </svg>
  );
}

function daunIkat(tua: string, muda: string, tangkai: string) {
  return (
    <>
      <path d="M0 30V-6M0 18-16-8M0 18 16-8" stroke={tangkai} strokeWidth="6" strokeLinecap="round" />
      <path d="M-14 0C-34-4-36-22-28-34-12-32-6-14-14 0Z" fill={tua} />
      <path d="M14 0C34-4 36-22 28-34 12-32 6-14 14 0Z" fill={tua} />
      <path d="M0 2C-17-10-15-34 0-44 15-34 17-10 0 2Z" fill={muda} />
      <path d="M0 0V-32M-15-3-25-26M15-3 25-26" stroke={tangkai} strokeWidth="2" strokeLinecap="round" opacity=".7" />
    </>
  );
}

const BAHAN: Record<Commodity, ReactNode> = {
  kentang: (
    <>
      <ellipse rx="38" ry="27" fill="#cf9350" />
      <path d="M-36 8Q0 34 36 8A38 27 0 0 1-36 8Z" fill="#8f5a22" opacity=".55" />
      <ellipse cx="-12" cy="-12" rx="13" ry="6" fill="#f0c88b" opacity=".6" />
      <path d="M12-6h.1M-6 4h.1M22 6h.1" stroke="#7a4a18" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  tomat: (
    <>
      <ellipse cy="2" rx="33" ry="29" fill="#dc3b26" />
      <path d="M-31 10Q0 36 31 10A33 29 0 0 1-31 10Z" fill="#9c1f12" opacity=".55" />
      <ellipse cx="-13" cy="-9" rx="9" ry="5" fill="#ff9d84" opacity=".8" />
      <path d="M0-20-17-24-7-28-3-38 4-28 17-25Z" fill="#3f9142" />
    </>
  ),
  "cabai-rawit": (
    <>
      <path d="M20-20C34 6 6 30-36 26-10 20-2 4 2-16Z" fill="#dc2f1f" />
      <path d="M16-8C16 8 0 20-18 23" stroke="#ff8f78" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".7" />
      <path d="M0-14Q10-26 22-19L18-13Q9-17 2-9Z" fill="#3f9142" />
      <path d="M12-21Q14-31 22-34" stroke="#3f9142" strokeWidth="5" strokeLinecap="round" fill="none" />
    </>
  ),
  "bawang-merah": (
    <>
      <path d="M0-34C4-20 30-16 30 6 30 22 16 28 0 28S-30 22-30 6C-30-16-4-20 0-34Z" fill="#a83a6b" />
      <path d="M0-30C-4-10-14 0-10 27M0-30C4-10 14 0 10 27" stroke="#e08fb1" strokeWidth="2.5" fill="none" />
      <path d="M-6 28-8 34M0 28V35M6 28 8 34" stroke="#e8d2b0" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  wortel: (
    <>
      <path d="M-26-12C-20-30 8-26 14-14L42 26C20 24-22 14-26-12Z" fill="#f0832a" />
      <path d="M-8-8 0-14M4 4 13-3M17 14 23 8" stroke="#b9560f" strokeWidth="3" strokeLinecap="round" />
      <path d="M-18-20C-34-24-36-36-32-42-22-40-14-32-14-22ZM-13-22C-18-36-8-44 0-46 2-36-2-26-9-21Z" fill="#4fa446" />
    </>
  ),
  "jagung-manis": (
    <>
      <path d="M0-40C18-34 20 10 0 30-20 10-18-34 0-40Z" fill="#f7c93c" />
      <path d="M-9-24H9M-13-13H13M-14-2H14M-12 9H12M0-36V24M-7-30V18M7-30V18" stroke="#d29a13" strokeWidth="2" />
      <path d="M0 34C-30 26-30-6-22-18-16 2-8 14 0 34ZM0 34C30 26 30-6 22-18 16 2 8 14 0 34Z" fill="#5fae45" />
    </>
  ),
  buncis: (
    <g fill="none" strokeLinecap="round">
      <path d="M-34-14Q0 16 36-8" stroke="#3f8f3c" strokeWidth="12" />
      <path d="M-30 8Q4 34 34 12" stroke="#62ad4a" strokeWidth="12" />
      <path d="M-24-28Q8-12 30-28" stroke="#7cc25c" strokeWidth="11" />
      <path d="M-16-3H-15.9M2 2H2.1M18-1H18.1" stroke="#a5d98a" strokeWidth="6" />
    </g>
  ),
  bayam: daunIkat("#2c7a3d", "#46994a", "#c8e6a0"),
  kangkung: daunIkat("#3f9a55", "#63b765", "#dcefb4"),
  "sawi-hijau": daunIkat("#5aa93f", "#8cc951", "#f1f7dc"),
};

export function GambarBahan({ commodity, className = "gambar-bahan" }: { commodity: Commodity; className?: string }) {
  return (
    <svg className={className} viewBox="-48 -50 96 96" aria-hidden="true">
      {BAHAN[commodity]}
    </svg>
  );
}

const TUMPUKAN: [number, number, number, number][] = [
  [100, 82, -14, 1.05],
  [292, 84, 12, 1.05],
  [168, 64, 8, 1.05],
  [230, 72, -10, 1.05],
  [136, 98, 14, 0.95],
  [262, 100, -6, 0.95],
  [200, 98, 4, 1],
];

/** Peti kayu berisi bahan yang benar-benar ada di pesanan. */
export function PetiPanen({ bahan }: { bahan: Commodity[] }) {
  return (
    <svg className="peti-panen" viewBox="0 0 390 206" aria-hidden="true">
      {(bahan.length ? TUMPUKAN : []).map(([x, y, putar, skala], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${putar}) scale(${skala})`}>
          {BAHAN[bahan[i % bahan.length]]}
        </g>
      ))}
      <path d="M44 102H346L332 220H58Z" fill="#a96a2c" />
      <path d="M40 100H350V130H43Z" fill="#dda052" />
      <path d="M48 140H342L339 168H51Z" fill="#cf8f42" />
      <path d="M53 178H337L334 206H56Z" fill="#c08036" />
      <path d="M62 100H84L94 220H74ZM306 100H328L316 220H296Z" fill="#8a5420" />
      <path d="M75 115h.1M316 115h.1M80 154h.1M311 154h.1" stroke="#5b3510" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

const LANGKAH = ["Ketua", "Petani", "Harga", "Kontrak", "Kirim"];
const LANGKAH_AKTIF: Partial<Record<Order["status"], number>> = {
  "menunggu-persetujuan-ketua": 0,
  "menunggu-kuota": 1,
  "menunggu-konfirmasi-pembeli": 1,
  "menunggu-ketua": 2,
  "menunggu-kontrak": 3,
  "kontrak-terbit": 4,
};

/** Jejak pesanan: siapa yang sudah menjawab dan giliran siapa sekarang. */
function JejakPesanan({ order }: { order: Order }) {
  const kini = order.deliveryStatus === "diterima" ? LANGKAH.length : LANGKAH_AKTIF[order.status];
  if (kini === undefined) return null;
  return (
    <ol className="jejak" aria-label="Jejak pesanan">
      {LANGKAH.map((nama, i) => (
        <li key={nama} className={i < kini ? "lewat" : i === kini ? "kini" : ""} aria-current={i === kini ? "step" : undefined}>
          {nama}
          {i < kini && <span className="visually-hidden"> selesai</span>}
        </li>
      ))}
    </ol>
  );
}

const kgTeks = (kg: number) => `${kg.toLocaleString("id-ID")} kg`;

/** Kepala pesanan di HP: jumlah, bahan, jadwal, nilai, status, dan petinya. */
export function KepalaPesanan({
  order,
  items,
  keterangan,
  lencana,
}: {
  order: Order;
  items: { commodity: Commodity; totalKg: number }[];
  keterangan: string;
  lencana: ReactNode;
}) {
  const total = items.reduce((s, i) => s + i.totalKg, 0);
  return (
    <header className="kepala-pesanan">
      <div className="kepala-lencana">{lencana}</div>
      <h2>
        {items.length === 1
          ? `${kgTeks(total)} ${COMMODITIES[items[0].commodity].label}`
          : items.length
            ? `${kgTeks(total)}, ${items.length} bahan`
            : "Tidak ada kuota"}
      </h2>
      {items.length > 1 && (
        <p>{items.map((i) => `${COMMODITIES[i.commodity].label} ${kgTeks(i.totalKg)}`).join(", ")}</p>
      )}
      <p>{keterangan}</p>
      <p className="kepala-nomor">
        {order.id}, revisi {order.revision}
        {order.contractNo ? `, kontrak ${order.contractNo}` : ""}
      </p>
      <JejakPesanan order={order} />
      <PetiPanen bahan={items.map((i) => i.commodity)} />
    </header>
  );
}

function labelRingkas(order: Order) {
  const items = getOrderItems(order);
  return items.length === 1 ? COMMODITIES[items[0].commodity].label : `${items.length} bahan`;
}

/** Desktop: semua kartu berurutan. HP: satu pesanan sekali lihat agar halaman tidak memanjang. */
export function DaftarPesanan({
  orders,
  riwayat = false,
  perluAksi,
  render,
}: {
  orders: Order[];
  riwayat?: boolean;
  perluAksi?: (order: Order) => boolean;
  render: (order: Order) => ReactNode;
}) {
  const mobile = useMobile();
  const [pilih, setPilih] = useState(() => (riwayat ? "" : (orders.find((o) => perluAksi?.(o)) ?? orders[0]).id));
  const barisRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // Geser baris pilihan saja (bukan halaman) agar pesanan aktif selalu terlihat.
    const baris = barisRef.current;
    const aktif = baris?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (baris && aktif) baris.scrollLeft = aktif.offsetLeft - (baris.clientWidth - aktif.offsetWidth) / 2;
  }, [pilih, mobile]);
  if (!mobile) return <>{orders.map(render)}</>;

  const terpilih = orders.find((o) => o.id === pilih);
  if (riwayat && !terpilih) {
    return (
      <ul className="daftar-riwayat">
        {orders.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => setPilih(o.id)}>
              <GambarBahan commodity={getOrderItems(o)[0]?.commodity ?? o.commodity} />
              <span>
                <strong>
                  {labelRingkas(o)}, {kgTeks(o.totalKg)}
                </strong>
                <small>
                  {o.id}, {formatTanggal(o.deliveryDate)}
                </small>
              </span>
              <span className={`badge ${o.status === "gagal" ? "badge-gagal" : "badge-disetujui"}`}>
                {o.status === "gagal" ? "Batal" : "Diterima"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="deck-pesanan">
      {riwayat ? (
        <div className="deck-pilih">
          <button type="button" onClick={() => setPilih("")}>
            Kembali ke semua riwayat
          </button>
        </div>
      ) : (
        orders.length > 1 && (
          <div className="deck-pilih" ref={barisRef} role="group" aria-label="Pilih pesanan">
            {orders.map((o) => {
              const aktif = o === (terpilih ?? orders[0]);
              return (
                <button key={o.id} type="button" aria-pressed={aktif} onClick={() => setPilih(o.id)}>
                  {labelRingkas(o)} {kgTeks(o.totalKg)}
                  {perluAksi?.(o) && <span className="deck-perlu">Perlu dijawab</span>}
                </button>
              );
            })}
          </div>
        )
      )}
      {render(terpilih ?? orders[0])}
    </div>
  );
}

/** Di HP isi dilipat; di desktop tampil seperti biasa. */
export function Lipat({
  judul,
  buka = false,
  kartu = false,
  children,
}: {
  judul: string;
  buka?: boolean;
  kartu?: boolean;
  children: ReactNode;
}) {
  const mobile = useMobile();
  if (!mobile) return <>{children}</>;
  return (
    <details className={`lipat${kartu ? " lipat-kartu" : ""}`} open={buka || undefined}>
      <summary>{judul}</summary>
      <div className="lipat-isi">{children}</div>
    </details>
  );
}
