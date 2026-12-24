"use client";
import { ScheduleSummary } from "../components/Review";

import { useState } from "react";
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
import { buatKontrak, getPriceForCommodity } from "@/lib/client-tools";
import LokasiPanen from "../LokasiPanen";
import { DaftarPesanan, KepalaPesanan, Lipat, useMobile } from "../components/Panen";
import { KartuTanam, RakBersama, RingkasHP, StokPetani } from "../components/PanenHP";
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

type KetuaTab = "validasi" | "riwayat" | "anggota" | "tanam";

export default function KetuaPortal() {
  const { state, loading, loadError, busy, toast, setToast, confetti, act, logout, reload } =
    usePortalState("ketua");
  const mobile = useMobile();
  const [tab, setTab] = useState<KetuaTab>("validasi");
  const [chairItemPrices, setChairItemPrices] = useState<Record<string, Partial<Record<Commodity, number>>>>({});
  const [chairNotes, setChairNotes] = useState<Record<string, string>>({});
  const [openContractNego, setOpenContractNego] = useState<Record<string, boolean>>({});
  const [sCommodity, setSCommodity] = useState<Commodity>("tomat");
  const [sWeekly, setSWeekly] = useState(80);
  const [memberQuery, setMemberQuery] = useState("");
  const [readyFilter, setReadyFilter] = useState<"" | "siap" | "belum">("");

  /** Pesanan yang menunggu tindakan ketua kelompok ini. */
  function ketuaPerluAksi(order: Order) {
    const sub = state?.user.groupId ? order.groupSubmissions?.[state.user.groupId] : undefined;
    const kirim = sub?.deliveryStatus && sub.deliveryStatus !== "belum" ? sub.deliveryStatus : order.deliveryStatus;
    return (
      (order.status === "menunggu-persetujuan-ketua" && !sub?.orderAccepted) ||
      (order.status === "menunggu-ketua" && sub?.status !== "diajukan") ||
      (order.status === "kontrak-terbit" && ["belum", "disiapkan", "dijemput"].includes(kirim))
    );
  }

  if (loading && !state) {
    return <PortalLoadingState label="Memuat Portal Ketua Kelompok..." />;
  }

  if (!state && loadError) {
    return (
      <PortalErrorState
        title="Gagal memuat Portal Ketua Kelompok"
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
        title="Data kelompok belum siap"
        message="Server tidak mengembalikan data kelompok tani. Coba muat ulang atau masuk kembali."
        onRetry={() => void reload()}
        busy={busy}
      />
    );
  }

  const myGroup = state.groups.find((g) => g.id === state.user.groupId) ?? state.groups[0];
  const myFarmers = state.farmers.filter((f) => f.groupId === state.user.groupId);
  const farmerName = (id: string) => myFarmers.find((f) => f.id === id)?.name ?? "Anggota kelompok";

  const activeOrders = state.orders.filter((o) => o.totalKg >= 1 && !isOrderHistory(o));
  const historyOrders = state.orders.filter((o) => isOrderHistory(o));
  const menungguPersetujuanMasukCount = activeOrders.filter((o) => {
    if (o.status !== "menunggu-persetujuan-ketua") return false;
    const sub = myGroup ? o.groupSubmissions?.[myGroup.id] : undefined;
    return !sub?.orderAccepted;
  }).length;
  const menungguKuotaCount = activeOrders.filter((o) => o.status === "menunggu-kuota").length;
  const menungguKetuaCount = activeOrders.filter((o) => {
    if (o.status !== "menunggu-ketua") return false;
    const sub = myGroup ? o.groupSubmissions?.[myGroup.id] : undefined;
    return sub?.status !== "diajukan";
  }).length;
  const kontrakAktif = activeOrders.filter((o) => o.status === "kontrak-terbit").length;

  const filteredFarmers = myFarmers.filter((f) => {
    if (readyFilter === "siap" && f.readyForHarvest === false) return false;
    if (readyFilter === "belum" && f.readyForHarvest !== false) return false;
    const q = memberQuery.trim().toLowerCase();
    if (!q) return true;
    const stockLabels = COMMODITY_KEYS.filter((c) => (f.stock[c] ?? 0) > 0).map((c) => COMMODITIES[c].label);
    return [f.name, f.village, ...stockLabels].join(" ").toLowerCase().includes(q);
  });

  const groupTotalByCommodity = COMMODITY_KEYS.map((c) => ({
    commodity: c,
    label: COMMODITIES[c].label,
    kg: myFarmers.reduce((s, f) => s + (f.stock[c] ?? 0), 0),
  }));

  function renderOrderCard(order: Order, isHistoryView = false) {
    const items = getOrderItems(order);
    const orderBuyer = state!.buyers.find((b) => b.id === order.buyerId) ?? state!.buyer;
    const kontrak = buatKontrak(order, orderBuyer, myFarmers, state!.groups);
    const mySubmission = myGroup ? order.groupSubmissions?.[myGroup.id] : undefined;
    const butuhPersetujuanMasuk = order.status === "menunggu-persetujuan-ketua" && !mySubmission?.orderAccepted;
    const menungguApprovalCatering = Boolean(mySubmission?.negotiationPendingBuyer);
    const butuhAksiHarga = order.status === "menunggu-ketua" && mySubmission?.status !== "diajukan";

    const myGroupCommodities = [
      ...new Set(
        order.quotas
          .filter((q) => q.status !== "keluar" && q.kg > 0)
          .map((q) => q.commodity ?? order.commodity),
      ),
    ];

    const myDeliv =
      order.deliveryStatus === "diterima"
        ? "diterima"
        : mySubmission?.deliveryStatus && mySubmission.deliveryStatus !== "belum"
          ? mySubmission.deliveryStatus
          : order.deliveryStatus;
    const curDelivIdx = DELIVERY_STEPS.findIndex((s) => s.key === myDeliv);

    const getDraftPrice = (c: Commodity, fallback: number) =>
      chairItemPrices[order.id]?.[c] ?? mySubmission?.itemPrices?.[c] ?? fallback;

    const buildGroupPricesPayload = (): Partial<Record<Commodity, number>> => {
      const payload: Partial<Record<Commodity, number>> = {};
      for (const com of myGroupCommodities) {
        const firstGroupQ = order.quotas.find(
          (q) => q.status !== "keluar" && q.kg > 0 && (q.commodity ?? order.commodity) === com,
        );
        const it = items.find((x) => x.commodity === com);
        const fallback =
          firstGroupQ?.pricePerKg ?? it?.proposedPricePerKg ?? it?.pricePerKg ?? order.proposedPricePerKg;
        payload[com] = getDraftPrice(com, fallback);
      }
      return payload;
    };

    const hasDraftPriceDiffFromFarmers = myGroupCommodities.some((com) => {
      const comQuotas = order.quotas.filter(
        (q) => q.status !== "keluar" && q.kg > 0 && (q.commodity ?? order.commodity) === com,
      );
      const it = items.find((x) => x.commodity === com);
      const firstPrice =
        comQuotas[0]?.pricePerKg ?? it?.proposedPricePerKg ?? it?.pricePerKg ?? order.proposedPricePerKg;
      const draft = getDraftPrice(com, firstPrice);
      return comQuotas.some((q) => (q.pricePerKg ?? firstPrice) !== draft);
    });

    const petaDiAtas = mobile && !ketuaPerluAksi(order);
    const nilaiKelompok = order.quotas
      .filter((q) => q.status !== "keluar")
      .reduce((n, q) => n + q.kg * getPriceForCommodity(order, q.commodity ?? order.commodity, q), 0);
    const peta = !isHistoryView && order.quotas.some((q) => q.status !== "keluar" && q.kg > 0) && (
      <div className="ps-divider-row blok-lokasi">
        <h3 className="sub-judul">Lokasi {orderBuyer.name} dan desa anggota</h3>
        <LokasiPanen state={state!} order={order} bagian={mobile ? "peta" : "semua"} />
      </div>
    );
    const lencana = (
      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              {order.status === "menunggu-persetujuan-ketua" && (
                <DeadlineBadge label="Batas ketua" deadlineAt={order.chairDeadlineAt} />
              )}
              {order.status === "menunggu-kuota" && <DeadlineBadge deadlineAt={order.quotaDeadlineAt} />}
              {!mobile && myGroup && <span className="badge badge-info">{myGroup.name}</span>}
              {isHistoryView && order.deliveryStatus === "diterima" ? (
                <BadgeStatus status="diterima" />
              ) : (
                <BadgeStatus status={order.status} />
              )}
            </div>
    );

    return (
      <article
        key={order.id}
        className={`ps-tile kartu-pesanan${butuhPersetujuanMasuk || butuhAksiHarga ? " is-priority" : ""}`}
      >
        {mobile && (
          <KepalaPesanan
            order={order}
            items={items}
            keterangan={`Untuk ${orderBuyer.name}, kirim ${formatTanggal(order.deliveryDate)}${
              nilaiKelompok ? `. Bagian kelompok ${formatRupiah(nilaiKelompok)}` : ""
            }`}
            lencana={lencana}
          />
        )}
        <div className="ps-tile-body">
          {mobile && order.quotas.length > 0 && <LokasiPanen state={state!} order={order} bagian="porsi" />}
          {petaDiAtas && peta}
          {!mobile && (
          <div className="ps-row">
            <div>
              <span className="teks-meta">
                {order.id} · Pembeli: {orderBuyer.name} ({orderBuyer.address}) · kirim{" "}
                {formatTanggal(order.deliveryDate)} · revisi {order.revision}
                {order.contractNo ? ` · kontrak ${order.contractNo}` : ""}
              </span>
              <h2 className="judul-seksi" style={{ margin: "0.2rem 0 0" }}>
                {formatOrderSummaryLabel(order)}
              </h2>
            </div>
            {lencana}
          </div>
          )}

          {order.status === "menunggu-kuota" && (
            <div className="ps-note">
              <strong>Orderan masuk untuk {myGroup?.name}:</strong> Sedang menunggu anggota petani Anda menjawab kuota
              sebelum batas waktu berakhir.
              {mySubmission?.note && (
                <div style={{ marginTop: "0.35rem" }}>
                  <strong>Catatan nego harga Ketua:</strong> {mySubmission.note}
                </div>
              )}
              {order.buyerExpectedPrices && (
                <div style={{ marginTop: "0.35rem" }}>
                  <strong>Harga harapan pembeli (negosiasi):</strong>{" "}
                  {items
                    .map(
                      (it) =>
                        `${COMMODITIES[it.commodity].label} ${formatRupiah(order.buyerExpectedPrices?.[it.commodity] ?? it.proposedPricePerKg)}/kg`,
                    )
                    .join(", ")}
                  {order.buyerFeedback ? ` · Catatan: ${order.buyerFeedback}` : ""}
                </div>
              )}
            </div>
          )}

          {order.aiSummary && (
            <Lipat judul="Catatan agen">
              <p className="ps-note">{order.aiSummary}</p>
            </Lipat>
          )}

          {order.status === "menunggu-persetujuan-ketua" ? (
            <section className="kartu kartu-lime">
              <h3 className="sub-judul" style={{ marginTop: 0 }}>
                Persetujuan Pesanan Masuk ({myGroup?.name})
              </h3>
              <p className="sub-seksi teks-kecil" style={{ marginTop: "0.25rem" }}>
                Setujui pesanan masuk ini terlebih dahulu agar kuota diteruskan ke anggota petani {myGroup?.name} dan
                fitur banding harga dibuka.
              </p>
              <div className="stock-mini-grid" style={{ marginTop: "0.75rem", marginBottom: "0.85rem" }}>
                {items.map((it) => (
                  <div key={it.commodity} className="stock-mini-item">
                    <span>{COMMODITIES[it.commodity].label}</span>
                    <strong>
                      {it.totalKg.toLocaleString("id-ID")} kg · {formatRupiah(it.pricePerKg)}/kg
                    </strong>
                  </div>
                ))}
              </div>
              {mySubmission?.orderAccepted ? (
                <div className="status-catatan-box" style={{ marginBottom: 0 }}>
                  <strong>Pesanan sudah Anda setujui.</strong> Menunggu Ketua kelompok desa lain menyetujui pesanan
                  sebelum diteruskan ke anggota petani.
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-setuju"
                  disabled={busy}
                  onClick={() =>
                    act(
                      { type: "chairmanAcceptOrder", orderId: order.id },
                      `Pesanan ${order.id} disetujui Ketua. Kuota kini diteruskan ke anggota petani.`,
                      { confetti: true },
                    )
                  }
                >
                  Setujui Pesanan
                </button>
              )}
            </section>
          ) : (
            <div className="ps-divider-row">
              <h3 className="sub-judul" style={{ margin: "0 0 0.5rem" }}>
                Status Persetujuan Anggota {myGroup?.name ?? "Kelompok Saya"}
              </h3>
              {order.quotas.length === 0 ? (
                <p className="teks-meta">Tidak ada kuota anggota kelompok Anda yang tersisa pada pesanan ini.</p>
              ) : (
                <div className="grid grid-2" style={{ gap: "0 2rem" }}>
                  {order.quotas.map((q) => {
                    const com = q.commodity ?? order.commodity;
                    const itemTarget = items.find((i) => i.commodity === com)?.totalKg || order.totalKg;
                    const pct = itemTarget ? Math.round((q.kg / itemTarget) * 100) : 0;
                    const activePrice = getPriceForCommodity(order, com, q);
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
                          {q.kg.toLocaleString("id-ID")} kg ({pct}%) · {formatRupiah(activePrice)}/kg ·{" "}
                          {formatRupiah(q.kg * activePrice)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {order.status === "menunggu-kuota" && myGroupCommodities.length > 0 && !isHistoryView && (
                <section className="kartu kartu-lime" style={{ marginTop: "1rem" }}>
                  <h3 className="sub-judul" style={{ marginTop: 0 }}>
                    Banding &amp; Negosiasi Harga Kelompok ({myGroup?.name})
                  </h3>
                  <p className="sub-seksi teks-kecil" style={{ marginTop: "0.2rem" }}>
                    Setelah pesanan disetujui, Ketua dapat mengajukan banding harga per kg untuk anggota{" "}
                    {myGroup?.name} dan {orderBuyer.name}.
                  </p>
                  {menungguApprovalCatering && (
                    <div className="status-catatan-box" style={{ marginTop: "0.6rem" }}>
                      <strong>Menunggu balasan {orderBuyer.name}:</strong> Pengajuan banding harga sudah dikirim.
                      Tombol terkunci sampai ada keputusan dari pihak catering terkait.
                    </div>
                  )}
                  {!menungguApprovalCatering && mySubmission?.buyerApprovedNegotiation && (
                    <div className="status-catatan-box" style={{ marginTop: "0.6rem" }}>
                      <strong>{orderBuyer.name} menyetujui harga negosiasi Anda.</strong>
                    </div>
                  )}
                  <div className="form-grid" style={{ marginTop: "0.65rem" }}>
                    {myGroupCommodities.map((com) => {
                      const it = items.find((x) => x.commodity === com);
                      const firstGroupQ = order.quotas.find(
                        (q) => q.status !== "keluar" && q.kg > 0 && (q.commodity ?? order.commodity) === com,
                      );
                      const defaultHarga =
                        firstGroupQ?.pricePerKg ?? it?.proposedPricePerKg ?? it?.pricePerKg ?? order.proposedPricePerKg;
                      const val = getDraftPrice(com, defaultHarga);
                      return (
                        <label key={com}>
                          Harga banding {COMMODITIES[com].label} per kg (Rp)
                          <input
                            type="number"
                            min={500}
                            step={500}
                            disabled={busy || menungguApprovalCatering}
                            value={val}
                            onChange={(e) =>
                              setChairItemPrices((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...(prev[order.id] ?? {}),
                                  [com]: Number(e.target.value),
                                },
                              }))
                            }
                          />
                        </label>
                      );
                    })}
                    <label>
                      Catatan banding / negosiasi harga
                      <input
                        type="text"
                        disabled={busy || menungguApprovalCatering}
                        placeholder="Mis. Penyesuaian harga panen karena biaya petik naik"
                        value={chairNotes[order.id] ?? mySubmission?.note ?? ""}
                        onChange={(e) => setChairNotes((prev) => ({ ...prev, [order.id]: e.target.value }))}
                      />
                    </label>
                    <button
                      type="button"
                      className={`btn ${menungguApprovalCatering ? "btn-menunggu-approval" : "btn-utama"}`}
                      disabled={busy || menungguApprovalCatering}
                      onClick={() => {
                        const payload = buildGroupPricesPayload();
                        void act(
                          {
                            type: "chairmanNegotiate",
                            orderId: order.id,
                            itemPrices: payload,
                            note: chairNotes[order.id] ?? mySubmission?.note,
                          },
                          `Banding harga ${myGroup?.name} untuk ${order.id} dikirim; menunggu approval dari ${orderBuyer.name}.`,
                        );
                      }}
                    >
                      {menungguApprovalCatering
                        ? `Menunggu approval dari ${orderBuyer.name}`
                        : "Ajukan Banding Harga ke Anggota & Pembeli"}
                    </button>
                  </div>
                </section>
              )}
            </div>
          )}

          {order.status === "menunggu-konfirmasi-pembeli" && (
            <div className="ps-note">
              Stok gabungan anggota belum mencukupi permintaan penuh. Menunggu konfirmasi {orderBuyer.name} apakah
              tetap menerima pasokan atau membatalkan pesanan.
            </div>
          )}

          {order.status === "menunggu-ketua" && mySubmission?.status === "diajukan" && (
            <div className="status-catatan-box" style={{ marginTop: 0 }}>
              <strong>Pengajuan harga {myGroup?.name} sudah dikirim ke {orderBuyer.name}.</strong> Menunggu tinjauan
              akhir dari Pembeli.
            </div>
          )}

          {butuhAksiHarga && (
            <section className="kartu kartu-lime">
              <h3 className="sub-judul" style={{ marginTop: 0 }}>
                Negosiasi &amp; Pengajuan Harga {myGroup?.name} ke {orderBuyer.name}
              </h3>
              {order.buyerFeedback && (
                <div className="saran-ai-box">
                  <strong>Catatan revisi dari Pembeli:</strong> {order.buyerFeedback}
                  {order.buyerExpectedPrices && (
                    <>
                      {" "}
                      · Harga harapan:{" "}
                      {myGroupCommodities
                        .map(
                          (c) =>
                            `${COMMODITIES[c].label} ${formatRupiah(order.buyerExpectedPrices?.[c] ?? getPriceForCommodity(order, c))}/kg`,
                        )
                        .join(", ")}
                    </>
                  )}
                </div>
              )}
              <div className="form-grid" style={{ marginTop: "0.75rem" }}>
                {myGroupCommodities.map((com) => {
                  const it = items.find((x) => x.commodity === com);
                  const firstGroupQ = order.quotas.find(
                    (q) => q.status !== "keluar" && q.kg > 0 && (q.commodity ?? order.commodity) === com,
                  );
                  const defaultHarga =
                    firstGroupQ?.pricePerKg ?? it?.proposedPricePerKg ?? it?.pricePerKg ?? order.proposedPricePerKg;
                  const val = getDraftPrice(com, defaultHarga);
                  return (
                    <label key={com}>
                      Harga {COMMODITIES[com].label} {myGroup?.name} per kg (Rp)
                      <input
                        type="number"
                        min={500}
                        step={500}
                        disabled={busy || menungguApprovalCatering}
                        value={val}
                        onChange={(e) =>
                          setChairItemPrices((prev) => ({
                            ...prev,
                            [order.id]: {
                              ...(prev[order.id] ?? {}),
                              [com]: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </label>
                  );
                })}
                <label>
                  Catatan negosiasi / laporan Ketua ke Pembeli
                  <input
                    type="text"
                    disabled={busy || menungguApprovalCatering}
                    placeholder="Mis. Stok segar siap panen besok pagi"
                    value={chairNotes[order.id] ?? mySubmission?.note ?? ""}
                    onChange={(e) => setChairNotes((prev) => ({ ...prev, [order.id]: e.target.value }))}
                  />
                </label>
                <p className="sub-seksi teks-kecil" style={{ margin: "0.2rem 0 0.4rem" }}>
                  {menungguApprovalCatering
                    ? `Pengajuan banding harga sedang menunggu approval dari ${orderBuyer.name}.`
                    : hasDraftPriceDiffFromFarmers
                      ? `Harga diubah dari kesepakatan anggota ${myGroup?.name}; pengajuan banding harga akan menunggu approval ${orderBuyer.name} dan persetujuan ulang anggota.`
                      : `Harga sesuai kesepakatan anggota ${myGroup?.name} dan akan langsung dikirim ke ${orderBuyer.name} untuk ditinjau.`}
                </p>
                <button
                  type="button"
                  className={`btn ${menungguApprovalCatering ? "btn-menunggu-approval" : "btn-utama"}`}
                  disabled={busy || menungguApprovalCatering}
                  onClick={() => {
                    const itemPricesPayload = buildGroupPricesPayload();
                    const primaryPrice =
                      itemPricesPayload[myGroupCommodities[0] ?? order.commodity] ?? order.proposedPricePerKg;
                    void act(
                      {
                        type: "chairmanSubmit",
                        orderId: order.id,
                        proposedPricePerKg: primaryPrice,
                        itemPrices: itemPricesPayload,
                        note: chairNotes[order.id] ?? mySubmission?.note,
                      },
                      hasDraftPriceDiffFromFarmers
                        ? `Banding harga ${myGroup?.name} dikirim; menunggu approval dari ${orderBuyer.name}.`
                        : `Pengajuan harga ${myGroup?.name} untuk ${order.id} dikirim ke ${orderBuyer.name}.`,
                      { confetti: !hasDraftPriceDiffFromFarmers },
                    );
                  }}
                >
                  {menungguApprovalCatering
                    ? `Menunggu approval dari ${orderBuyer.name}`
                    : hasDraftPriceDiffFromFarmers
                      ? `Ajukan Banding Harga ke Anggota & ${orderBuyer.name}`
                      : `Konfirmasi & Ajukan Harga ${myGroup?.name}`}
                </button>
              </div>
            </section>
          )}

          {(order.status === "menunggu-kontrak" || order.status === "kontrak-terbit") && (
            <div className="kartu kartu-gelap">
              <div className="baris-atas">
                <h3 className="sub-judul" style={{ margin: 0 }}>
                  {order.contractNo ? `Kontrak ${order.contractNo}` : "Menunggu Persetujuan Pembeli (Gerbang 3)"}
                </h3>
                <BadgeStatus status={order.status} />
              </div>
              <Lipat judul="Ringkasan kontrak">
                <p className="redup" style={{ fontWeight: 500 }}>
                  {kontrak.ringkasan}
                </p>
              </Lipat>
              {order.status === "menunggu-kontrak" && myGroupCommodities.length > 0 && !isHistoryView && (
                <div style={{ marginTop: "0.65rem" }}>
                  <button
                    type="button"
                    className="btn btn-kecil"
                    aria-expanded={Boolean(openContractNego[order.id])}
                    onClick={() =>
                      setOpenContractNego((prev) => ({ ...prev, [order.id]: !prev[order.id] }))
                    }
                  >
                    {openContractNego[order.id] ? "Tutup Form Nego Harga" : "Ubah / Nego Harga Ulang"}
                  </button>
                  {openContractNego[order.id] && (
                    <div className="form-grid" style={{ marginTop: "0.75rem" }}>
                      {myGroupCommodities.map((com) => {
                        const it = items.find((x) => x.commodity === com);
                        const firstGroupQ = order.quotas.find(
                          (q) => q.status !== "keluar" && q.kg > 0 && (q.commodity ?? order.commodity) === com,
                        );
                        const defaultHarga =
                          firstGroupQ?.pricePerKg ?? it?.proposedPricePerKg ?? it?.pricePerKg ?? order.proposedPricePerKg;
                        const val = getDraftPrice(com, defaultHarga);
                        return (
                          <label key={com} style={{ color: "#ecfccb" }}>
                            Harga nego {COMMODITIES[com].label} per kg (Rp)
                            <input
                              type="number"
                              min={500}
                              step={500}
                              value={val}
                              onChange={(e) =>
                                setChairItemPrices((prev) => ({
                                  ...prev,
                                  [order.id]: {
                                    ...(prev[order.id] ?? {}),
                                    [com]: Number(e.target.value),
                                  },
                                }))
                              }
                            />
                          </label>
                        );
                      })}
                      <label style={{ color: "#ecfccb" }}>
                        Catatan negosiasi harga
                        <input
                          type="text"
                          placeholder="Mis. Revisi harga sebelum kontrak terbit"
                          value={chairNotes[order.id] ?? mySubmission?.note ?? ""}
                          onChange={(e) => setChairNotes((prev) => ({ ...prev, [order.id]: e.target.value }))}
                        />
                      </label>
                      <button
                        type="button"
                        className={`btn ${menungguApprovalCatering ? "btn-menunggu-approval" : "btn-utama"}`}
                        disabled={busy || menungguApprovalCatering}
                        onClick={() => {
                          const payload = buildGroupPricesPayload();
                          setOpenContractNego((prev) => ({ ...prev, [order.id]: false }));
                          void act(
                            {
                              type: "chairmanNegotiate",
                              orderId: order.id,
                              itemPrices: payload,
                              note: chairNotes[order.id] ?? mySubmission?.note,
                            },
                            `Revisi banding harga ${myGroup?.name} dikirim; menunggu approval dari ${orderBuyer.name}.`,
                          );
                        }}
                      >
                        {menungguApprovalCatering
                          ? `Menunggu approval dari ${orderBuyer.name}`
                          : "Kirim Nego Harga"}
                      </button>
                    </div>
                  )}
                </div>
              )}
              {order.status === "kontrak-terbit" && (
                <div style={{ marginTop: "0.9rem", borderTop: "1px dashed #4d6b4f", paddingTop: "0.9rem" }}>
                  <div className="baris-atas">
                    <strong>Kontrol Penjemputan Lapangan · {myGroup?.name}</strong>
                    <BadgeStatus status={myDeliv} />
                  </div>
                  <div className="delivery-stepper">
                    {DELIVERY_STEPS.map((st, sIdx) => {
                      const done = sIdx < curDelivIdx || myDeliv === "diterima";
                      const active = sIdx === curDelivIdx && myDeliv !== "diterima";
                      return (
                        <div key={st.key} className={`delivery-step${done ? " selesai" : active ? " aktif" : ""}`}>
                          <strong>{st.title}</strong>
                          <span>{st.desc}</span>
                        </div>
                      );
                    })}
                  </div>
                  {(myDeliv === "disiapkan" || myDeliv === "dijemput" || myDeliv === "belum") && (
                    <div className="aksi" style={{ marginTop: "0.4rem" }}>
                      <button
                        type="button"
                        className="btn btn-setuju"
                        disabled={busy}
                        onClick={() =>
                          act(
                            { type: "advanceDelivery", orderId: order.id },
                            `Progres penjemputan ${myGroup?.name} diperbarui.`,
                          )
                        }
                      >
                        {myDeliv === "dijemput"
                          ? `Berangkat ke Usaha Catering (${myGroup?.name})`
                          : `Mulai Penjemputan (${myGroup?.name})`}
                      </button>
                    </div>
                  )}
                  {myDeliv === "dalam-perjalanan" && (
                    <p className="redup" style={{ fontWeight: 500, marginBottom: 0 }}>
                      Armada {myGroup?.name} sedang menuju {orderBuyer.name}. Menunggu konfirmasi terima dari pembeli.
                    </p>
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
        subtitle={`${myGroup?.name ?? "Kelompok Tani Desa"} · ${myGroup?.village ?? ""}`}
        onRefresh={() => void reload()}
        onLogout={() => void logout()}
        busy={busy}
      />

      <PortalTabs
        ariaLabel="Navigasi Portal Ketua Kelompok"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { key: "validasi", label: `Orderan & Kirim (${activeOrders.length})`, singkat: "Orderan", ikon: "pesanan", jumlah: activeOrders.length },
          { key: "riwayat", label: `Riwayat Selesai (${historyOrders.length})`, singkat: "Riwayat", ikon: "riwayat" },
          { key: "anggota", label: `Anggota & Stok (${myFarmers.length})`, singkat: "Anggota", ikon: "anggota" },
          { key: "tanam", label: "Rencana Tanam Kelompok", singkat: "Tanam", ikon: "tanam" },
        ]}
      />

      <main id="main-content" tabIndex={-1}>
        {tab === "validasi" && (
          <div role="tabpanel" id="panel-validasi" aria-labelledby="tab-validasi">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Orderan &amp; pengiriman kelompok</h2>
                <p className="ps-subtitle">
                  Setujui pesanan masuk, pantau kuota anggota {myGroup?.name}, ajukan harga, dan perbarui armada jemput.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setTab("anggota")}>
                Lihat stok anggota ({myFarmers.length})
              </button>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {activeOrders.length === 0 ? (
                  <EmptyState
                    title={`Belum ada proses berjalan untuk ${myGroup?.name ?? "kelompok Anda"}.`}
                    description="Ketika Pembeli Usaha Catering mengirim pesanan yang membutuhkan pasokan anggota kelompok desa Anda, orderan masuk dan kontrol pengiriman akan tampil di sini."
                    action={
                      <div className="aksi" style={{ justifyContent: "center" }}>
                        <button type="button" className="btn btn-utama" onClick={() => setTab("anggota")}>
                          Lihat stok anggota kelompok
                        </button>
                        {historyOrders.length > 0 && (
                          <button type="button" className="btn" onClick={() => setTab("riwayat")}>
                            Buka riwayat selesai ({historyOrders.length})
                          </button>
                        )}
                      </div>
                    }
                  />
                ) : (
                  <DaftarPesanan orders={activeOrders} perluAksi={ketuaPerluAksi} render={(order) => renderOrderCard(order, false)} />
                )}
              </div>

              {mobile ? (
<RingkasHP state={state} isi={[
  { label: "Perlu setuju", nilai: String(menungguPersetujuanMasukCount) },
  { label: "Perlu harga", nilai: String(menungguKetuaCount) },
  { label: "Kontrak aktif", nilai: String(kontrakAktif) },
]} />
) : (
<aside className="ps-tile ps-summary" aria-label="Ringkasan operasional kelompok">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    {myGroup?.name ?? "Kelompok Anda"}
                  </h2>
                  <p className="redup" style={{ margin: 0 }}>
                    {myGroup?.village} · {myFarmers.length} anggota aktif
                  </p>
                  <div className="ps-kpi-row">
                    <span>Perlu setujui masuk</span>
                    <strong>
                      <Angka value={menungguPersetujuanMasukCount} />
                    </strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Menunggu petani</span>
                    <strong>
                      <Angka value={menungguKuotaCount} />
                    </strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Perlu ajukan harga</span>
                    <strong>
                      <Angka value={menungguKetuaCount} />
                    </strong>
                  </div>
                  <div className="ps-kpi-total">
                    <span>Kontrak aktif</span>
                    <strong>
                      <Angka value={kontrakAktif} />
                    </strong>
                  </div>

                  <GateSummaryBox state={state} />
                  <NotifSidebarList state={state} />

                  <p className="ps-note">
                    Ketua hanya melihat anggota dan angka dari kelompok desanya sendiri; anggota kelompok desa lain
                    tetap terisolasi.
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
                <h2 className="ps-title">Riwayat selesai{mobile ? "" : ` (${myGroup?.name})`}</h2>
                <p className="ps-subtitle">
                  Daftar pesanan yang sudah selesai dikirim dan diterima oleh Pembeli Usaha Catering (atau dibatalkan).
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setTab("validasi")}>
                Kembali ke orderan berjalan
              </button>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {historyOrders.length === 0 ? (
                  <EmptyState
                    title="Belum ada riwayat pengadaan selesai."
                    description="Pesanan yang sudah dikonfirmasi diterima di Usaha Catering akan otomatis pindah ke tab ini."
                    action={
                      <button type="button" className="btn btn-utama" onClick={() => setTab("validasi")}>
                        Kembali ke proses berjalan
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
                    Ringkasan riwayat
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Pesanan selesai</span>
                    <strong>{historyOrders.length}</strong>
                  </div>
                  <p className="ps-note">
                    Pesanan selesai otomatis tersimpan di riwayat kelompok Anda untuk pencatatan panen bersama.
                  </p>
                </div>
              </aside>
)}
            </div>
          </div>
        )}

        {tab === "anggota" && (
          <div role="tabpanel" id="panel-anggota" aria-labelledby="tab-anggota">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Anggota &amp; stok {!mobile && myGroup?.name}</h2>
                <p className="ps-subtitle">
                  Data stok diperbarui langsung oleh masing-masing petani dari Portal Petani mereka.
                </p>
              </div>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {mobile && !memberQuery && !readyFilter && <RakBersama judul="Gudang bersama" petani={myFarmers} />}
<div className="ps-filters-2">
                  <input
                    type="search"
                    aria-label="Cari anggota atau komoditas"
                    placeholder="Cari nama petani, desa, atau komoditas"
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                  />
                  <select
                    aria-label="Filter kesiapan panen"
                    value={readyFilter}
                    onChange={(e) => setReadyFilter(e.target.value as "" | "siap" | "belum")}
                  >
                    <option value="">Semua status panen</option>
                    <option value="siap">Siap Panen</option>
                    <option value="belum">Belum Siap</option>
                  </select>
                </div>

                {filteredFarmers.length === 0 ? (
                  <EmptyState
                    title="Belum ada anggota petani sesuai pencarian."
                    description="Ubah kata kunci pencarian atau petani baru yang mendaftar ke kelompok ini akan tampil otomatis."
                  />
                ) : mobile ? (
<StokPetani petani={filteredFarmers} />
) : (
                  <div className="grid grid-2">
                    {filteredFarmers.map((f, idx) => (
                      <section key={f.id} className="ps-tile">
                        <FieldArt index={idx} />
                        <div className="ps-tile-body">
                          <div className="ps-row">
                            <div>
                              <span className="teks-meta">
                                {f.village} · {f.landHa.toLocaleString("id-ID")} ha
                              </span>
                              <h3 style={{ margin: "0.15rem 0 0" }}>{f.name}</h3>
                            </div>
                            <span className={`badge ${f.readyForHarvest !== false ? "badge-disetujui" : "badge-menunggu"}`}>
                              {f.readyForHarvest !== false ? "Siap Panen" : "Belum Siap"}
                            </span>
                          </div>
                          <div className="stock-mini-grid">
                            {COMMODITY_KEYS.map((c) => (
                              <div key={c} className="stock-mini-item">
                                <span>{COMMODITIES[c].label}</span>
                                <strong>{(f.stock[c] ?? 0).toLocaleString("id-ID")} kg</strong>
                              </div>
                            ))}
                          </div>
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>

              {!mobile && (
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Total stok kelompok
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Anggota siap panen</span>
                    <strong>
                      {myFarmers.filter((f) => f.readyForHarvest !== false).length} / {myFarmers.length}
                    </strong>
                  </div>
                  {groupTotalByCommodity.map((row) => (
                    <div key={row.commodity} className="ps-kpi-row">
                      <span>{row.label}</span>
                      <strong>{row.kg.toLocaleString("id-ID")} kg</strong>
                    </div>
                  ))}
                  <p className="ps-note">
                    Total di atas adalah akumulasi seluruh anggota {myGroup?.name} sebelum dikurangi reservasi pesanan
                    berjalan.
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
                <h2 className="ps-title">Rencana tanam {!mobile && myGroup?.name}</h2>
                <p className="ps-subtitle">
                  Jadwal tanam berselang dihitung dengan prakiraan cuaca lalu dikirim ke akun petani di kelompok Anda.
                </p>
              </div>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {state.schedules.length === 0 ? (
                  <EmptyState
                    title="Belum ada rencana tanam kelompok."
                    description="Gunakan formulir di panel samping untuk menyusun giliran tanam mingguan bagi anggota kelompok desa Anda."
                  />
                ) : (
                  state.schedules.map((schedule: Schedule) => mobile ? (
<KartuTanam key={schedule.id} schedule={schedule} state={state} nama={(i) => farmerName(i.farmerId)}>
{!schedule.coverageNote &&
                          !schedule.chairApprovedAt &&
                          schedule.items.some((i) => i.status === "disetujui") &&
                          schedule.items.every((i) => i.status !== "menunggu") && (
                            <div>
                              <button
                                type="button"
                                className="btn btn-setuju"
                                disabled={busy}
                                onClick={() =>
                                  act(
                                    { type: "approveSchedule", scheduleId: schedule.id, revision: schedule.revision },
                                    "Jadwal disetujui ketua.",
                                  )
                                }
                              >
                                Validasi jadwal kelompok
                              </button>
                            </div>
                          )}
</KartuTanam>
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
                        {!schedule.coverageNote &&
                          !schedule.chairApprovedAt &&
                          schedule.items.some((i) => i.status === "disetujui") &&
                          schedule.items.every((i) => i.status !== "menunggu") && (
                            <div>
                              <button
                                type="button"
                                className="btn btn-setuju"
                                disabled={busy}
                                onClick={() =>
                                  act(
                                    { type: "approveSchedule", scheduleId: schedule.id, revision: schedule.revision },
                                    "Jadwal disetujui ketua.",
                                  )
                                }
                              >
                                Validasi jadwal kelompok
                              </button>
                            </div>
                          )}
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

              <Lipat judul="Susun jadwal tanam" kartu buka={state.schedules.length === 0}>
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Susun jadwal tanam
                  </h2>
                  <form
                    className="grid"
                    style={{ gap: "0.85rem" }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      act(
                        {
                          type: "createSchedule",
                          commodity: sCommodity,
                          weeklyKg: sWeekly,
                          yieldKgHa: Number(new FormData(e.currentTarget).get("yieldKgHa")) || undefined,
                        },
                        "Jadwal tanam kelompok disusun dan dikirim ke petani.",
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
                      Target mingguan (kg)
                      <input
                        type="number"
                        min={1}
                        value={sWeekly}
                        onChange={(e) => setSWeekly(Number(e.target.value))}
                      />
                    </label>
                    <label>
                      Proyeksi per giliran (kg/ha, opsional)
                      <input
                        type="number"
                        name="yieldKgHa"
                        min={1}
                        max={1000000}
                        step={1}
                        placeholder="Sesuai catatan kelompok"
                      />
                    </label>
                    <button className="btn btn-utama" type="submit" disabled={busy}>
                      Susun jadwal
                    </button>
                  </form>
                  <p className="ps-note">
                    Setelah seluruh petani merespons giliran tanamnya, klik Validasi jadwal kelompok untuk mengesahkan
                    Gerbang 1.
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
