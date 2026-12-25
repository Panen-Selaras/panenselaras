"use client";

// Daftar pesanan dan rinciannya, dipakai semua peran.

import { useState, type ReactNode } from "react";
import { hargaCatering, hargaKetua, kgTeks, namaPesanan, rincianHarga, statusPesanan, susunKartu, tanggalPanjang, besar } from "@/lib/kartu";
import { buatKontrak, getPriceForCommodity, hitungBagiHasil } from "@/lib/client-tools";
import { COMMODITIES, formatRupiah, getOrderItems, isOrderHistory, type Commodity, type Order, type ScopedAppState } from "@/lib/types";
import LokasiPanen from "../../LokasiPanen";
import { DELIVERY_STEPS, teksBersih } from "../PortalShared";
import { Lajur, SisaWaktu, Tombol, warna, type Portal } from "./Dasar";
import { TanyaHarga } from "./TanyaHarga";

const LANGKAH = ["Ketua", "Petani", "Harga", "Kontrak", "Kirim"];
const LANGKAH_KINI: Record<Order["status"], number> = {
  "menunggu-persetujuan-ketua": 0,
  "menunggu-kuota": 1,
  "menunggu-konfirmasi-pembeli": 1,
  "menunggu-ketua": 2,
  "menunggu-kontrak": 3,
  "kontrak-terbit": 4,
  gagal: -1,
};
const STATUS_KUOTA = { menunggu: "Menunggu", disetujui: "Setuju", keluar: "Keluar" } as const;

/** Tahap pengiriman yang berlaku untuk akun ini: kelompok sendiri, atau keseluruhan pesanan. */
function pengiriman(order: Order, state: ScopedAppState) {
  const { role, groupId } = state.user;
  if (role === "petani") return state.farmerOrderMeta?.[order.id]?.myGroupDeliveryStatus ?? order.deliveryStatus;
  if (role === "ketua" && groupId) return order.groupSubmissions?.[groupId]?.deliveryStatus ?? order.deliveryStatus;
  return order.deliveryStatus;
}
const tanggalPendek = (t: string) => new Date(t.slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" });
const status = (order: Order, state: ScopedAppState) => statusPesanan(order, pengiriman(order, state));

/** Petani hanya melihat bagiannya sendiri. */
function bagianSaya(order: Order, state: ScopedAppState): { bahan: Commodity[]; nama: string } {
  if (state.user.role !== "petani") return { bahan: getOrderItems(order).map((i) => i.commodity), nama: besar(namaPesanan(order)) };
  const milik = order.quotas.filter((q) => q.status !== "keluar" && q.kg > 0);
  if (!milik.length) return { bahan: [order.commodity], nama: "Tidak ikut memasok" };
  const total = kgTeks(milik.reduce((s, q) => s + q.kg, 0));
  const bahan = milik.map((q) => q.commodity ?? order.commodity);
  return { bahan, nama: bahan.length === 1 ? `${total} ${COMMODITIES[bahan[0]].label.toLowerCase()}` : `${total}, ${bahan.length} bahan` };
}

export function BarisPesanan({ orders, state, buka }: { orders: Order[]; state: ScopedAppState; buka: (id: string) => void }) {
  return (
    <ul className="hp-daftar">
      {orders.map((o) => {
        const { bahan, nama } = bagianSaya(o, state);
        return (
          <li key={o.id}>
            <button type="button" style={warna(bahan[0])} onClick={() => buka(o.id)}>
              <Lajur bahan={bahan.slice(0, 2)} />
              <span>
                <b>{nama}</b>
                {status(o, state)}
              </span>
              <span>{tanggalPendek(o.deliveryDate)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Konfirmasi yang baru muncul digulir ke tengah layar. */
const keTengah = (el: HTMLElement | null) => el?.scrollIntoView({ block: "center" });

function cetakKontrak(order: Order, ringkasan: string) {
  const lembar = document.createElement("section");
  lembar.className = "ps-contract";
  for (const [tag, teks] of [
    ["h1", `PanenSelaras • ${order.contractNo}`],
    ["p", ringkasan],
    ["p", `Simulasi pengadaan • ${order.id} • Data demo`],
  ]) {
    const el = document.createElement(tag);
    el.textContent = teks;
    lembar.append(el);
  }
  document.body.append(lembar);
  try {
    window.print();
  } finally {
    lembar.remove();
  }
}

/** Kepala berwarna untuk layar rincian, dengan tombol kembali. */
export function KepalaRinci({ bahan, judul, kembali, children }: { bahan: Commodity[]; judul: string; kembali: () => void; children?: ReactNode }) {
  return (
    <header className="hp-kepala" style={warna(bahan[0])}>
      <button type="button" className="hp-kembali" onClick={kembali}>
        Kembali
      </button>
      <h1>{judul}</h1>
      {children}
      <Lajur bahan={bahan} />
    </header>
  );
}

export function RincianPesanan({
  order,
  state,
  portal,
  kembali,
  jawab,
}: {
  order: Order;
  state: ScopedAppState;
  portal: Portal;
  kembali: () => void;
  /** Membuka kartu pesanan ini; tidak ada bila rincian dibuka dari kartunya. */
  jawab?: (idKartu: string) => void;
}) {
  const { act, busy } = portal;
  const [mode, setMode] = useState<"" | "tawar" | "batal">("");
  const { role, groupId } = state.user;
  const petani = role === "petani";
  const { bahan, nama } = bagianSaya(order, state);
  const pembeli = state.buyers?.find((b) => b.id === order.buyerId) ?? state.buyer;
  const meta = state.farmerOrderMeta?.[order.id];
  const luar = state.ketuaOrderMeta?.[order.id];
  const subs = Object.values(order.groupSubmissions ?? {});
  const subSaya = groupId ? order.groupSubmissions?.[groupId] : undefined;
  const kartu = susunKartu(state).filter((k) => k.orderId === order.id);
  const kelompok = (id: string) => state.groups.find((g) => g.id === id)?.name ?? id;
  const kini = order.deliveryStatus === "diterima" ? LANGKAH.length : LANGKAH_KINI[order.status];
  const kirim = pengiriman(order, state);
  const langkahKirim = DELIVERY_STEPS.findIndex((d) => d.key === kirim);
  const kontrak = buatKontrak(order, pembeli, state.farmers, state.groups);
  const nilai = petani
    ? order.quotas.filter((q) => q.status !== "keluar").reduce((s, q) => s + q.kg * getPriceForCommodity(order, q.commodity ?? order.commodity, q), 0)
    : hitungBagiHasil(order.quotas, order).totalNilai;

  const hargaSaya = role === "ketua" ? hargaKetua(order, groupId) : hargaCatering(order);
  const bisaTawar =
    hargaSaya.length > 0 &&
    ((role === "ketua" && (order.status === "menunggu-kuota" || order.status === "menunggu-kontrak") && !subSaya?.negotiationPendingBuyer) ||
      (role === "pembeli" && order.status === "menunggu-kuota" && !subs.some((s) => s.negotiationPendingBuyer)));
  const bisaBatal =
    role === "pembeli" &&
    (order.status === "menunggu-persetujuan-ketua" || (order.status === "menunggu-kuota" && !subs.some((s) => s.negotiationPendingBuyer)));

  async function kirimAksi(body: Record<string, unknown>, teks: string) {
    if (await act(body, teks)) {
      setMode("");
      window.scrollTo({ top: 0 });
    }
  }

  if (mode === "tawar" && bisaTawar) {
    return (
      <TanyaHarga
        bahan={hargaSaya}
        konteks={role === "ketua" ? "Harga baru untuk petani dan catering" : "Harga yang Anda harapkan"}
        busy={busy}
        kembali={() => setMode("")}
        catatanAwal={role === "ketua" ? subSaya?.note : ""}
        tanyaAkhir="Kirim tawaran ini?"
        tombolKirim={() => "Kirim tawaran"}
        kirim={(harga, catatan) =>
          void kirimAksi(
            role === "ketua"
              ? { type: "chairmanNegotiate", orderId: order.id, itemPrices: harga, note: catatan }
              : { type: "buyerNegotiateDecision", orderId: order.id, decision: "counter", expectedPrices: harga, feedback: catatan },
            role === "ketua" ? "Tawaran dikirim. Menunggu catering." : "Tawaran dikirim ke ketua dan petani.",
          )
        }
      />
    );
  }

  return (
    <article className="hp-rinci">
      <KepalaRinci bahan={bahan} judul={nama} kembali={kembali}>
        <p className="hp-konteks">{status(order, state)}</p>
      </KepalaRinci>
      <div className="hp-isi">
        {jawab && kartu.map((k) => (
          <Tombol key={k.id} utama onClick={() => jawab(k.id)}>
            Jawab: {k.tanya}
          </Tombol>
        ))}

        {kini >= 0 && (
          <ol className="hp-jejak" aria-label="Jejak pesanan">
            {LANGKAH.map((l, i) => (
              <li key={l} className={i < kini ? "lewat" : i === kini ? "kini" : ""} aria-current={i === kini ? "step" : undefined}>
                {l}
                {i < kini && <span className="hp-baca"> selesai</span>}
              </li>
            ))}
          </ol>
        )}

        <dl className="hp-fakta">
          <div>
            <dt>{petani ? "Hasil untuk Anda" : "Nilai"}</dt>
            <dd>{formatRupiah(nilai)}</dd>
          </div>
          <div>
            <dt>Kirim</dt>
            <dd>{tanggalPanjang(order.deliveryDate)}</dd>
          </div>
          <div>
            <dt>Untuk</dt>
            <dd>{meta?.buyerName ?? pembeli.name}</dd>
          </div>
          {order.originalTotalKg && order.originalTotalKg !== order.totalKg && !petani ? (
            <div>
              <dt>Diminta semula</dt>
              <dd>{kgTeks(order.originalTotalKg)}</dd>
            </div>
          ) : null}
        </dl>
        {order.status === "menunggu-persetujuan-ketua" && order.chairDeadlineAt && <SisaWaktu batas={order.chairDeadlineAt} />}
        {order.status === "menunggu-kuota" && order.quotaDeadlineAt && <SisaWaktu batas={order.quotaDeadlineAt} />}

        {order.status === "kontrak-terbit" && (
          <section>
            <h2>Pengiriman{role === "ketua" || petani ? " kelompok Anda" : ""}</h2>
            <ol className="hp-tahap">
              {DELIVERY_STEPS.map((d, i) => (
                <li key={d.key} className={i < langkahKirim || kirim === "diterima" ? "lewat" : i === langkahKirim ? "kini" : ""} aria-current={i === langkahKirim ? "step" : undefined}>
                  <b>{d.title.replace(/^\d+\. /, "")}</b>
                  {d.desc}
                </li>
              ))}
            </ol>
            {meta?.myPickupOrder && (
              <p>
                Dijemput urutan ke-{meta.myPickupOrder} dari {meta.totalPickupStops}, pukul {meta.myPickupTime}. Siapkan panen di tepi jalan desa.
              </p>
            )}
          </section>
        )}

        {!petani && (
          <section>
            <h2>Bahan</h2>
            <ul className="hp-baris">
              {rincianHarga(order).map((r) => (
                <li key={r.nama}>
                  <span>{r.nama}</span>
                  <b>{r.harga}</b>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!petani && subs.length > 0 && (
          <section>
            <h2>Kelompok</h2>
            <ul className="hp-baris">
              {subs.map((s) => (
                <li key={s.groupId}>
                  <span>
                    {kelompok(s.groupId)}
                    <small>
                      {Object.entries(s.itemPrices).map(([c, p]) => `${COMMODITIES[c as Commodity]?.label ?? c} ${formatRupiah(Number(p))}`).join(", ")}
                      {s.note ? ` Catatan: ${s.note}` : ""}
                    </small>
                  </span>
                  <b>
                    {order.status === "kontrak-terbit"
                      ? (DELIVERY_STEPS.find((d) => d.key === (s.deliveryStatus === "belum" ? "disiapkan" : s.deliveryStatus))?.title.replace(/^\d+\. /, "") ?? "")
                      : !s.orderAccepted
                        ? "Belum menerima"
                        : s.negotiationPendingBuyer
                          ? "Menunggu catering"
                          : s.status === "diajukan"
                            ? "Harga dikirim"
                            : "Pesanan diterima"}
                  </b>
                </li>
              ))}
            </ul>
          </section>
        )}

        {order.quotas.length > 0 && (
          <section>
            <h2>{petani ? "Bagian Anda" : "Petani"}</h2>
            <ul className="hp-baris">
              {order.quotas.map((q, i) => {
                const c = q.commodity ?? order.commodity;
                const harga = getPriceForCommodity(order, c, q);
                const petaniNya = state.farmers.find((f) => f.id === q.farmerId);
                return (
                  <li key={`${q.farmerId}-${c}-${i}`}>
                    <span>
                      {petani ? COMMODITIES[c].label : (petaniNya?.name ?? "Petani mitra")}
                      <small>
                        {petani ? "" : `${COMMODITIES[c].label} `}
                        {kgTeks(q.kg)}, {formatRupiah(harga)}/kg
                        {q.addedKg ? `. Termasuk ${kgTeks(q.addedKg)} tambahan dari petani lain` : ""}
                      </small>
                    </span>
                    <b>{STATUS_KUOTA[q.status]}</b>
                  </li>
                );
              })}
            </ul>
            {petani && meta && meta.otherFarmersCount > 0 && <p>Dipasok bersama {meta.otherFarmersCount} petani lain.</p>}
            {luar && luar.externalFarmersCount > 0 && (
              <p>
                {luar.externalFarmersCount} petani dari kelompok lain ikut memasok {kgTeks(luar.externalKg)}.
              </p>
            )}
          </section>
        )}

        {state.farmers.length > 0 && order.quotas.some((q) => q.status !== "keluar" && q.kg > 0) && (
          <section>
            <h2>Lokasi</h2>
            <LokasiPanen state={state} order={order} bagian={petani ? "peta" : "semua"} />
          </section>
        )}

        {(order.aiSummary || order.buyerFeedback || (!petani && order.status !== "gagal")) && (
          <details className="hp-lipat">
            <summary>Catatan dan kontrak</summary>
            {order.aiSummary && <p>{teksBersih(order.aiSummary)}</p>}
            {order.buyerFeedback && <p>Pesan catering: {order.buyerFeedback}</p>}
            {!petani && <p>{kontrak.ringkasan}</p>}
            <p>
              {order.id}, revisi {order.revision}
              {order.contractNo ? `, kontrak ${order.contractNo}` : ""}
            </p>
          </details>
        )}

        {role === "pembeli" && order.contractNo && <Tombol onClick={() => cetakKontrak(order, kontrak.ringkasan)}>Cetak kontrak (PDF)</Tombol>}
        {bisaTawar && jawab && <Tombol disabled={busy} onClick={() => setMode("tawar")}>Tawar harga</Tombol>}
        {bisaBatal &&
          (mode === "batal" ? (
            <div className="hp-yakin" ref={keTengah} role="group" aria-label="Batalkan pesanan ini?">
              <p>
                <b>Batalkan pesanan ini?</b> Stok petani dilepas dan tidak bisa diurungkan.
              </p>
              <div className="hp-tombol">
                <Tombol onClick={() => setMode("")}>Tidak jadi</Tombol>
                <Tombol
                  utama
                  disabled={busy}
                  onClick={() =>
                    void kirimAksi(
                      order.status === "menunggu-kuota"
                        ? { type: "buyerNegotiateDecision", orderId: order.id, decision: "reject" }
                        : { type: "cancelPending", orderId: order.id },
                      "Pesanan dibatalkan. Stok dilepas.",
                    )
                  }
                >
                  Ya, batalkan
                </Tombol>
              </div>
            </div>
          ) : (
            <Tombol disabled={busy} onClick={() => setMode("batal")}>
              Batalkan pesanan
            </Tombol>
          ))}
      </div>
    </article>
  );
}

export function PesananHP({
  state,
  portal,
  judul = "Pesanan",
  buka,
  setBuka,
  jawab,
  kosong,
  children,
}: {
  state: ScopedAppState;
  portal: Portal;
  judul?: string;
  buka: string;
  setBuka: (id: string) => void;
  jawab: (idKartu: string) => void;
  kosong: string;
  children?: ReactNode;
}) {
  const [selesai, setSelesai] = useState(false);
  const order = state.orders.find((o) => o.id === buka);
  if (order) return <RincianPesanan order={order} state={state} portal={portal} kembali={() => setBuka("")} jawab={jawab} />;
  const orders = state.orders.filter((o) => isOrderHistory(o) === selesai);
  const jumlah = (s: boolean) => state.orders.filter((o) => isOrderHistory(o) === s).length;
  return (
    <section className="hp-isi">
      <h1>{judul}</h1>
      <div className="hp-saklar" role="group" aria-label="Pilih daftar">
        {[false, true].map((s) => (
          <button key={String(s)} type="button" aria-pressed={selesai === s} onClick={() => setSelesai(s)}>
            {s ? "Selesai" : "Berjalan"} {jumlah(s)}
          </button>
        ))}
      </div>
      {orders.length ? (
        <BarisPesanan
          orders={orders}
          state={state}
          buka={(id) => {
            setBuka(id);
            window.scrollTo({ top: 0 });
          }}
        />
      ) : (
        <p>{selesai ? "Belum ada pesanan yang selesai." : kosong}</p>
      )}
      {state.notifications.length > 0 && (
        <details className="hp-lipat">
          <summary>Kabar terbaru</summary>
          <ul className="hp-baris">
            {state.notifications.slice(-5).reverse().map((n) => (
              <li key={n.id}>
                <span>{teksBersih(n.text)}</span>
                <time dateTime={n.time}>{new Date(n.time).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</time>
              </li>
            ))}
          </ul>
        </details>
      )}
      {children}
    </section>
  );
}
