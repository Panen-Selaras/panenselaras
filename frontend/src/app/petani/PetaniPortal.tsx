"use client";
import { ScheduleSummary } from "../components/Review";

import { useEffect, useState } from "react";
import {
  COMMODITIES,
  COMMODITY_KEYS,
  createEmptyStock,
  formatOrderSummaryLabel,
  formatRupiah,
  formatTanggal,
  isOrderHistory,
  type Commodity,
  type Order,
  type Schedule,
  type ScheduleItem,
} from "@/lib/types";
import { getPriceForCommodity } from "@/lib/client-tools";
import LokasiPanen from "../LokasiPanen";
import { DaftarPesanan, KepalaPesanan, Lipat, useMobile } from "../components/Panen";
import { KartuTanam, KebunHP, RingkasHP } from "../components/PanenHP";
import {
  Angka,
  BadgeStatus,
  Confetti,
  DeadlineBadge,
  DELIVERY_STEPS,
  EmptyState,
  FieldArt,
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

/** Kuota yang masih menunggu jawaban petani. */
const petaniPerluAksi = (order: Order) =>
  order.status === "menunggu-kuota" && order.quotas.some((q) => q.status === "menunggu" && q.kg > 0);

type PetaniTab = "kuota" | "riwayat" | "tanam" | "lahan";

export default function PetaniPortal() {
  const { state, loading, loadError, busy, toast, setToast, confetti, act, logout, reload } =
    usePortalState("petani");
  const mobile = useMobile();
  const [tab, setTab] = useState<PetaniTab>("kuota");

  const myFarmer = state?.farmers[0];
  const myGroup = state?.groups[0];

  const [stockValues, setStockValues] = useState<Record<Commodity, number>>(createEmptyStock);
  const [landHa, setLandHa] = useState(0.5);
  const [readyForHarvest, setReadyForHarvest] = useState(true);

  const [locLat, setLocLat] = useState(-7.542);
  const [locLng, setLocLng] = useState(110.244);
  const [locVillage, setLocVillage] = useState("");
  const [partialKey, setPartialKey] = useState<string | null>(null);
  const [partialKg, setPartialKg] = useState<number>(1);
  const [negoPrices, setNegoPrices] = useState<Record<string, number>>({});

  useEffect(() => {
    if (myFarmer) {
      const next = createEmptyStock();
      for (const c of COMMODITY_KEYS) {
        next[c] = myFarmer.stock[c] ?? 0;
      }
      setStockValues(next);
      setLandHa(myFarmer.landHa);
      setReadyForHarvest(myFarmer.readyForHarvest !== false);
      setLocLat(myFarmer.lat);
      setLocLng(myFarmer.lng);
      setLocVillage(myFarmer.village);
    }
  }, [myFarmer?.id, myFarmer?.stockUpdatedAt, myFarmer?.lat, myFarmer?.lng, myFarmer?.village]);

  if (loading && !state) {
    return <PortalLoadingState label="Memuat Portal Petani..." />;
  }

  if (!state && loadError) {
    return (
      <PortalErrorState
        title="Gagal memuat Portal Petani"
        message={loadError}
        onRetry={() => void reload()}
        busy={busy}
      />
    );
  }

  if (!state || !myFarmer) {
    return (
      <PortalErrorState
        title="Data akun petani tidak ditemukan"
        message="Akun Anda belum terhubung ke profil petani aktif. Muat ulang atau masuk kembali."
        onRetry={() => void reload()}
        busy={busy}
      />
    );
  }

  const activeOrders = state.orders.filter((o) => !isOrderHistory(o));
  const historyOrders = state.orders.filter((o) => isOrderHistory(o));
  const stockDetails = state.farmerStockDetails ?? [];

  const totalStokSaya = COMMODITY_KEYS.reduce((s, c) => s + (myFarmer.stock[c] ?? 0), 0);
  const kuotaAktifKg = activeOrders.reduce(
    (sum, o) => sum + o.quotas.filter((q) => q.status !== "keluar").reduce((a, q) => a + q.kg, 0),
    0,
  );
  const estimasiHasilSaya = activeOrders.reduce(
    (sum, o) =>
      sum +
      o.quotas
        .filter((q) => q.status !== "keluar")
        .reduce((a, q) => a + q.kg * getPriceForCommodity(o, q.commodity ?? o.commodity, q), 0),
    0,
  );
  const kontrakSaya = activeOrders.filter((o) => o.status === "kontrak-terbit").length;

  function renderOrderCard(order: Order, isHistoryView = false) {
    const meta = state!.farmerOrderMeta?.[order.id];
    const myGroupDeliv = meta?.myGroupDeliveryStatus ?? order.deliveryStatus;
    const curDelivIdx = DELIVERY_STEPS.findIndex((s) => s.key === myGroupDeliv);
    const myActiveQuotas = order.quotas.filter((q) => q.status !== "keluar" && q.kg > 0);
    const myTotalKg = myActiveQuotas.reduce((s, q) => s + q.kg, 0);
    const myTotalAddedKg = myActiveQuotas.reduce((s, q) => s + (q.addedKg ?? 0), 0);
    const myTotalPrevKg = Math.max(0, myTotalKg - myTotalAddedKg);
    const myTotalNilai = myActiveQuotas.reduce(
      (s, q) => s + q.kg * getPriceForCommodity(order, q.commodity ?? oCommodity(order), q),
      0,
    );
    const hasPending = myActiveQuotas.some((q) => q.status === "menunggu") && order.status === "menunggu-kuota";

    function oCommodity(o: Order) {
      return o.commodity;
    }

    const lencana = (
      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              {order.status === "menunggu-kuota" && myActiveQuotas.some((q) => q.status === "menunggu") && (
                <DeadlineBadge deadlineAt={order.quotaDeadlineAt} label="Batas jawab Anda" />
              )}
              {isHistoryView && order.deliveryStatus === "diterima" ? (
                <BadgeStatus status="diterima" />
              ) : (
                <BadgeStatus status={order.status} />
              )}
            </div>
    );

    return (
      <article key={order.id} className={`ps-tile kartu-pesanan${hasPending ? " is-priority" : ""}`}>
        {mobile && (
          <KepalaPesanan
            order={order}
            items={myActiveQuotas.map((q) => ({ commodity: q.commodity ?? order.commodity, totalKg: q.kg }))}
            keterangan={`Untuk ${meta?.buyerName ?? "Pembeli Usaha Catering"}, kirim ${formatTanggal(order.deliveryDate)}`}
            lencana={lencana}
          />
        )}
        <div className="ps-tile-body">
          {!mobile && (
          <div className="ps-row">
            <div>
              <span className="teks-meta">
                {order.id} · {meta?.buyerName ?? "Pembeli Usaha Catering"} · kirim{" "}
                {formatTanggal(order.deliveryDate)} · {myGroup?.name}
              </span>
              <h2 className="judul-seksi" style={{ margin: "0.2rem 0 0" }}>
                {formatOrderSummaryLabel(order)}
              </h2>
            </div>
            {lencana}
          </div>
          )}

          {myActiveQuotas.length > 0 ? (
            <>
              <div className="keputusan-angka">
                <div className="keputusan-utama">
                  <Angka value={myTotalKg} /> <small>kg</small>
                </div>
                <div>
                  <div className="keputusan-nilai-label">Estimasi total bagi hasil Anda</div>
                  <div className="keputusan-nilai">
                    <Angka value={myTotalNilai} prefix="Rp" />
                  </div>
                  <div className="keputusan-nilai-label">
                    {myActiveQuotas.length} jenis bahan makanan dari pesanan {order.totalKg} kg
                    {meta && meta.otherFarmersCount > 0
                      ? ` (bersama ${meta.otherFarmersCount} petani mitra lain)`
                      : ""}
                  </div>
                </div>
              </div>

              {meta?.myPickupOrder && (
                <div>
                  <span className="strip-jemput">
                    Jemput {formatTanggal(order.deliveryDate)} · titik ke-{meta.myPickupOrder} dari{" "}
                    {meta.totalPickupStops} · pukul {meta.myPickupTime}
                    <span className="redup-terang">siapkan {myTotalKg} kg di tepi jalan desa</span>
                  </span>
                </div>
              )}

              {myTotalAddedKg > 0 && (
                <div className="reallocation-box" role="status">
                  <strong>Rincian pengalihan kuota pesanan ini:</strong> diambil sebelumnya{" "}
                  <strong>{myTotalPrevKg.toLocaleString("id-ID")} kg</strong> + tambahan pengalihan{" "}
                  <strong>+{myTotalAddedKg.toLocaleString("id-ID")} kg</strong> ={" "}
                  <strong>total bahan harus disiapkan {myTotalKg.toLocaleString("id-ID")} kg</strong>.
                </div>
              )}
            </>
          ) : (
            <p style={{ fontWeight: 600, margin: 0 }}>
              Anda menolak, melewati batas waktu, atau keluar dari pesanan ini. Agen otomatis mengalihkan kuota ke
              petani lain.
            </p>
          )}

          <div className="grid" style={{ gap: "0.75rem" }}>
            {order.quotas.map((q) => {
              const com = q.commodity ?? order.commodity;
              const unitPrice = getPriceForCommodity(order, com, q);
              const rowKey = `${order.id}::${com}`;
              const expectedBuyerPrice = order.buyerExpectedPrices?.[com] ?? order.buyerExpectedPricePerKg;
              const hasNegotiation = Boolean(expectedBuyerPrice && expectedBuyerPrice > 0);
              const activeNegoPrice = negoPrices[rowKey] ?? expectedBuyerPrice ?? unitPrice;
              const addedKg = q.addedKg ?? 0;
              const hasReallocation = addedKg > 0;
              const prevKg = hasReallocation ? (q.previousKg ?? Math.max(0, q.kg - addedKg)) : q.kg;
              const sourceText =
                q.reallocationSource === "sebagian"
                  ? "petani lain hanya sanggup sebagian"
                  : q.reallocationSource === "timeout"
                    ? "petani lain melewati batas waktu"
                    : "ada petani lain menolak";

              return (
                <div key={rowKey} className="kartu-nested">
                  <div className="baris-atas">
                    <div>
                      <strong>{COMMODITIES[com].label}</strong>
                      <div className="teks-meta">
                        {hasReallocation ? (
                          <>
                            Total harus disiapkan: {q.kg.toLocaleString("id-ID")} kg (sebelumnya{" "}
                            {prevKg.toLocaleString("id-ID")} kg + tambahan +{addedKg.toLocaleString("id-ID")} kg) ·{" "}
                            {formatRupiah(unitPrice)}/kg · estimasi {formatRupiah(q.kg * unitPrice)}
                          </>
                        ) : (
                          <>
                            Kuota Anda: {q.kg.toLocaleString("id-ID")} kg · {formatRupiah(unitPrice)}/kg · estimasi{" "}
                            {formatRupiah(q.kg * unitPrice)}
                          </>
                        )}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                      {hasReallocation && (
                        <span className="badge badge-info">+{addedKg.toLocaleString("id-ID")} kg pengalihan</span>
                      )}
                      {q.status === "menunggu" && order.status === "menunggu-kuota" && (q.deadlineAt ?? order.quotaDeadlineAt) && (
                        <DeadlineBadge deadlineAt={q.deadlineAt ?? order.quotaDeadlineAt} label="Sisa waktu" />
                      )}
                      <BadgeStatus status={q.status} />
                    </div>
                  </div>

                  {hasReallocation && (
                    <div className="reallocation-box reallocation-card" style={{ marginTop: "0.65rem" }}>
                      <div className="reallocation-title">Keterangan pengalihan kuota ({sourceText})</div>
                      <div className="reallocation-grid">
                        <span>
                          Diambil sebelumnya: <strong>{prevKg.toLocaleString("id-ID")} kg</strong>
                        </span>
                        <span>
                          Tambahan pengalihan: <strong>+{addedKg.toLocaleString("id-ID")} kg</strong>
                        </span>
                        <span>
                          Total harus disiapkan: <strong>{q.kg.toLocaleString("id-ID")} kg</strong>
                        </span>
                      </div>
                    </div>
                  )}

                  {meta?.chairmanNegotiationNote && q.status === "menunggu" && order.status === "menunggu-kuota" && (
                    <div className="status-catatan-box" style={{ marginTop: "0.65rem" }}>
                      <strong>Catatan negosiasi Ketua {myGroup?.name}:</strong> {meta.chairmanNegotiationNote} · harga
                      terbaru <strong>{formatRupiah(unitPrice)}/kg</strong>.
                    </div>
                  )}

                  {hasNegotiation && q.status === "menunggu" && order.status === "menunggu-kuota" && (
                    <div className="status-catatan-box" style={{ marginTop: "0.65rem" }}>
                      <div>
                        <strong>Negosiasi Harga dari {meta?.buyerName ?? "Pembeli"}:</strong> Pembeli mengharapkan harga{" "}
                        <strong>{formatRupiah(expectedBuyerPrice!)}/kg</strong> (penawaran sebelumnya{" "}
                        {formatRupiah(unitPrice)}/kg).
                      </div>
                      {order.buyerFeedback && (
                        <div style={{ marginTop: "0.25rem" }}>Catatan pembeli: {order.buyerFeedback}</div>
                      )}
                      <div
                        style={{
                          marginTop: "0.55rem",
                          display: "flex",
                          gap: "0.6rem",
                          flexWrap: "wrap",
                          alignItems: "end",
                        }}
                      >
                        <label style={{ flex: "1 1 200px" }}>
                          Harga kesepakatan Anda (Rp/kg)
                          <input
                            type="number"
                            min={500}
                            step={500}
                            value={activeNegoPrice}
                            onChange={(e) =>
                              setNegoPrices((prev) => ({ ...prev, [rowKey]: Number(e.target.value) }))
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="btn btn-kecil"
                          onClick={() =>
                            setNegoPrices((prev) => ({ ...prev, [rowKey]: expectedBuyerPrice! }))
                          }
                        >
                          Ikuti harga harapan ({formatRupiah(expectedBuyerPrice!)})
                        </button>
                      </div>
                    </div>
                  )}

                  {q.status === "menunggu" && order.status === "menunggu-kuota" && (
                    <>
                      <div className="aksi-keputusan" style={{ marginTop: "0.75rem" }}>
                        <button
                          type="button"
                          className="btn btn-setuju btn-keputusan"
                          disabled={busy}
                          onClick={() => {
                            setPartialKey(null);
                            void act(
                              {
                                type: "quotaDecision",
                                orderId: order.id,
                                commodity: com,
                                approve: true,
                                counterPricePerKg: hasNegotiation ? activeNegoPrice : undefined,
                              },
                              hasNegotiation
                                ? `Kuota ${q.kg} kg ${COMMODITIES[com].label} disetujui pada harga ${formatRupiah(activeNegoPrice)}/kg.`
                                : `Kuota ${q.kg} kg ${COMMODITIES[com].label} disetujui. Terima kasih!`,
                              { confetti: true },
                            );
                          }}
                        >
                          {hasNegotiation
                            ? `Setuju (${q.kg} kg @ ${formatRupiah(activeNegoPrice)}/kg)`
                            : `Setuju (${q.kg} kg ${COMMODITIES[com].label})`}
                        </button>
                        {q.kg > 1 && (
                          <button
                            type="button"
                            className="btn btn-sebagian btn-keputusan"
                            disabled={busy}
                            aria-expanded={partialKey === rowKey}
                            onClick={() => {
                              if (partialKey === rowKey) {
                                setPartialKey(null);
                              } else {
                                setPartialKey(rowKey);
                                setPartialKg(Math.max(1, Math.min(q.kg - 1, Math.floor(q.kg / 2))));
                              }
                            }}
                          >
                            Sanggup sebagian
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-tolak btn-keputusan"
                          disabled={busy}
                          onClick={() => {
                            setPartialKey(null);
                            void act(
                              { type: "quotaDecision", orderId: order.id, commodity: com, approve: false },
                              `Kuota ${COMMODITIES[com].label} ditolak dan dialihkan ke petani lain.`,
                            );
                          }}
                        >
                          Tolak
                        </button>
                      </div>

                      {partialKey === rowKey && q.kg > 1 && (
                        <div className="kotak-sebagian">
                          <label htmlFor={`partial-${rowKey}`}>
                            Jumlah {COMMODITIES[com].label} yang sanggup Anda penuhi (1 sampai {q.kg - 1} kg):
                          </label>
                          <div className="sebagian-baris">
                            <input
                              id={`partial-${rowKey}`}
                              type="number"
                              min={1}
                              max={q.kg - 1}
                              value={partialKg}
                              onChange={(e) => setPartialKg(Number(e.target.value))}
                            />
                            <button
                              type="button"
                              className="btn btn-setuju"
                              disabled={
                                busy ||
                                !Number.isFinite(partialKg) ||
                                Math.round(partialKg) < 1 ||
                                Math.round(partialKg) >= q.kg
                              }
                              onClick={() => {
                                const kirimKg = Math.round(partialKg);
                                setPartialKey(null);
                                void act(
                                  {
                                    type: "quotaDecision",
                                    orderId: order.id,
                                    commodity: com,
                                    approve: true,
                                    acceptedKg: kirimKg,
                                    counterPricePerKg: hasNegotiation ? activeNegoPrice : undefined,
                                  },
                                  `Anda menyanggupi ${kirimKg} kg ${COMMODITIES[com].label}. Sisa ${q.kg - kirimKg} kg otomatis dialihkan.`,
                                  { confetti: true },
                                );
                              }}
                            >
                              Kirim{" "}
                              {Number.isFinite(partialKg)
                                ? Math.max(1, Math.min(q.kg - 1, Math.round(partialKg)))
                                : 0}{" "}
                              kg
                            </button>
                            <button className="btn" type="button" disabled={busy} onClick={() => setPartialKey(null)}>
                              Batal
                            </button>
                          </div>
                          <p className="redup teks-kecil" style={{ margin: "0.55rem 0 0" }}>
                            {Number.isFinite(partialKg) &&
                            Math.round(partialKg) >= 1 &&
                            Math.round(partialKg) < q.kg ? (
                              <>
                                Estimasi bagi hasil:{" "}
                                <strong>
                                  {formatRupiah(
                                    Math.round(partialKg) * (hasNegotiation ? activeNegoPrice : unitPrice),
                                  )}
                                </strong>{" "}
                                · Sisa <strong>{q.kg - Math.round(partialKg)} kg</strong> dialihkan ke kelompok Anda
                                atau kelompok desa terdekat.
                              </>
                            ) : (
                              <>Masukkan angka antara 1 sampai {q.kg - 1} kg.</>
                            )}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {order.status === "menunggu-konfirmasi-pembeli" && (
            <div className="ps-note">
              Stok gabungan kelompok belum mencukupi seluruh pesanan. Menunggu konfirmasi {meta?.buyerName ?? "pembeli"}{" "}
              apakah tetap menerima pasokan parsial atau membatalkan pesanan.
            </div>
          )}

          {order.status === "gagal" && (
            <div className="status-gagal-box" role="status">
              Pesanan ini dibatalkan karena kekurangan pasokan belum terpenuhi atau ditolak pembeli.
            </div>
          )}

          {order.status === "menunggu-ketua" && (
            <div className="ps-note">
              Semua petani setuju. Menunggu Ketua Kelompok mengecek data dan mengajukan harga final ke pembeli.
            </div>
          )}

          {order.status === "menunggu-kontrak" && (
            <div className="ps-note">
              Ketua sudah mengajukan harga. Menunggu persetujuan kontrak dari {meta?.buyerName ?? "pembeli"}.
            </div>
          )}

          {order.status === "kontrak-terbit" && (
            <div className="kartu kartu-gelap">
              <div className="baris-atas">
                <strong>
                  Kontrak {order.contractNo} · Status Penjemputan {myGroup?.name}
                </strong>
                <BadgeStatus status={myGroupDeliv} />
              </div>
              <div className="delivery-stepper">
                {DELIVERY_STEPS.map((st, sIdx) => {
                  const done = sIdx < curDelivIdx || myGroupDeliv === "diterima";
                  const active = sIdx === curDelivIdx && myGroupDeliv !== "diterima";
                  return (
                    <div key={st.key} className={`delivery-step${done ? " selesai" : active ? " aktif" : ""}`}>
                      <strong>{st.title}</strong>
                      <span>{st.desc}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!isHistoryView && myActiveQuotas.length > 0 && (
            <div className="ps-divider-row blok-lokasi">
              <h3 className="sub-judul">Lokasi desa saya dan {meta?.buyerName ?? state!.buyer.name}</h3>
              <LokasiPanen state={state!} order={order} bagian="peta" />
            </div>
          )}
        </div>
      </article>
    );
  }

  function aksiGiliran(schedule: Schedule, item: ScheduleItem) {
    return (
<>
{item.status === "disetujui" &&
                                  schedule.chairApprovedAt &&
                                  !item.harvestedAt &&
                                  item.harvestDate <= new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10) && (
                                    <form
                                      className="ps-review"
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        const kg = Number(new FormData(e.currentTarget).get("kg"));
                                        if (
                                          window.confirm(
                                            "Catat " +
                                              kg +
                                              " kg hasil panen baru? Berat akan ditambahkan satu kali ke stok.",
                                          )
                                        )
                                          void act(
                                            {
                                              type: "recordHarvest",
                                              scheduleId: schedule.id,
                                              slotId: item.slotId,
                                              revision: schedule.revision,
                                              kg,
                                            },
                                            "Realisasi panen tersimpan.",
                                          );
                                      }}
                                    >
                                      <label>
                                        Hasil panen baru (kg)
                                        <input name="kg" type="number" min={0} max={1000000} step={1} required />
                                      </label>
                                      <p className="teks-meta">
                                        Hanya masukkan hasil yang belum tercatat di stok. Isi 0 jika gagal panen.
                                      </p>
                                      <button className="btn btn-setuju" disabled={busy}>
                                        Catat hasil panen
                                      </button>
                                    </form>
                                  )}
                                {item.status === "menunggu" && (
                                  <div className="aksi">
                                    <button
                                      type="button"
                                      className="btn btn-setuju btn-kecil"
                                      disabled={busy}
                                      onClick={() =>
                                        act(
                                          {
                                            type: "scheduleDecision",
                                            scheduleId: schedule.id,
                                            slotId: item.slotId,
                                            revision: schedule.revision,
                                            approve: true,
                                          },
                                          "Jadwal tanam Anda disetujui.",
                                          { confetti: true },
                                        )
                                      }
                                    >
                                      Setuju jadwal ini
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-tolak btn-kecil"
                                      disabled={busy}
                                      onClick={() =>
                                        act(
                                          {
                                            type: "scheduleDecision",
                                            scheduleId: schedule.id,
                                            slotId: item.slotId,
                                            revision: schedule.revision,
                                            approve: false,
                                          },
                                          "Jadwal ditolak. Slot dialihkan ke petani lain.",
                                        )
                                      }
                                    >
                                      Tolak
                                    </button>
                                  </div>
                                )}
</>
    );
  }

  function renderDaftarStokCard(compact = false) {
    return (
      <section className="ps-tile" aria-label="Daftar Stok Kebun Saya">
        <div className="ps-tile-body">
          <div className="ps-row">
            <div>
              <span className="teks-meta">
                {myGroup?.name} · {myFarmer!.village} · Luas lahan {myFarmer!.landHa.toLocaleString("id-ID")} ha
                {myFarmer!.stockUpdatedAt
                  ? ` · diperbarui ${new Date(myFarmer!.stockUpdatedAt).toLocaleTimeString("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : ""}
              </span>
              <h2 className="judul-seksi" style={{ margin: "0.2rem 0 0" }}>
                Daftar stok kebun saya
              </h2>
            </div>
            <span className={`badge ${myFarmer!.readyForHarvest !== false ? "badge-disetujui" : "badge-menunggu"}`}>
              {myFarmer!.readyForHarvest !== false ? "Siap Panen" : "Belum Siap Panen"}
            </span>
          </div>

          <div className="stock-table-wrap">
            <table className="stock-table tabel-5">
              <thead>
                <tr>
                  <th>Bahan Makanan</th>
                  <th>Kategori</th>
                  <th>Input Kebun</th>
                  <th>Terkunci</th>
                  <th>Siap Dipesan</th>
                </tr>
              </thead>
              <tbody>
                {stockDetails.map((row) => (
                  <tr key={row.commodity}>
                    <td>
                      <strong>{row.label}</strong>
                    </td>
                    <td data-label="Kategori">{row.category}</td>
                    <td data-label="Input Kebun">{row.totalStockKg.toLocaleString("id-ID")} kg</td>
                    <td data-label="Terkunci">{row.reservedKg.toLocaleString("id-ID")} kg</td>
                    <td data-label="Siap Dipesan">
                      <strong>{row.availableKg.toLocaleString("id-ID")} kg</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {compact && (
            <div>
              <button type="button" className="btn btn-utama" onClick={() => setTab("lahan")}>
                Ubah input kebun &amp; status siap
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="shell">
      <PortalHeader
        state={state}
        subtitle={`${myGroup?.name ?? "Kelompok Tani Desa"} · ${myFarmer.village} (${myFarmer.landHa} ha)`}
        onRefresh={() => void reload()}
        onLogout={() => void logout()}
        busy={busy}
      />

      <PortalTabs
        ariaLabel="Navigasi Portal Petani"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { key: "kuota", label: `Tugas & Kuota (${activeOrders.length})`, singkat: "Tugas", ikon: "pesanan", jumlah: activeOrders.length },
          { key: "riwayat", label: `Riwayat Selesai (${historyOrders.length})`, singkat: "Riwayat", ikon: "riwayat" },
          { key: "tanam", label: "Jadwal Tanam Saya", singkat: "Tanam", ikon: "tanam" },
          { key: "lahan", label: "Kebun Saya & Daftar Stok", singkat: "Kebun", ikon: "kelompok" },
        ]}
      />

      <main id="main-content" tabIndex={-1}>
        {tab === "kuota" && (
          <div role="tabpanel" id="panel-kuota" aria-labelledby="tab-kuota">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Tugas &amp; kuota panen saya</h2>
                <p className="ps-subtitle">
                  Tinjau jatah panen untuk kebun Anda, rincian pengalihan, dan jadwal penjemputan.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setTab("lahan")}>
                Perbarui stok kebun
              </button>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {activeOrders.length === 0 ? (
                  <EmptyState
                    title="Tidak ada tugas kuota yang sedang berjalan saat ini."
                    description="Saat pembeli Usaha Catering membuat pesanan baru yang membutuhkan stok kebun Anda, kuota akan muncul di sini."
                    action={
                      <div className="aksi" style={{ justifyContent: "center" }}>
                        <button type="button" className="btn btn-utama" onClick={() => setTab("lahan")}>
                          Input kebun saya &amp; stok
                        </button>
                        {historyOrders.length > 0 && (
                          <button type="button" className="btn" onClick={() => setTab("riwayat")}>
                            Lihat riwayat selesai ({historyOrders.length})
                          </button>
                        )}
                      </div>
                    }
                  />
                ) : (
                  <DaftarPesanan orders={activeOrders} perluAksi={petaniPerluAksi} render={(order) => renderOrderCard(order, false)} />
                )}

                {!mobile && renderDaftarStokCard(true)}
              </div>

              {mobile ? (
<RingkasHP state={state} isi={[
  { label: "Kuota", nilai: `${kuotaAktifKg.toLocaleString("id-ID")} kg` },
  { label: "Kontrak", nilai: String(kontrakSaya) },
  { label: "Bagi hasil", nilai: `Rp${estimasiHasilSaya.toLocaleString("id-ID")}` },
]} />
) : (
<aside className="ps-tile ps-summary" aria-label="Ringkasan kebun dan kuota saya">
                <div className="ps-tile-body">
                  <div className="ps-row">
                    <h2 className="judul-seksi" style={{ margin: 0 }}>
                      Ringkasan saya
                    </h2>
                    <span
                      className={`badge ${myFarmer.readyForHarvest !== false ? "badge-disetujui" : "badge-menunggu"}`}
                    >
                      {myFarmer.readyForHarvest !== false ? "Siap Panen" : "Belum Siap"}
                    </span>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Kuota berjalan</span>
                    <strong>
                      <Angka value={kuotaAktifKg} suffix=" kg" />
                    </strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Kontrak berjalan</span>
                    <strong>
                      <Angka value={kontrakSaya} />
                    </strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Total stok kebun</span>
                    <strong>
                      <Angka value={totalStokSaya} suffix=" kg" />
                    </strong>
                  </div>
                  <div className="ps-kpi-total">
                    <span>Estimasi bagi hasil</span>
                    <strong>
                      <Angka value={estimasiHasilSaya} prefix="Rp" />
                    </strong>
                  </div>

                  <NotifSidebarList state={state} />

                  <button type="button" className="btn btn-utama" onClick={() => setTab("lahan")}>
                    Kelola kebun &amp; stok
                  </button>
                  <p className="ps-note">
                    Data kebun dan kuota Anda hanya terlihat oleh Anda dan Ketua Kelompok {myGroup?.name}.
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
                <h2 className="ps-title">Riwayat panen selesai</h2>
                <p className="ps-subtitle">
                  Pesanan yang sudah selesai diambil dan dikonfirmasi diterima oleh Pembeli Usaha Catering.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setTab("kuota")}>
                Kembali ke tugas berjalan
              </button>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {historyOrders.length === 0 ? (
                  <EmptyState
                    title="Belum ada riwayat panen yang selesai diambil."
                    description="Setelah pengiriman dikonfirmasi diterima oleh Pembeli Usaha Catering, catatan selesai akan pindah ke halaman ini."
                    action={
                      <button type="button" className="btn btn-utama" onClick={() => setTab("kuota")}>
                        Lihat tugas berjalan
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
                  <p className="ps-note">
                    Setiap pengantaran yang selesai dikonfirmasi pembeli tercatat di halaman ini.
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
                <h2 className="ps-title">Jadwal tanam saya</h2>
                <p className="ps-subtitle">
                  Setujui giliran tanam Anda dan laporkan hasil panen setelah tanggal panen tiba.
                </p>
              </div>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {state.schedules.length === 0 ? (
                  <EmptyState
                    title="Belum ada jadwal tanam yang ditugaskan kepada Anda."
                    description="Saat Pembeli Usaha Catering atau Ketua Kelompok menyusun jadwal tanam baru, giliran tanam Anda akan tampil di sini beserta prakiraan cuaca."
                  />
                ) : (
                  state.schedules.map((schedule: Schedule) => mobile ? (
<KartuTanam key={schedule.id} schedule={schedule} state={state} nama={() => "Giliran Anda"}>
{schedule.items.map((item, i) => (
  <div key={item.slotId ?? i}>
    <p>Tanam {formatTanggal(item.plantDate)}, panen {item.kg} kg pada {formatTanggal(item.harvestDate)}.</p>
    {aksiGiliran(schedule, item)}
  </div>
))}
</KartuTanam>
) : (
<article key={schedule.id} className="ps-tile">
                      <div className="ps-tile-body">
                        <div className="ps-row">
                          <div>
                            <span className="teks-meta">
                              {schedule.id} · revisi {schedule.revision} · Gerbang 1 (khusus slot Anda)
                            </span>
                            <h3 className="judul-seksi" style={{ margin: "0.2rem 0 0" }}>
                              Jadwal {COMMODITIES[schedule.commodity].label} · Target Kelompok {schedule.weeklyKg}{" "}
                              kg/minggu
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
                                  <span className="nama-petani">Giliran Anda (Minggu ke-{item.plantWeek})</span>
                                  <BadgeStatus status={item.status} />
                                </div>
                                <div className="teks-meta">
                                  Mulai tanam: {formatTanggal(item.plantDate)}, target panen {item.kg} kg pada{" "}
                                  {formatTanggal(item.harvestDate)}
                                </div>
                                {aksiGiliran(schedule, item)}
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

              {!mobile && (
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Ringkasan tanam
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Jadwal aktif</span>
                    <strong>{state.schedules.length}</strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Sumber cuaca</span>
                    <strong>{state.weatherSource === "open-meteo" ? "Open-Meteo" : "Estimasi lokal"}</strong>
                  </div>
                  <p className="ps-note">
                    Giliran tanam yang Anda setujui akan divalidasi oleh Ketua Kelompok sebelum panen dicatat ke stok.
                  </p>
                </div>
              </aside>
)}
            </div>
          </div>
        )}

        {tab === "lahan" && (
          <div role="tabpanel" id="panel-lahan" aria-labelledby="tab-lahan">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Kebun saya &amp; daftar stok</h2>
                <p className="ps-subtitle">
                  Perbarui stok tiap komoditas, status siap panen, dan titik lokasi jemput kebun Anda.
                </p>
              </div>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {mobile ? (
<KebunHP
  nilai={stockValues}
  ubah={(c, kg) => setStockValues((prev) => ({ ...prev, [c]: kg }))}
  rincian={stockDetails}
  siap={readyForHarvest}
  setSiap={setReadyForHarvest}
  lahan={landHa}
  setLahan={setLandHa}
  busy={busy}
  simpan={() =>
    void act(
      { type: "updateStock", landHa, readyForHarvest, stock: stockValues },
      `Data kebun & daftar stok disimpan (${readyForHarvest ? "Siap Panen" : "Belum Siap"}).`,
      { confetti: readyForHarvest },
    )
  }
/>
) : (
<section className="ps-tile is-priority">
                  <FieldArt index={1} />
                  <div className="ps-tile-body">
                    <h2 className="judul-seksi" style={{ margin: 0 }}>
                      Input kebun saya &amp; kesiapan panen
                    </h2>
                    <p className="sub-seksi" style={{ margin: 0 }}>
                      Masukkan stok tiap jenis bahan makanan di kebun Anda lalu tandai status siap panen.
                    </p>
                    <form
                      className="grid"
                      style={{ gap: "1rem" }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        act(
                          {
                            type: "updateStock",
                            landHa,
                            readyForHarvest,
                            stock: stockValues,
                          },
                          `Data kebun & daftar stok disimpan (${readyForHarvest ? "Siap Panen" : "Belum Siap"}).`,
                          { confetti: readyForHarvest },
                        );
                      }}
                    >
                      <div className="form-grid">
                        {COMMODITY_KEYS.map((c) => (
                          <label key={c}>
                            {COMMODITIES[c].label} (kg)
                            <input
                              type="number"
                              min={0}
                              value={stockValues[c]}
                              onChange={(e) =>
                                setStockValues((prev) => ({ ...prev, [c]: Number(e.target.value) }))
                              }
                            />
                          </label>
                        ))}
                        <label>
                          Luas lahan (ha)
                          <input
                            type="number"
                            step="0.1"
                            min={0.1}
                            value={landHa}
                            onChange={(e) => setLandHa(Number(e.target.value))}
                          />
                        </label>
                      </div>

                      <label className="ready-checkbox-row">
                        <input
                          type="checkbox"
                          checked={readyForHarvest}
                          onChange={(e) => setReadyForHarvest(e.target.checked)}
                        />
                        <span>Kebun saya siap panen dan siap menerima pesanan pembeli Usaha Catering</span>
                      </label>

                      <div className="aksi" style={{ marginTop: 0 }}>
                        <button type="submit" className="btn btn-utama" disabled={busy}>
                          {readyForHarvest ? "Simpan kebun saya & tandai siap" : "Simpan kebun saya (belum siap)"}
                        </button>
                      </div>
                    </form>
                  </div>
                </section>
)}

                {!mobile && renderDaftarStokCard(false)}
              </div>

              <Lipat judul="Titik jemput kebun" kartu>
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Lokasi titik jemput kebun
                  </h2>
                  <p className="redup" style={{ margin: 0 }}>
                    Titik ini dipakai untuk penjemputan, peta desa, dan perhitungan jarak ke Usaha Catering.
                  </p>
                  <div className="cmd-chips" style={{ marginTop: 0 }}>
                    {LOCATION_PRESETS.slice(3).map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className="cmd-chip"
                        onClick={() => {
                          setLocLat(p.lat);
                          setLocLng(p.lng);
                          setLocVillage(p.address);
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
                        { type: "registerLocation", lat: locLat, lng: locLng, label: locVillage },
                        "Lokasi titik jemput kebun Anda diperbarui.",
                      );
                    }}
                  >
                    <label>
                      Desa / titik jemput
                      <input type="text" value={locVillage} onChange={(e) => setLocVillage(e.target.value)} />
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
                    <button type="submit" className="btn btn-utama" disabled={busy}>
                      Simpan lokasi kebun
                    </button>
                  </form>
                  <p className="ps-note">
                    Stok yang sudah terkunci di pesanan berjalan tidak bisa dipesan ganda oleh pembeli lain.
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
