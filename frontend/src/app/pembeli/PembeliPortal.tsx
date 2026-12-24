"use client";
import { ScheduleSummary, Procurement } from "../components/Review";
import { readGuestCart, saveGuestCart } from "./guestCart";
import Belanja, { type ShoppingLine } from "./Belanja";

import { useEffect, useState } from "react";
import {
  COMMODITIES,
  COMMODITY_KEYS,
  formatOrderSummaryLabel,
  formatRupiah,
  formatTanggal,
  getOrderItems,
  isOrderHistory,
  type Commodity,
  type Order,
  type Schedule,
} from "@/lib/types";
import { buatKontrak, getPriceForCommodity, hitungBagiHasil } from "@/lib/client-tools";
import LokasiPanen, { kelompokkanDesa, PetaDesa } from "../LokasiPanen";
import { DaftarPesanan, KepalaPesanan, Lipat, useMobile } from "../components/Panen";
import { KartuTanam, Kios, RakStok, RingkasHP } from "../components/PanenHP";
import {
  Angka,
  BadgeStatus,
  Confetti,
  computeGates,
  DeadlineBadge,
  DELIVERY_STEPS,
  EmptyState,
  FieldArt,
  GateSummaryBox,
  LOCATION_PRESETS,
  NotifSidebarList,
  PortalErrorState,
  PortalFooter,
  PortalHeader,
  PortalLoadingState,
  PortalTabs,
  ToastModal,
  usePortalState,
  WeatherGrid,
} from "../components/PortalShared";

type PembeliTab = "pesanan" | "riwayat" | "tanam" | "lokasi" | "kelompok" | "belanja";

/** Pesanan yang sedang menunggu keputusan pembeli. */
function pembeliPerluAksi(order: Order) {
  return (
    order.status === "menunggu-konfirmasi-pembeli" ||
    order.status === "menunggu-kontrak" ||
    (order.status === "kontrak-terbit" && order.deliveryStatus === "dalam-perjalanan") ||
    (order.status !== "gagal" && Object.values(order.groupSubmissions ?? {}).some((s) => s.negotiationPendingBuyer))
  );
}

interface OrderDraftItem {
  commodity: Commodity;
  totalKg: number;
  pricePerKg: number;
}

export default function PembeliPortal({ initialTab = "pesanan" }: { initialTab?: PembeliTab }) {
  const { state, loading, loadError, busy, toast, setToast, confetti, act, logout, reload } =
    usePortalState("pembeli");
  const mobile = useMobile();
  const [tab, setTab] = useState<PembeliTab>(initialTab);
  const [shopping, setShopping] = useState<ShoppingLine[]>([]);

  useEffect(() => {
    if (!state) return;
    const draft = readGuestCart();
    if (draft.length) {
      setShopping(draft);
      setTab("belanja");
      saveGuestCart([]);
    }
  }, [state?.user.id]);

  const [orderItems, setOrderItems] = useState<OrderDraftItem[]>([
    { commodity: "cabai-rawit", totalKg: 120, pricePerKg: COMMODITIES["cabai-rawit"].defaultPrice },
  ]);
  const [fDate, setFDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 3600000);
    d.setUTCDate(d.getUTCDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [responseWindowMinutes, setResponseWindowMinutes] = useState(120);

  const [sCommodity, setSCommodity] = useState<Commodity>("tomat");
  const [sWeekly, setSWeekly] = useState(80);
  const [buyerFeedbacks, setBuyerFeedbacks] = useState<Record<string, string>>({});
  const [expectedItemPrices, setExpectedItemPrices] = useState<Record<string, Partial<Record<Commodity, number>>>>({});
  const [openEarlyNego, setOpenEarlyNego] = useState<Record<string, boolean>>({});

  const [locLat, setLocLat] = useState(-7.562);
  const [locLng, setLocLng] = useState(110.274);
  const [locLabel, setLocLabel] = useState("");

  useEffect(() => {
    if (state) {
      setLocLat(state.buyer.lat);
      setLocLng(state.buyer.lng);
      setLocLabel(state.buyer.address);
    }
  }, [state?.buyer.lat, state?.buyer.lng, state?.buyer.address]);

  if (loading && !state) {
    return <PortalLoadingState label="Memuat Portal Pembeli Usaha Catering..." />;
  }

  if (!state && loadError) {
    return (
      <PortalErrorState
        title="Gagal memuat Portal Pembeli Usaha Catering"
        message={loadError}
        onRetry={() => void reload()}
        busy={busy}
      />
    );
  }

  const gates = computeGates(state);
  if (!state || !gates) {
    return (
      <PortalErrorState
        title="Data Portal Pembeli belum siap"
        message="Server tidak mengembalikan data pengadaan untuk akun ini. Coba muat ulang atau masuk kembali."
        onRetry={() => void reload()}
        busy={busy}
      />
    );
  }

  const farmerName = (id: string) => state.farmers.find((f) => f.id === id)?.name ?? "Petani mitra";
  const groupName = (id: string) => state.groups.find((g) => g.id === id)?.name ?? id;
  const activeOrders = state.orders.filter((o) => !isOrderHistory(o));
  const historyOrders = state.orders.filter((o) => isOrderHistory(o));
  const totalNilaiAktif = activeOrders.reduce((s, o) => s + hitungBagiHasil(o.quotas, o).totalNilai, 0);
  const selesaiDiambilCount = historyOrders.filter((o) => o.deliveryStatus === "diterima").length;
  const terdekat = state.groupSupplySummary[0];

  const invalidWeight = (kg: number) => !Number.isSafeInteger(kg) || kg < 1;
  const hasInvalidWeight = orderItems.some((item) => invalidWeight(item.totalKg));
  const draftTotalKg = orderItems.reduce((s, it) => s + (Number(it.totalKg) || 0), 0);
  const draftTotalNilai = orderItems.reduce(
    (s, it) => s + (Number(it.totalKg) || 0) * (Number(it.pricePerKg) || 0),
    0,
  );

  function addDraftItem() {
    const used = new Set(orderItems.map((i) => i.commodity));
    const next = COMMODITY_KEYS.find((k) => !used.has(k)) ?? COMMODITY_KEYS[0];
    setOrderItems((prev) => [
      ...prev,
      { commodity: next, totalKg: 50, pricePerKg: COMMODITIES[next].defaultPrice },
    ]);
  }

  function updateDraftItem(idx: number, patch: Partial<OrderDraftItem>) {
    setOrderItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function removeDraftItem(idx: number) {
    setOrderItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  function renderOrderCard(order: Order, isHistoryView = false) {
    const items = getOrderItems(order);
    const bagiHasil = hitungBagiHasil(order.quotas, order);
    const kontrak = buatKontrak(order, state!.buyer, state!.farmers, state!.groups);
    const curDelivIdx = DELIVERY_STEPS.findIndex((s) => s.key === order.deliveryStatus);
    const aktifQuotas = order.quotas.filter((q) => q.status !== "keluar");
    const setujuCount = aktifQuotas.filter((q) => q.status === "disetujui").length;
    const terkumpulKg = aktifQuotas.reduce((s, q) => s + q.kg, 0);
    const kurangKg = Math.max(0, order.totalKg - terkumpulKg);
    const submissions = Object.values(order.groupSubmissions ?? {});

    const getExpectedPrice = (c: Commodity, fallback: number) =>
      expectedItemPrices[order.id]?.[c] ?? order.buyerExpectedPrices?.[c] ?? fallback;

    const buildExpectedPayload = (): Partial<Record<Commodity, number>> => {
      const payload: Partial<Record<Commodity, number>> = {};
      for (const it of items) {
        payload[it.commodity] = getExpectedPrice(it.commodity, it.proposedPricePerKg || it.pricePerKg);
      }
      return payload;
    };

    const pendingNegoSubs = submissions.filter((s) => s.negotiationPendingBuyer);

    const perluAksi = pembeliPerluAksi(order);
    // Di HP, keputusan yang ditunggu tampil lebih dulu daripada peta.
    const petaDiAtas = mobile && !perluAksi;
    const peta = !isHistoryView && state!.farmers.length > 0 && (
      <div className="ps-divider-row blok-lokasi">
        <h3 className="sub-judul">Lokasi catering dan desa pemasok</h3>
        <LokasiPanen state={state!} order={order} bagian={mobile ? "peta" : "semua"} />
      </div>
    );
    const lencana = (
      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", alignItems: "center" }}>
              {order.status === "menunggu-persetujuan-ketua" && (
                <DeadlineBadge label="Batas ketua" deadlineAt={order.chairDeadlineAt} />
              )}
              {order.status === "menunggu-kuota" && <DeadlineBadge deadlineAt={order.quotaDeadlineAt} />}
              {order.usedBackupGroup && <span className="badge badge-info">Lintas Kelompok Desa</span>}
              {isHistoryView && order.deliveryStatus === "diterima" ? (
                <BadgeStatus status="diterima" />
              ) : (
                <BadgeStatus status={order.status} />
              )}
              {order.contractNo && (
                <button
                  type="button"
                  className="btn btn-kecil"
                  onClick={() => {
                    const sheet = document.createElement("section");
                    sheet.className = "ps-contract";
                    const title = document.createElement("h1");
                    title.textContent = "PanenSelaras • " + order.contractNo;
                    const text = document.createElement("p");
                    text.textContent = kontrak.ringkasan;
                    const note = document.createElement("p");
                    note.textContent = "Simulasi pengadaan • " + order.id + " • Data demo";
                    sheet.append(title, text, note);
                    document.body.append(sheet);
                    try {
                      window.print();
                    } finally {
                      sheet.remove();
                    }
                  }}
                >
                  Cetak PDF
                </button>
              )}
            </div>
    );

    return (
      <article key={order.id} className="ps-tile kartu-pesanan">
        {mobile && (
          <KepalaPesanan
            order={order}
            items={items}
            keterangan={`Kirim ${formatTanggal(order.deliveryDate)}, ${formatRupiah(bagiHasil.totalNilai)}`}
            lencana={lencana}
          />
        )}
        <div className="ps-tile-body">
          {mobile && <LokasiPanen state={state!} order={order} bagian="porsi" />}
          {petaDiAtas && peta}
          {!mobile && (
          <div className="ps-row">
            <div>
              <span className="teks-meta">
                {order.id} · revisi {order.revision}
                {order.originalTotalKg && order.originalTotalKg !== order.totalKg
                  ? ` (disesuaikan dari ${order.originalTotalKg} kg)`
                  : ""}
                {" · "}kirim {formatTanggal(order.deliveryDate)}
                {order.contractNo ? ` · kontrak ${order.contractNo}` : ""}
              </span>
              <h2 className="judul-seksi" style={{ margin: "0.2rem 0 0" }}>
                {formatOrderSummaryLabel(order)}
              </h2>
            </div>
            {lencana}
          </div>
          )}

          <div className="ps-chips">
            <span>Total {formatRupiah(bagiHasil.totalNilai)}</span>
            <span>{items.length} jenis bahan</span>
            <span>{aktifQuotas.length} kuota aktif</span>
          </div>

          {items.length > 1 && (
            <div className="stock-table-wrap">
              <table className="stock-table">
                <thead>
                  <tr>
                    <th>Bahan Makanan</th>
                    <th>Jumlah</th>
                    <th>Harga rata/kg</th>
                    <th>Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => {
                    const itemRows = bagiHasil.perBaris.filter(
                      (r) => (r.commodity ?? order.commodity) === it.commodity,
                    );
                    const subNilai = itemRows.reduce((s, r) => s + r.nilai, 0);
                    const subKg = itemRows.reduce((s, r) => s + r.kg, 0);
                    const hargaRata = subKg > 0 ? Math.round(subNilai / subKg) : it.proposedPricePerKg || it.pricePerKg;
                    return (
                      <tr key={it.commodity}>
                        <td>{COMMODITIES[it.commodity].label}</td>
                        <td data-label="Jumlah">{it.totalKg.toLocaleString("id-ID")} kg</td>
                        <td data-label="Harga rata/kg">{formatRupiah(hargaRata)}</td>
                        <td data-label="Subtotal">{formatRupiah(subKg > 0 ? subNilai : it.totalKg * hargaRata)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {order.aiSummary && (
            <Lipat judul="Catatan agen">
              <p className="ps-note">{order.aiSummary}</p>
            </Lipat>
          )}

          {order.status === "menunggu-persetujuan-ketua" ? (
            <div className="ps-divider-row">
              <strong>Menunggu Persetujuan Awal Ketua Kelompok</strong>
              <p className="redup" style={{ margin: "0.35rem 0 0.75rem" }}>
                Pesanan sudah dikirim ke Ketua Kelompok terkait dan akan diteruskan ke anggota petani setelah disetujui
                Ketua.
              </p>
              {submissions.length > 0 && (
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
                  {submissions.map((sub) => (
                    <span
                      key={sub.groupId}
                      className={`badge ${sub.orderAccepted ? "badge-disetujui" : "badge-menunggu"}`}
                    >
                      {groupName(sub.groupId)}: {sub.orderAccepted ? "Sudah disetujui Ketua" : "Menunggu setuju pesanan"}
                    </span>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="btn btn-tolak btn-kecil"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Batalkan " + order.id + " dan lepaskan semua reservasi?"))
                    void act({ type: "cancelPending", orderId: order.id }, "Pesanan dibatalkan. Stok dilepas.");
                }}
              >
                Batalkan pesanan
              </button>
            </div>
          ) : (
            <Lipat
              judul={`Persetujuan petani, ${setujuCount} dari ${aktifQuotas.length} setuju`}
              buka={order.status === "menunggu-kuota"}
            >
            <div className="ps-divider-row">
              <h3 className="sub-judul" style={{ margin: "0 0 0.5rem" }}>
                Progres Persetujuan Petani ({setujuCount} dari {aktifQuotas.length} kuota setuju)
              </h3>
              <div className="grid grid-2" style={{ gap: "0 2rem" }}>
                {order.quotas.map((q) => {
                  const com = q.commodity ?? order.commodity;
                  const itemTarget = items.find((i) => i.commodity === com)?.totalKg || order.totalKg;
                  const pct = itemTarget ? Math.round((q.kg / itemTarget) * 100) : 0;
                  const hargaSatuan = getPriceForCommodity(order, com, q);
                  return (
                    <div key={`${q.farmerId}-${com}`} className="baris-kuota">
                      <div className="baris-atas">
                        <span className="nama-petani">
                          {farmerName(q.farmerId)} · {COMMODITIES[com].label}
                        </span>
                        <BadgeStatus status={q.status} />
                      </div>
                      <div className="bar-luar" aria-hidden="true">
                        <div
                          className={`bar-dalam${q.status === "menunggu" ? " kuning" : ""}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <div className="teks-meta">
                        {q.kg.toLocaleString("id-ID")} kg ({pct}%) · {formatRupiah(hargaSatuan)}/kg ·{" "}
                        {formatRupiah(q.kg * hargaSatuan)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            </Lipat>
          )}

          {order.status === "menunggu-kuota" && (
            <div className="ps-divider-row" style={{ display: "grid", gap: "0.7rem" }}>
              <p className="teks-meta" style={{ margin: 0 }}>
                Menunggu petani menyetujui atau menegosiasikan kuotanya sebelum batas waktu berakhir.
              </p>
              {pendingNegoSubs.length > 0 ? (
                <div className="kartu kartu-kuning" style={{ margin: 0 }}>
                  <div className="baris-atas">
                    <h3 className="sub-judul" style={{ margin: 0 }}>
                      Konfirmasi Negosiasi Harga dari Ketua Kelompok
                    </h3>
                    <BadgeStatus status="menunggu" />
                  </div>
                  <div style={{ display: "grid", gap: "0.45rem", margin: "0.55rem 0 0.75rem" }}>
                    {pendingNegoSubs.map((sub) => {
                      const priceSummary = Object.entries(sub.itemPrices)
                        .map(([c, p]) => `${COMMODITIES[c as Commodity]?.label ?? c} ${formatRupiah(Number(p))}/kg`)
                        .join(", ");
                      return (
                        <div key={sub.groupId} className="kartu-nested">
                          <strong>{groupName(sub.groupId)}</strong>: {priceSummary}
                          {sub.note ? <div className="teks-meta">Catatan Ketua: {sub.note}</div> : null}
                        </div>
                      );
                    })}
                  </div>
                  <div className="form-grid" style={{ marginBottom: "0.75rem" }}>
                    {items.map((it) => {
                      const val = getExpectedPrice(it.commodity, it.proposedPricePerKg || it.pricePerKg);
                      return (
                        <label key={it.commodity}>
                          Harga harapan jika nego lagi · {COMMODITIES[it.commodity].label} (Rp/kg)
                          <input
                            type="number"
                            min={500}
                            step={500}
                            value={val}
                            onChange={(e) =>
                              setExpectedItemPrices((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...(prev[order.id] ?? {}),
                                  [it.commodity]: Number(e.target.value),
                                },
                              }))
                            }
                          />
                        </label>
                      );
                    })}
                    <label>
                      Catatan alasan negosiasi / penolakan (opsional)
                      <input
                        type="text"
                        placeholder="Mis. Anggaran catering maksimal di harga harapan tersebut"
                        value={buyerFeedbacks[order.id] ?? ""}
                        onChange={(e) => setBuyerFeedbacks((prev) => ({ ...prev, [order.id]: e.target.value }))}
                      />
                    </label>
                  </div>
                  <div className="aksi" style={{ marginTop: 0 }}>
                    <button
                      type="button"
                      className="btn btn-setuju"
                      disabled={busy}
                      onClick={() =>
                        act(
                          { type: "buyerNegotiateDecision", orderId: order.id, decision: "accept" },
                          `Harga negosiasi untuk ${order.id} disetujui.`,
                          { confetti: true },
                        )
                      }
                    >
                      Setuju Harga Nego
                    </button>
                    <button
                      type="button"
                      className="btn btn-sebagian"
                      disabled={busy}
                      onClick={() =>
                        act(
                          {
                            type: "buyerNegotiateDecision",
                            orderId: order.id,
                            decision: "counter",
                            expectedPrices: buildExpectedPayload(),
                            feedback: buyerFeedbacks[order.id],
                          },
                          `Harga harapan baru untuk ${order.id} dikirim ke Ketua & petani.`,
                        )
                      }
                    >
                      Nego Lagi
                    </button>
                    <button
                      type="button"
                      className="btn btn-tolak"
                      disabled={busy}
                      onClick={() =>
                        act(
                          {
                            type: "buyerNegotiateDecision",
                            orderId: order.id,
                            decision: "reject",
                            feedback: buyerFeedbacks[order.id],
                          },
                          `Negosiasi ${order.id} ditolak. Pesanan dibatalkan dan masuk riwayat.`,
                        )
                      }
                    >
                      Tolak &amp; Batalkan Pesanan
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {submissions
                    .filter((sub) => Boolean(sub.note))
                    .map((sub) => {
                      const priceSummary = Object.entries(sub.itemPrices)
                        .map(([c, p]) => `${COMMODITIES[c as Commodity]?.label ?? c} ${formatRupiah(Number(p))}/kg`)
                        .join(", ");
                      return (
                        <div key={sub.groupId} className="status-catatan-box" style={{ marginTop: 0 }}>
                          <strong>
                            {sub.buyerApprovedNegotiation ? "Harga nego disetujui" : "Catatan harga"} ·{" "}
                            {groupName(sub.groupId)}:
                          </strong>{" "}
                          {priceSummary ? `${priceSummary} · ` : ""}
                          {sub.note}
                        </div>
                      );
                    })}
                  {!isHistoryView && (
                    <div>
                      <button
                        type="button"
                        className="btn btn-kecil"
                        aria-expanded={Boolean(openEarlyNego[order.id])}
                        onClick={() =>
                          setOpenEarlyNego((prev) => ({ ...prev, [order.id]: !prev[order.id] }))
                        }
                      >
                        {openEarlyNego[order.id] ? "Tutup Form Nego Harga" : "Nego Harga Lagi ke Ketua & Petani"}
                      </button>
                      {openEarlyNego[order.id] && (
                        <div className="kartu-nested" style={{ marginTop: "0.65rem" }}>
                          <div className="form-grid">
                            {items.map((it) => {
                              const val = getExpectedPrice(it.commodity, it.proposedPricePerKg || it.pricePerKg);
                              return (
                                <label key={it.commodity}>
                                  Harga harapan {COMMODITIES[it.commodity].label} (Rp/kg)
                                  <input
                                    type="number"
                                    min={500}
                                    step={500}
                                    value={val}
                                    onChange={(e) =>
                                      setExpectedItemPrices((prev) => ({
                                        ...prev,
                                        [order.id]: {
                                          ...(prev[order.id] ?? {}),
                                          [it.commodity]: Number(e.target.value),
                                        },
                                      }))
                                    }
                                  />
                                </label>
                              );
                            })}
                            <label>
                              Catatan negosiasi
                              <input
                                type="text"
                                placeholder="Mis. Mohon sesuaikan harga mengikuti anggaran catering"
                                value={buyerFeedbacks[order.id] ?? ""}
                                onChange={(e) => setBuyerFeedbacks((prev) => ({ ...prev, [order.id]: e.target.value }))}
                              />
                            </label>
                          </div>
                          <div className="aksi" style={{ marginTop: "0.65rem" }}>
                            <button
                              type="button"
                              className="btn btn-sebagian"
                              disabled={busy}
                              onClick={() => {
                                setOpenEarlyNego((prev) => ({ ...prev, [order.id]: false }));
                                void act(
                                  {
                                    type: "buyerNegotiateDecision",
                                    orderId: order.id,
                                    decision: "counter",
                                    expectedPrices: buildExpectedPayload(),
                                    feedback: buyerFeedbacks[order.id],
                                  },
                                  `Penawaran nego harga baru untuk ${order.id} dikirim ke Ketua & petani.`,
                                );
                              }}
                            >
                              Kirim Nego Harga
                            </button>
                            <button
                              type="button"
                              className="btn btn-tolak"
                              disabled={busy}
                              onClick={() =>
                                act(
                                  {
                                    type: "buyerNegotiateDecision",
                                    orderId: order.id,
                                    decision: "reject",
                                    feedback: buyerFeedbacks[order.id],
                                  },
                                  `Pesanan ${order.id} ditolak dan masuk riwayat.`,
                                )
                              }
                            >
                              Tolak &amp; Batalkan Pesanan
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {order.status === "menunggu-konfirmasi-pembeli" && (
            <div className="kartu kartu-kuning">
              <div className="baris-atas">
                <h3 className="sub-judul" style={{ margin: 0 }}>
                  Konfirmasi Stok Parsial: Tersedia {terkumpulKg.toLocaleString("id-ID")} dari{" "}
                  {order.totalKg.toLocaleString("id-ID")} kg
                </h3>
                <BadgeStatus status={order.status} />
              </div>
              <p style={{ fontWeight: 500, margin: "0.5rem 0 0.85rem" }}>
                Cadangan Lapis 1 &amp; Lapis 2 belum dapat menutup kekurangan {kurangKg.toLocaleString("id-ID")} kg.
                Pilih apakah tetap menerima pasokan {terkumpulKg.toLocaleString("id-ID")} kg (estimasi nilai{" "}
                <strong>{formatRupiah(bagiHasil.totalNilai)}</strong>) atau menolak pesanan ini.
              </p>
              <div className="aksi" style={{ marginTop: 0 }}>
                <button
                  type="button"
                  className="btn btn-setuju"
                  disabled={busy || terkumpulKg <= 0}
                  onClick={() =>
                    act(
                      { type: "shortfallDecision", orderId: order.id, accept: true },
                      `Pasokan parsial ${terkumpulKg} kg diterima. Alur dilanjutkan.`,
                      { confetti: true },
                    )
                  }
                >
                  Tetap terima {terkumpulKg.toLocaleString("id-ID")} kg
                </button>
                <button
                  type="button"
                  className="btn btn-tolak"
                  disabled={busy}
                  onClick={() =>
                    act(
                      { type: "shortfallDecision", orderId: order.id, accept: false },
                      `Pesanan ${order.id} ditolak dan dibatalkan.`,
                    )
                  }
                >
                  Tolak &amp; batalkan pesanan
                </button>
              </div>
            </div>
          )}

          {(order.status === "menunggu-ketua" ||
            order.status === "menunggu-kontrak" ||
            order.status === "kontrak-terbit") && (
            <div className="kartu kartu-gelap">
              <div className="baris-atas">
                <h3 className="sub-judul" style={{ margin: 0 }}>
                  {order.contractNo
                    ? `Kontrak ${order.contractNo}`
                    : order.status === "menunggu-ketua"
                      ? "Menunggu Pengajuan Harga Masing-masing Ketua Kelompok"
                      : "Penawaran Harga Kelompok & Draf Kontrak (Gerbang 3)"}
                </h3>
                <BadgeStatus status={order.status} />
              </div>

              {submissions.length > 0 && (
                <div style={{ display: "grid", gap: "0.45rem", margin: "0.65rem 0" }}>
                  {submissions.map((sub) => {
                    const priceSummary = Object.entries(sub.itemPrices)
                      .map(([c, p]) => `${COMMODITIES[c as Commodity]?.label ?? c} ${formatRupiah(Number(p))}/kg`)
                      .join(", ");
                    return (
                      <div
                        key={sub.groupId}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "0.75rem",
                          flexWrap: "wrap",
                          padding: "0.45rem 0.65rem",
                          borderRadius: "8px",
                          background: "rgba(255,255,255,0.08)",
                        }}
                      >
                        <div>
                          <strong>{groupName(sub.groupId)}</strong>
                          {priceSummary ? <span className="redup"> · {priceSummary}</span> : null}
                          {sub.note ? <div className="redup teks-kecil">Catatan Ketua: {sub.note}</div> : null}
                        </div>
                        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                          {order.status === "kontrak-terbit" ? (
                            <BadgeStatus status={sub.deliveryStatus === "belum" ? "disiapkan" : sub.deliveryStatus} />
                          ) : (
                            <span
                              className={`badge ${sub.status === "diajukan" ? "badge-disetujui" : "badge-menunggu"}`}
                            >
                              {sub.status === "diajukan" ? "Sudah ajukan harga" : "Menunggu Ketua"}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <Lipat judul="Ringkasan kontrak">
                <p className="redup" style={{ fontWeight: 500 }}>
                  {kontrak.ringkasan}
                </p>
              </Lipat>

              {order.status === "menunggu-ketua" && pendingNegoSubs.length > 0 && (
                <div style={{ display: "grid", gap: "0.85rem", marginBottom: "0.75rem" }}>
                  <div
                    style={{
                      padding: "0.8rem",
                      borderRadius: "10px",
                      background: "rgba(255,255,255,0.07)",
                      border: "1px solid rgba(255,255,255,0.16)",
                      display: "grid",
                      gap: "0.65rem",
                    }}
                  >
                    <strong style={{ color: "#ecfccb" }}>
                      Konfirmasi Negosiasi Harga dari Ketua (atau Nego Lagi)
                    </strong>
                    <div className="form-grid">
                      {items.map((it) => {
                        const val = getExpectedPrice(it.commodity, it.proposedPricePerKg || it.pricePerKg);
                        return (
                          <label key={it.commodity} style={{ color: "#ecfccb" }}>
                            Harga harapan jika nego lagi · {COMMODITIES[it.commodity].label} (Rp/kg)
                            <input
                              type="number"
                              min={500}
                              step={500}
                              value={val}
                              onChange={(e) =>
                                setExpectedItemPrices((prev) => ({
                                  ...prev,
                                  [order.id]: {
                                    ...(prev[order.id] ?? {}),
                                    [it.commodity]: Number(e.target.value),
                                  },
                                }))
                              }
                            />
                          </label>
                        );
                      })}
                      <label style={{ color: "#ecfccb" }}>
                        Catatan negosiasi / penolakan (opsional)
                        <input
                          type="text"
                          placeholder="Mis. Mohon sesuaikan harga mengikuti anggaran catering"
                          value={buyerFeedbacks[order.id] ?? ""}
                          onChange={(e) => setBuyerFeedbacks((prev) => ({ ...prev, [order.id]: e.target.value }))}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="aksi" style={{ marginTop: 0 }}>
                    <button
                      type="button"
                      className="btn btn-setuju"
                      disabled={busy}
                      onClick={() =>
                        act(
                          { type: "buyerNegotiateDecision", orderId: order.id, decision: "accept" },
                          `Harga negosiasi untuk ${order.id} disetujui.`,
                          { confetti: true },
                        )
                      }
                    >
                      Setuju Harga Nego
                    </button>
                    <button
                      type="button"
                      className="btn btn-sebagian"
                      disabled={busy}
                      onClick={() =>
                        act(
                          {
                            type: "buyerNegotiateDecision",
                            orderId: order.id,
                            decision: "counter",
                            expectedPrices: buildExpectedPayload(),
                            feedback: buyerFeedbacks[order.id],
                          },
                          `Harga harapan baru untuk ${order.id} dikirim ke Ketua & petani.`,
                        )
                      }
                    >
                      Nego Lagi
                    </button>
                    <button
                      type="button"
                      className="btn btn-tolak"
                      disabled={busy}
                      onClick={() =>
                        act(
                          {
                            type: "buyerNegotiateDecision",
                            orderId: order.id,
                            decision: "reject",
                            feedback: buyerFeedbacks[order.id],
                          },
                          `Negosiasi ${order.id} ditolak. Pesanan dibatalkan dan masuk riwayat.`,
                        )
                      }
                    >
                      Tolak &amp; Batalkan Pesanan
                    </button>
                  </div>
                </div>
              )}

              {order.status === "menunggu-kontrak" && (
                <div style={{ display: "grid", gap: "0.85rem" }}>
                  <div
                    style={{
                      padding: "0.8rem",
                      borderRadius: "10px",
                      background: "rgba(255,255,255,0.07)",
                      border: "1px solid rgba(255,255,255,0.16)",
                      display: "grid",
                      gap: "0.65rem",
                    }}
                  >
                    <strong style={{ color: "#ecfccb" }}>
                      Negosiasi Harga (diisi jika ingin minta revisi ke petani)
                    </strong>
                    <div className="form-grid">
                      {items.map((it) => {
                        const val = getExpectedPrice(it.commodity, it.proposedPricePerKg || it.pricePerKg);
                        return (
                          <label key={it.commodity} style={{ color: "#ecfccb" }}>
                            Harga harapan {COMMODITIES[it.commodity].label} (Rp/kg)
                            <input
                              type="number"
                              min={500}
                              step={500}
                              value={val}
                              onChange={(e) =>
                                setExpectedItemPrices((prev) => ({
                                  ...prev,
                                  [order.id]: {
                                    ...(prev[order.id] ?? {}),
                                    [it.commodity]: Number(e.target.value),
                                  },
                                }))
                              }
                            />
                          </label>
                        );
                      })}
                      <label style={{ color: "#ecfccb" }}>
                        Catatan alasan negosiasi (opsional)
                        <input
                          type="text"
                          placeholder="Mis. Mohon sesuaikan harga mengikuti anggaran catering"
                          value={buyerFeedbacks[order.id] ?? ""}
                          onChange={(e) => setBuyerFeedbacks((prev) => ({ ...prev, [order.id]: e.target.value }))}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="aksi" style={{ marginTop: 0 }}>
                    <button
                      type="button"
                      className="btn btn-setuju"
                      disabled={busy}
                      onClick={() =>
                        act(
                          { type: "contractDecision", orderId: order.id, approve: true },
                          "Kontrak terbit! Masing-masing Ketua Kelompok menerima instruksi penjemputan.",
                          { confetti: true },
                        )
                      }
                    >
                      Setujui &amp; terbitkan kontrak
                    </button>
                    <button
                      type="button"
                      className="btn btn-sebagian"
                      disabled={busy}
                      onClick={() =>
                        void act(
                          {
                            type: "contractDecision",
                            orderId: order.id,
                            approve: false,
                            feedback: buyerFeedbacks[order.id],
                            expectedPrices: buildExpectedPayload(),
                          },
                          "Permintaan negosiasi & harga harapan dikirim ke Ketua & petani.",
                        )
                      }
                    >
                      Nego Lagi (Kirim Harga Harapan)
                    </button>
                    <button
                      type="button"
                      className="btn btn-tolak"
                      disabled={busy}
                      onClick={() =>
                        void act(
                          {
                            type: "contractDecision",
                            orderId: order.id,
                            approve: false,
                            reject: true,
                            feedback: buyerFeedbacks[order.id],
                          },
                          `Penawaran ${order.id} ditolak. Pesanan dibatalkan dan masuk riwayat.`,
                        )
                      }
                    >
                      Tolak &amp; Batalkan Pesanan
                    </button>
                  </div>
                </div>
              )}

              {order.status === "kontrak-terbit" && (
                <div style={{ marginTop: "1rem", borderTop: "1px dashed #4d6b4f", paddingTop: "0.9rem" }}>
                  <div className="baris-atas">
                    <strong>Status Pengiriman &amp; Penerimaan</strong>
                    <BadgeStatus status={order.deliveryStatus} />
                  </div>
                  <div className="delivery-stepper">
                    {DELIVERY_STEPS.map((st, sIdx) => {
                      const done = sIdx < curDelivIdx || order.deliveryStatus === "diterima";
                      const active = sIdx === curDelivIdx && order.deliveryStatus !== "diterima";
                      return (
                        <div key={st.key} className={`delivery-step${done ? " selesai" : active ? " aktif" : ""}`}>
                          <strong>{st.title}</strong>
                          <span>{st.desc}</span>
                        </div>
                      );
                    })}
                  </div>
                  {order.deliveryStatus === "dalam-perjalanan" && (
                    <div className="aksi" style={{ marginTop: "0.4rem" }}>
                      <button
                        type="button"
                        className="btn btn-setuju"
                        disabled={busy}
                        onClick={() =>
                          act(
                            { type: "advanceDelivery", orderId: order.id, nextStatus: "diterima" },
                            "Barang dikonfirmasi diterima di Usaha Catering! Pesanan dipindahkan ke Riwayat Pesanan.",
                            { confetti: true },
                          )
                        }
                      >
                        Konfirmasi Diterima Catering
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!petaDiAtas && peta}
        </div>
      </article>
    );
  }

  return (
    <div className="shell">
      <PortalHeader
        state={state}
        subtitle={`Ruang kerja ${state.buyer.name} · ${state.buyer.address}`}
        onRefresh={() => void reload()}
        onLogout={() => void logout()}
        busy={busy}
      />

      <PortalTabs
        ariaLabel="Navigasi Portal Pembeli"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { key: "pesanan", label: `Proses Berjalan (${activeOrders.length})`, singkat: "Pesanan", ikon: "pesanan", jumlah: activeOrders.length },
          { key: "kelompok", label: "Kelompok Tani", singkat: "Kelompok", ikon: "kelompok" },
          { key: "belanja", label: `Daftar Belanja (${shopping.length})`, singkat: "Belanja", ikon: "belanja", jumlah: shopping.length },
          { key: "riwayat", label: `Riwayat Pesanan (${historyOrders.length})`, singkat: "Riwayat", ikon: "riwayat" },
          { key: "tanam", label: "Rencana Tanam", singkat: "Rencana tanam", ikon: "tanam" },
          { key: "lokasi", label: "Lokasi & Pasokan", singkat: "Lokasi & pasokan", ikon: "lokasi" },
        ]}
      />

      <main id="main-content" tabIndex={-1}>
        <div
          hidden={tab !== "kelompok" && tab !== "belanja"}
          role="tabpanel"
          id={tab === "kelompok" ? "panel-kelompok" : "panel-belanja"}
          aria-labelledby={tab === "kelompok" ? "tab-kelompok" : "tab-belanja"}
        >
          <Belanja
            tab={tab === "kelompok" ? "kelompok" : "belanja"}
            open={setTab}
            groups={state.groupSupplySummary}
            address={state.buyer.address}
            lines={shopping}
            change={setShopping}
            busy={busy}
            submit={async (items, deliveryDate, responseWindowMinutes) => {
              const ok = await act(
                { type: "createOrder", items, deliveryDate, responseWindowMinutes },
                "Pesanan diajukan untuk persetujuan awal ketua kelompok.",
              );
              if (ok) setTab("pesanan");
              return !!ok;
            }}
          />
        </div>

        {tab === "pesanan" && (
          <div role="tabpanel" id="panel-pesanan" aria-labelledby="tab-pesanan">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Proses pengadaan berjalan</h2>
                <p className="ps-subtitle">
                  Pantau persetujuan ketua, kuota petani, negosiasi harga, dan pengantaran ke {state.buyer.name}.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setTab("kelompok")}>
                Pilih dari Kelompok Tani →
              </button>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {activeOrders.length === 0 ? (
                  <EmptyState
                    title={`Tidak ada proses pengadaan yang sedang berjalan untuk ${state.buyer.name}.`}
                    description="Buat pesanan baru lewat Kelompok Tani atau formulir di bawah, atau buka Riwayat Pesanan."
                    action={
                      <div className="aksi" style={{ justifyContent: "center" }}>
                        <button type="button" className="btn btn-utama" onClick={() => setTab("kelompok")}>
                          Lihat stok kelompok →
                        </button>
                        {historyOrders.length > 0 && (
                          <button type="button" className="btn" onClick={() => setTab("riwayat")}>
                            Riwayat Pesanan ({historyOrders.length})
                          </button>
                        )}
                      </div>
                    }
                  />
                ) : (
                  <DaftarPesanan orders={activeOrders} perluAksi={pembeliPerluAksi} render={(order) => renderOrderCard(order, false)} />
                )}

                <Lipat judul="Buat pesanan langsung" kartu>
                <section className="ps-tile">
                  <div className="ps-tile-body">
                    <h2 className="judul-seksi" style={{ margin: 0 }}>
                      Buat pesanan langsung
                    </h2>
                    <p className="sub-seksi" style={{ margin: 0 }}>
                      {terdekat
                        ? `Kelompok terdekat: ${terdekat.groupName} (${terdekat.jarakKm} km). Pilih satu atau beberapa bahan sekaligus.`
                        : "Agen memilih kelompok desa terdekat dan memecah kuota ke petani."}
                    </p>
                    <form
                      className="grid"
                      style={{ gap: "0.85rem" }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (hasInvalidWeight) return;
                        act(
                          {
                            type: "createOrder",
                            items: orderItems,
                            deliveryDate: fDate,
                            responseWindowMinutes,
                          },
                          `Pesanan ${orderItems.length} jenis bahan diajukan ke ketua kelompok untuk persetujuan awal.`,
                        );
                      }}
                    >
                      <div className="order-items-builder">
                        {orderItems.map((row, idx) => (
                          <div key={idx} className="order-item-row">
                            <label>
                              Jenis bahan makanan #{idx + 1}
                              <select
                                value={row.commodity}
                                onChange={(e) => {
                                  const c = e.target.value as Commodity;
                                  updateDraftItem(idx, {
                                    commodity: c,
                                    pricePerKg: COMMODITIES[c].defaultPrice,
                                  });
                                }}
                              >
                                {COMMODITY_KEYS.map((c) => (
                                  <option key={c} value={c}>
                                    {COMMODITIES[c].label} ({COMMODITIES[c].category})
                                    {terdekat ? ` · stok ${terdekat.stockByCommodity[c] ?? 0} kg` : ""}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <div className="order-item-nums">
                              <label>
                                Jumlah (kg)
                                <input
                                  type="number"
                                  min={1}
                                  step={1}
                                  required
                                  value={Number.isNaN(row.totalKg) ? "" : row.totalKg}
                                  aria-invalid={invalidWeight(row.totalKg)}
                                  aria-describedby={invalidWeight(row.totalKg) ? `berat-${idx}` : undefined}
                                  onChange={(e) => updateDraftItem(idx, { totalKg: e.target.valueAsNumber })}
                                />
                                {invalidWeight(row.totalKg) && (
                                  <span id={`berat-${idx}`} role="alert" className="ps-error">
                                    Minimal 1 kg per bahan. Gunakan kilogram bulat.
                                  </span>
                                )}
                              </label>
                              <label>
                                Harga acuan/kg (Rp)
                                <input
                                  type="number"
                                  min={500}
                                  step={500}
                                  value={row.pricePerKg}
                                  onChange={(e) => updateDraftItem(idx, { pricePerKg: Number(e.target.value) })}
                                />
                              </label>
                              {orderItems.length > 1 && (
                                <button
                                  type="button"
                                  className="btn btn-tolak btn-kecil"
                                  onClick={() => removeDraftItem(idx)}
                                  aria-label={`Hapus ${COMMODITIES[row.commodity].label}`}
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="ps-row">
                        <button type="button" className="btn btn-kecil" onClick={addDraftItem}>
                          + Tambah jenis bahan
                        </button>
                        <span className="teks-meta">
                          Total: {draftTotalKg.toLocaleString("id-ID")} kg · {formatRupiah(draftTotalNilai)}
                        </span>
                      </div>

                      <div className="form-grid">
                        <label>
                          Tanggal kirim
                          <input type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} />
                        </label>
                        <label>
                          Batas respons per tahap
                          <select
                            value={responseWindowMinutes}
                            onChange={(e) => setResponseWindowMinutes(Number(e.target.value))}
                          >
                            <option value={120}>2 jam (Standar)</option>
                            <option value={30}>30 menit</option>
                            <option value={360}>6 jam</option>
                            <option value={1440}>24 jam</option>
                            <option value={1}>1 menit (Simulasi batas waktu)</option>
                          </select>
                        </label>
                      </div>
                      <button className="btn btn-utama" type="submit" disabled={busy || hasInvalidWeight}>
                        Kirim pesanan ({orderItems.length} jenis bahan)
                      </button>
                    </form>
                  </div>
                </section>
                </Lipat>

                <Lipat judul="Asisten pengadaan" kartu>
                  <Procurement busy={busy} act={act} />
                </Lipat>
              </div>

              {mobile ? (
<RingkasHP state={state} isi={[
  { label: "Berjalan", nilai: String(activeOrders.length) },
  { label: "Selesai", nilai: String(selesaiDiambilCount) },
  { label: "Nilai aktif", nilai: `Rp${totalNilaiAktif.toLocaleString("id-ID")}` },
]} />
) : (
<aside className="ps-tile ps-summary" aria-label="Ringkasan pengadaan pembeli">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Ringkasan pengadaan
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Proses berjalan</span>
                    <strong>
                      <Angka value={activeOrders.length} />
                    </strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Selesai diambil</span>
                    <strong>
                      <Angka value={selesaiDiambilCount} />
                    </strong>
                  </div>
                  <div className="ps-kpi-total">
                    <span>Nilai proses aktif</span>
                    <strong>
                      <Angka value={totalNilaiAktif} prefix="Rp" />
                    </strong>
                  </div>

                  <GateSummaryBox state={state} />
                  <NotifSidebarList state={state} />

                  <button type="button" className="btn btn-utama" onClick={() => setTab("kelompok")}>
                    Belanja dari kelompok →
                  </button>
                  <p className="ps-note">
                    Pesanan baru terlebih dahulu menunggu persetujuan awal Ketua Kelompok sebelum kuota turun ke
                    petani.
                  </p>
                </div>
              </aside>
)}
            </div>
          </div>
        )}

        {tab === "riwayat" && (
          <div role="tabpanel" id="panel-riwayat" aria-labelledby="tab-riwayat">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Riwayat pesanan</h2>
                <p className="ps-subtitle">
                  Pesanan yang sudah dikonfirmasi diterima di {state.buyer.name} atau dibatalkan.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setTab("pesanan")}>
                Kembali ke proses berjalan
              </button>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {historyOrders.length === 0 ? (
                  <EmptyState
                    title="Belum ada riwayat pembelian yang selesai diambil."
                    description="Pesanan akan otomatis pindah ke sini setelah status pengiriman mencapai Diterima Catering."
                    action={
                      <button type="button" className="btn btn-utama" onClick={() => setTab("pesanan")}>
                        Lihat proses berjalan
                      </button>
                    }
                  />
                ) : (
                  <DaftarPesanan orders={historyOrders} riwayat render={(order) => renderOrderCard(order, true)} />
                )}
              </div>

              {!mobile && (
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Catatan riwayat
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Total riwayat</span>
                    <strong>{historyOrders.length}</strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Diterima penuh/parsial</span>
                    <strong>{selesaiDiambilCount}</strong>
                  </div>
                  <p className="ps-note">
                    Hanya pesanan selesai diterima atau dibatalkan yang dipindahkan ke tab ini agar halaman proses
                    berjalan tetap ringkas.
                  </p>
                </div>
              </aside>
)}
            </div>
          </div>
        )}

        {tab === "tanam" && (
          <div role="tabpanel" id="panel-tanam" aria-labelledby="tab-tanam">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Rencana tanam</h2>
                <p className="ps-subtitle">
                  Susun giliran tanam berselang berdasarkan prakiraan cuaca Open-Meteo untuk pasokan {state.buyer.name}.
                </p>
              </div>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {state.schedules.length === 0 ? (
                  <EmptyState
                    title="Belum ada jadwal tanam aktif."
                    description="Isi kebutuhan komoditas mingguan di panel samping untuk membuat rencana tanam berselang."
                  />
                ) : (
                  state.schedules.map((schedule: Schedule) => mobile ? (
<KartuTanam key={schedule.id} schedule={schedule} state={state} nama={(i) => farmerName(i.farmerId)} />
) : (
<article key={schedule.id} className="ps-tile">
                      <div className="ps-tile-body">
                        <div className="ps-row">
                          <div>
                            <span className="teks-meta">
                              {schedule.id} · revisi {schedule.revision} · Gerbang 1
                            </span>
                            <h3 className="judul-seksi" style={{ margin: "0.2rem 0 0" }}>
                              Jadwal {COMMODITIES[schedule.commodity].label} · {schedule.weeklyKg} kg/minggu
                            </h3>
                          </div>
                          <BadgeStatus status={schedule.status} />
                        </div>
                        <ScheduleSummary state={state} schedule={schedule} />
                        <div className="grid grid-2">
                          <div>
                            {schedule.items.map((item, i) => (
                              <div key={`${item.farmerId}-${item.plantWeek}-${i}`} className="baris-kuota">
                                <div className="baris-atas">
                                  <span className="nama-petani">{farmerName(item.farmerId)}</span>
                                  <BadgeStatus status={item.status} />
                                </div>
                                <div className="teks-meta">
                                  Tanam minggu ke-{item.plantWeek} ({formatTanggal(item.plantDate)}), target panen{" "}
                                  {item.kg} kg pada {formatTanggal(item.harvestDate)}
                                </div>
                              </div>
                            ))}
                          </div>
                          <WeatherGrid weather={schedule.weather} source={state.weatherSource} headingLevel="h3" />
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </div>

              <Lipat judul="Ajukan kebutuhan tanam" kartu buka={state.schedules.length === 0}>
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Ajukan kebutuhan tanam
                  </h2>
                  <form
                    className="grid"
                    style={{ gap: "0.85rem" }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      act(
                        { type: "createSchedule", commodity: sCommodity, weeklyKg: sWeekly },
                        "Jadwal tanam tersusun dan dikirim ke masing-masing akun petani.",
                      );
                    }}
                  >
                    <label>
                      Komoditas
                      <select value={sCommodity} onChange={(e) => setSCommodity(e.target.value as Commodity)}>
                        {COMMODITY_KEYS.map((c) => (
                          <option key={c} value={c}>
                            {COMMODITIES[c].label} (panen ±{COMMODITIES[c].growthWeeks} minggu)
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Kebutuhan per minggu (kg)
                      <input
                        type="number"
                        min={1}
                        value={sWeekly}
                        onChange={(e) => setSWeekly(Number(e.target.value))}
                      />
                    </label>
                    <button className="btn btn-utama" type="submit" disabled={busy}>
                      Susun jadwal
                    </button>
                  </form>
                  <p className="ps-note">
                    Minggu dengan hujan lebat di Open-Meteo otomatis digeser agar jadwal tanam aman sebelum disetujui
                    petani (Gerbang 1).
                  </p>
                </div>
              </aside>
</Lipat>
            </div>
          </div>
        )}

        {tab === "lokasi" && (
          <div role="tabpanel" id="panel-lokasi" aria-labelledby="tab-lokasi">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Lokasi &amp; pasokan kelompok</h2>
                <p className="ps-subtitle">
                  Kelola titik alamat {state.buyer.name} untuk menghitung jarak ke kelompok tani mitra.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setTab("kelompok")}>
                Belanja dari katalog →
              </button>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {state.farmers.length > 0 && (
                  <section className="ps-tile">
                    <div className="ps-tile-body blok-lokasi">
                      <h3 className="judul-seksi">Peta catering dan desa pemasok</h3>
                      <PetaDesa
                        buyer={state.buyer}
                        desa={kelompokkanDesa(
                          state.buyer,
                          state.farmers.map((farmer) => ({ farmer, kg: 0 })),
                        )}
                      />
                    </div>
                  </section>
                )}
                {state.groupSupplySummary.length === 0 ? (
                  <EmptyState
                    title="Belum ada kelompok tani desa terdaftar."
                    description="Data kelompok tani desa akan tampil di sini setelah kelompok aktif di wilayah Magelang."
                  />
                ) : (
                  <div className="grid grid-2">
                    {state.groupSupplySummary.map((g, idx) => mobile ? (
<Kios key={g.groupId} urutan={idx} nama={g.groupName} keterangan={`${g.jarakKm} km dari dapur, ${g.farmerCount} petani, ketua ${g.leaderName}`} stok={g.stockByCommodity}>
<RakStok stok={g.stockByCommodity} />
</Kios>
) : (
<section key={g.groupId} className="ps-tile">
                        <FieldArt index={idx} />
                        <div className="ps-tile-body">
                          <span className="teks-meta">
                            #{idx + 1} · {g.village} · ±{g.jarakKm} km
                          </span>
                          <h3 style={{ margin: 0 }}>{g.groupName}</h3>
                          <p className="redup" style={{ margin: 0 }}>
                            Ketua {g.leaderName} · {g.farmerCount} petani aktif
                          </p>
                          <div className="stock-mini-grid">
                            {COMMODITY_KEYS.map((c) => (
                              <div key={c} className="stock-mini-item">
                                <span>{COMMODITIES[c].label}</span>
                                <strong>{(g.stockByCommodity[c] ?? 0).toLocaleString("id-ID")} kg</strong>
                              </div>
                            ))}
                          </div>
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>

              <Lipat judul="Ubah lokasi catering" kartu>
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Lokasi usaha catering
                  </h2>
                  <div className="cmd-chips" style={{ marginTop: 0 }}>
                    {LOCATION_PRESETS.slice(0, 3).map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className="cmd-chip"
                        onClick={() => {
                          setLocLat(p.lat);
                          setLocLng(p.lng);
                          setLocLabel(p.address);
                        }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <form
                    className="grid"
                    style={{ gap: "0.75rem" }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      act(
                        { type: "registerLocation", lat: locLat, lng: locLng, label: locLabel },
                        "Lokasi Usaha Catering diperbarui dan peringkat kelompok desa terdekat dihitung ulang.",
                      );
                    }}
                  >
                    <label>
                      Alamat Usaha Catering
                      <input type="text" value={locLabel} onChange={(e) => setLocLabel(e.target.value)} />
                    </label>
                    <div className="auth-two">
                      <label>
                        Latitude
                        <input
                          type="number"
                          step="0.001"
                          value={locLat}
                          onChange={(e) => setLocLat(Number(e.target.value))}
                        />
                      </label>
                      <label>
                        Longitude
                        <input
                          type="number"
                          step="0.001"
                          value={locLng}
                          onChange={(e) => setLocLng(Number(e.target.value))}
                        />
                      </label>
                    </div>
                    <button className="btn btn-utama" type="submit" disabled={busy}>
                      Simpan lokasi saya
                    </button>
                  </form>
                  <p className="ps-note">
                    Saat koordinat berubah, sistem otomatis menghitung ulang jarak seluruh kelompok desa terdekat.
                  </p>
                </div>
              </aside>
</Lipat>
            </div>
          </div>
        )}
      </main>

      <PortalFooter />
      <ToastModal toast={toast} onClose={() => setToast(null)} />
      <Confetti putaran={confetti} />
    </div>
  );
}
