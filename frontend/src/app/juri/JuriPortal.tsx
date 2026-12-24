"use client";
import { ScheduleSummary, Impact } from "../components/Review";

import { useState } from "react";
import {
  COMMODITIES,
  COMMODITY_KEYS,
  formatOrderSummaryLabel,
  getOrderItems,
  formatRupiah,
  formatTanggal,
  isOrderHistory,
  type AgentLog,
  type Commodity,
  type Order,
  type Schedule,
} from "@/lib/types";
import { buatKontrak, getPriceForCommodity, hitungBagiHasil } from "@/lib/client-tools";
import LokasiPanen from "../LokasiPanen";
import { DaftarPesanan, KepalaPesanan, Lipat, useMobile } from "../components/Panen";
import { KartuTanam, Kios, RakBersama, RingkasHP, StokPetani } from "../components/PanenHP";
import {
  Angka,
  BadgeStatus,
  Confetti,
  ConfirmModal,
  computeGates,
  DeadlineBadge,
  EmptyState,
  FieldArt,
  GateSummaryBox,
  NotifSidebarList,
  PortalErrorState,
  PortalFooter,
  PortalHeader,
  PortalLoadingState,
  PortalTabs,
  teksBersih,
  ToastModal,
  usePortalState,
  WeatherGrid,
} from "../components/PortalShared";

function auditDisplay(log: AgentLog) {
  const tool = log.tool.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
  if (log.tool !== "jejak_agen") return { ...log, tool };
  const input = log.input.startsWith("Gemini /") ? "Perencanaan otomatis" : "Perhitungan lokal";
  const output = log.output
    .replace(/^cek_stoc?k\b/, "Cek stok kelompok terdekat")
    .replace(/^cari_cadangan\b/, "Cek stok gabungan")
    .replace(/^ajukan_draf\b/, "Usulan pembagian")
    .replace(/, kurang 0 kg\b/g, " (cukup)");
  return {
    ...log,
    tool: "Langkah pengadaan",
    input,
    output: COMMODITY_KEYS.reduce(
      (text, key) => text.replaceAll(key + " tersedia", COMMODITIES[key].label + " tersedia"),
      output,
    ),
  };
}

type JuriTab = "ringkasan" | "riwayat" | "stok" | "tanam" | "log";

export default function JuriPortal() {
  const { state, loading, loadError, busy, toast, setToast, confetti, act, logout, reload } = usePortalState("juri");
  const mobile = useMobile();
  const [batasLog, setBatasLog] = useState(20);
  const [tab, setTab] = useState<JuriTab>("ringkasan");
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  if (loading && !state) {
    return <PortalLoadingState label="Memuat Portal Audit Juri..." />;
  }

  if (!state && loadError) {
    return (
      <PortalErrorState
        title="Gagal memuat Portal Audit Juri"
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
        title="Data audit belum siap"
        message="Server tidak mengembalikan data audit. Coba muat ulang atau masuk kembali."
        onRetry={() => void reload()}
        busy={busy}
      />
    );
  }

  const farmerName = (id: string) => state.farmers.find((f) => f.id === id)?.name ?? id;
  const groupName = (id: string) => state.groups.find((g) => g.id === id)?.name ?? id;

  const activeOrders = state.orders.filter((o) => !isOrderHistory(o));
  const historyOrders = state.orders.filter((o) => isOrderHistory(o));
  const totalNilaiAktif = activeOrders.reduce((s, o) => s + hitungBagiHasil(o.quotas, o).totalNilai, 0);
  const kontrakTerbit = activeOrders.filter((o) => o.status === "kontrak-terbit").length;

  function renderOrderCard(order: Order, isHistoryView = false) {
    const orderBuyer = state!.buyers.find((b) => b.id === order.buyerId) ?? state!.buyer;
    const bagi = hitungBagiHasil(order.quotas, order);
    const kontrak = buatKontrak(order, orderBuyer, state!.farmers, state!.groups);
    const submissions = Object.values(order.groupSubmissions ?? {});

    const peta = !isHistoryView && (
      <div className="ps-divider-row blok-lokasi">
        <h3 className="sub-judul">Lokasi catering dan desa pemasok</h3>
        <LokasiPanen state={state!} order={order} bagian={mobile ? "peta" : "semua"} />
      </div>
    );
    const lencana = (
      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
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
            </div>
    );

    return (
      <article key={order.id} className="ps-tile kartu-pesanan">
        {mobile && (
          <KepalaPesanan
            order={order}
            items={getOrderItems(order)}
            keterangan={`${orderBuyer.name}, ${formatRupiah(bagi.totalNilai)}. Pengiriman: ${order.deliveryStatus}`}
            lencana={lencana}
          />
        )}
        <div className="ps-tile-body">
          {mobile && <LokasiPanen state={state!} order={order} bagian="porsi" />}
          {mobile && peta}
          {!mobile && (
          <div className="ps-row">
            <div>
              <span className="teks-meta">
                {order.id} · Pembeli: {orderBuyer.name} · revisi {order.revision} · pengiriman: {order.deliveryStatus}
              </span>
              <h2 className="judul-seksi" style={{ margin: "0.2rem 0 0" }}>
                {formatOrderSummaryLabel(order)}
              </h2>
            </div>
            {lencana}
          </div>
          )}

          <div className="ps-chips">
            <span>Total {formatRupiah(bagi.totalNilai)}</span>
            <span>{order.quotas.filter((q) => q.status !== "keluar").length} kuota aktif</span>
          </div>

          {order.aiSummary && (
            <Lipat judul="Catatan agen">
              <p className="ps-note">{order.aiSummary}</p>
            </Lipat>
          )}

          {submissions.length > 0 && (
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {submissions.map((sub) => {
                const priceText = Object.entries(sub.itemPrices)
                  .map(([c, p]) => `${COMMODITIES[c as Commodity]?.label ?? c} ${formatRupiah(Number(p))}`)
                  .join(", ");
                return (
                  <span key={sub.groupId} className="badge badge-info">
                    {groupName(sub.groupId)}:{" "}
                    {!sub.orderAccepted
                      ? "Menunggu setuju pesanan"
                      : sub.negotiationPendingBuyer
                        ? "Menunggu approval Catering"
                        : sub.status === "diajukan"
                          ? "Harga diajukan"
                          : "Menunggu Ketua"}
                    {priceText ? ` (${priceText})` : ""} · kirim{" "}
                    {sub.deliveryStatus === "belum" ? "belum" : sub.deliveryStatus}
                  </span>
                );
              })}
            </div>
          )}

          <Lipat judul={`Rincian kuota (${order.quotas.length})`}>
          <div className="ps-divider-row">
            <div className="grid grid-2" style={{ gap: "0 2rem" }}>
              {order.quotas.map((q) => {
                const com = q.commodity ?? order.commodity;
                const activePrice = getPriceForCommodity(order, com, q);
                const pct = order.totalKg ? Math.round((q.kg / order.totalKg) * 100) : 0;
                const f = state!.farmers.find((x) => x.id === q.farmerId);
                const kel = f ? ` · ${groupName(f.groupId)}` : "";
                return (
                  <div key={`${q.farmerId}-${com}`} className="baris-kuota">
                    <div className="baris-atas">
                      <span className="nama-petani">
                        {farmerName(q.farmerId)} · {COMMODITIES[com].label}
                        <span className="teks-meta">{kel}</span>
                      </span>
                      <BadgeStatus status={q.status} />
                    </div>
                    <div className="teks-meta">
                      {q.kg} kg ({pct}%) · {formatRupiah(activePrice)}/kg · {formatRupiah(q.kg * activePrice)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </Lipat>

          <Lipat judul="Ringkasan kontrak">
            <p className="teks-meta" style={{ margin: 0 }}>
              {kontrak.ringkasan}
            </p>
          </Lipat>

          {!mobile && peta}
        </div>
      </article>
    );
  }

  return (
    <div className="shell">
      <PortalHeader
        state={state}
        subtitle="Audit lintas Pembeli Usaha Catering, Ketua Kelompok Desa, Petani, serta Log Agent AI"
        onRefresh={() => void reload()}
        onResetDemo={() => setConfirmResetOpen(true)}
        onLogout={() => void logout()}
        busy={busy}
      />

      <PortalTabs
        ariaLabel="Navigasi Portal Audit Juri"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { key: "ringkasan", label: `Proses Berjalan (${activeOrders.length})`, singkat: "Proses", ikon: "pesanan", jumlah: activeOrders.length },
          { key: "riwayat", label: `Riwayat Pesanan (${historyOrders.length})`, singkat: "Riwayat", ikon: "riwayat" },
          { key: "stok", label: `Stok Petani (${state.farmers.length})`, singkat: "Stok", ikon: "kelompok" },
          { key: "tanam", label: "Jadwal Tanam & Cuaca", singkat: "Tanam", ikon: "tanam" },
          { key: "log", label: `Log Agent (${state.logs.length})`, singkat: "Log", ikon: "log" },
        ]}
      />

      <main id="main-content" tabIndex={-1}>
        {tab === "ringkasan" && (
          <div role="tabpanel" id="panel-ringkasan" aria-labelledby="tab-ringkasan">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Audit lintas peran &amp; tool calling</h2>
                <p className="ps-subtitle">
                  Pantau seluruh proses pengadaan aktif, pemecahan kuota antar-kelompok, dan lokasi desa
                  pemasok secara menyeluruh.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setTab("log")}>
                Buka Log Agent ({state.logs.length})
              </button>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {!mobile && <Impact state={state} />}
                {activeOrders.length === 0 ? (
                  <EmptyState
                    title="Tidak ada proses pesanan yang sedang berjalan."
                    description="Buka tab Riwayat Pesanan untuk melihat pengadaan yang sudah diterima atau klik Reset Data Demo untuk memulai ulang skenario awal."
                    action={
                      <div className="aksi" style={{ justifyContent: "center" }}>
                        {historyOrders.length > 0 && (
                          <button type="button" className="btn btn-utama" onClick={() => setTab("riwayat")}>
                            Lihat riwayat pesanan ({historyOrders.length})
                          </button>
                        )}
                        <button type="button" className="btn" onClick={() => setConfirmResetOpen(true)}>
                          Reset data demo
                        </button>
                      </div>
                    }
                  />
                ) : (
                  <DaftarPesanan orders={activeOrders} render={(order) => renderOrderCard(order, false)} />
                )}
                {mobile && <Impact state={state} />}
              </div>

              {mobile ? (
<RingkasHP state={state} isi={[
  { label: "Berjalan", nilai: String(activeOrders.length) },
  { label: "Kontrak", nilai: String(kontrakTerbit) },
  { label: "Nilai aktif", nilai: `Rp${totalNilaiAktif.toLocaleString("id-ID")}` },
]}>
  <button type="button" className="btn btn-tolak" disabled={busy} onClick={() => setConfirmResetOpen(true)}>
    Reset data demo
  </button>
</RingkasHP>
) : (
<aside className="ps-tile ps-summary" aria-label="Ringkasan audit sistem">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Ringkasan audit
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Pesanan berjalan</span>
                    <strong>
                      <Angka value={activeOrders.length} />
                    </strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Kontrak berjalan</span>
                    <strong>
                      <Angka value={kontrakTerbit} />
                    </strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Pemanggilan tool AI</span>
                    <strong>
                      <Angka value={state.logs.length} />
                    </strong>
                  </div>
                  <div className="ps-kpi-total">
                    <span>Total nilai aktif</span>
                    <strong>
                      <Angka value={totalNilaiAktif} prefix="Rp" />
                    </strong>
                  </div>

                  <GateSummaryBox state={state} />
                  <NotifSidebarList state={state} />

                  <button type="button" className="btn btn-utama" onClick={() => setTab("log")}>
                    Periksa Log Agent ({state.logs.length})
                  </button>
                  <button
                    type="button"
                    className="btn btn-tolak"
                    disabled={busy}
                    onClick={() => setConfirmResetOpen(true)}
                  >
                    Reset data demo
                  </button>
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
                <h2 className="ps-title">Riwayat pengadaan</h2>
                <p className="ps-subtitle">
                  Semua pesanan yang telah selesai dikirim dan diterima oleh Usaha Catering (atau dibatalkan).
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setTab("ringkasan")}>
                Kembali ke proses berjalan
              </button>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {historyOrders.length === 0 ? (
                  <EmptyState
                    title="Belum ada riwayat pengadaan selesai."
                    description="Pesanan yang sudah mencapai status Diterima Catering akan otomatis tercatat di tab Riwayat Pesanan."
                  />
                ) : (
                  <DaftarPesanan orders={historyOrders} riwayat render={(order) => renderOrderCard(order, true)} />
                )}
              </div>

              {!mobile && (
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Statistik riwayat
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Total riwayat</span>
                    <strong>{historyOrders.length}</strong>
                  </div>
                  <p className="ps-note">
                    Audit trail tetap menyimpan jejak langkah pesanan meskipun pesanan sudah selesai atau dibatalkan.
                  </p>
                </div>
              </aside>
)}
            </div>
          </div>
        )}

        {tab === "stok" && (
          <div role="tabpanel" id="panel-stok" aria-labelledby="tab-stok">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Stok petani lintas kelompok</h2>
                <p className="ps-subtitle">
                  Ketersediaan bahan makanan per kelompok tani desa dan status kesiapan panen masing-masing petani.
                </p>
              </div>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {mobile && !groupFilter && <RakBersama judul="Semua kelompok" petani={state.farmers} />}
<div className="ps-filters-2">
                  <select
                    aria-label="Filter kelompok tani"
                    value={groupFilter}
                    onChange={(e) => setGroupFilter(e.target.value)}
                  >
                    <option value="">Semua kelompok tani ({state.groups.length})</option>
                    {state.groups.map((grp) => (
                      <option key={grp.id} value={grp.id}>
                        {grp.name} ({grp.village})
                      </option>
                    ))}
                  </select>
                </div>

                {state.groups
                  .filter((grp) => !groupFilter || grp.id === groupFilter)
                  .map((grp, gIdx) => {
                    const members = state.farmers.filter((f) => f.groupId === grp.id);
                    if (mobile)
  return (
    <Kios key={grp.id} urutan={gIdx} nama={grp.name} keterangan={`Ketua ${grp.leaderName}, ${members.length} petani`}
      stok={Object.fromEntries(COMMODITY_KEYS.map((c) => [c, members.reduce((s, f) => s + (f.stock[c] ?? 0), 0)]))}>
      <StokPetani petani={members} />
    </Kios>
  );
return (
                      <section key={grp.id} className="ps-tile">
                        <FieldArt index={gIdx} />
                        <div className="ps-tile-body">
                          <div>
                            <span className="teks-meta">
                              {grp.village} · Ketua {grp.leaderName} · {members.length} petani
                            </span>
                            <h2 className="judul-seksi" style={{ margin: "0.2rem 0 0" }}>
                              {grp.name}
                            </h2>
                          </div>
                          <div className="grid grid-2">
                            {members.map((f) => (
                              <div key={f.id} className="kartu-nested">
                                <div className="baris-atas">
                                  <div>
                                    <strong>{f.name}</strong>
                                    <div className="teks-meta">
                                      {f.village} · {f.landHa.toLocaleString("id-ID")} ha
                                    </div>
                                  </div>
                                  <span
                                    className={`badge ${f.readyForHarvest !== false ? "badge-disetujui" : "badge-menunggu"}`}
                                  >
                                    {f.readyForHarvest !== false ? "Siap Panen" : "Belum Siap"}
                                  </span>
                                </div>
                                <div className="stock-mini-grid" style={{ marginTop: "0.7rem" }}>
                                  {COMMODITY_KEYS.map((c) => (
                                    <div key={c} className="stock-mini-item">
                                      <span>{COMMODITIES[c].label}</span>
                                      <strong>{(f.stock[c] ?? 0).toLocaleString("id-ID")} kg</strong>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </section>
                    );
                  })}
              </div>

              {!mobile && (
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Stok gabungan
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Total petani</span>
                    <strong>{state.farmers.length}</strong>
                  </div>
                  {COMMODITY_KEYS.map((c) => (
                    <div key={c} className="ps-kpi-row">
                      <span>{COMMODITIES[c].label}</span>
                      <strong>
                        {state.farmers.reduce((s, f) => s + (f.stock[c] ?? 0), 0).toLocaleString("id-ID")} kg
                      </strong>
                    </div>
                  ))}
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
                <h2 className="ps-title">Jadwal tanam &amp; cuaca</h2>
                <p className="ps-subtitle">
                  Audit keselarasan giliran tanam dengan prakiraan cuaca Open-Meteo dan validasi Ketua Kelompok.
                </p>
              </div>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                {state.schedules.length === 0 ? (
                  <EmptyState
                    title="Belum ada jadwal tanam yang disusun."
                    description="Jadwal tanam mingguan muncul setelah Pembeli Usaha Catering atau Ketua Kelompok menjalankan penjadwalan."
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

              {!mobile && (
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Status penjadwalan
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Total jadwal</span>
                    <strong>{state.schedules.length}</strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Sumber cuaca</span>
                    <strong>{state.weatherSource === "open-meteo" ? "Open-Meteo" : "Estimasi lokal"}</strong>
                  </div>
                  <p className="ps-note">
                    Prakiraan Open-Meteo diambil untuk 14 hari ke depan; minggu berikutnya menggunakan estimasi lokal.
                  </p>
                </div>
              </aside>
)}
            </div>
          </div>
        )}

        {tab === "log" && (
          <div role="tabpanel" id="panel-log" aria-labelledby="tab-log">
            <div className="ps-head">
              <div>
                <h2 className="ps-title">Log Agent (Audit Trail)</h2>
                <p className="ps-subtitle">
                  Periksa fungsi, masukan, hasil, dan persetujuan per transaksi pengadaan maupun penjadwalan.
                </p>
              </div>
            </div>

            <div className="ps-columns">
              <div className="ps-main-col">
                <section className="ps-tile">
                  <div className="ps-tile-body">
                    <input
                      type="search"
                      aria-label="Cari catatan audit"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Cari nomor pesanan, jadwal, atau nama fungsi"
                    />
                    {state.logs.length === 0 ? (
                      <EmptyState
                        title="Belum ada catatan pemanggilan tool AI."
                        description="Catatannya akan bertambah otomatis saat pesanan baru dibuat, kuota ditolak/dialihkan, atau jadwal tanam disusun."
                      />
                    ) : (
                      [...state.logs]
                        .reverse()
                        .map(auditDisplay)
                        .filter((log) =>
                          [log.reference, log.input, log.output, log.tool]
                            .join(" ")
                            .toLowerCase()
                            .includes(query.trim().toLowerCase()),
                        )
                        .slice(0, mobile && !query.trim() ? batasLog : undefined)
                        .map((log) => mobile ? (
  <details key={log.id} className="log-hp">
    <summary>
      <span>
        <strong>{log.tool}</strong>
        <small>
          {log.reference ? log.reference + ", " : ""}
          {new Date(log.time).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
        </small>
      </span>
    </summary>
    <p><strong>Masuk</strong> {teksBersih(log.input)}</p>
    <p><strong>Keluar</strong> {teksBersih(log.output)}</p>
  </details>
) : (
                          <div key={log.id} className="log-item">
                            <div className="baris-atas">
                              <span className="log-tool">
                                {log.reference ? log.reference + " • " : ""}
                                {log.tool}
                              </span>
                              <span className="teks-meta">
                                {new Date(log.time).toLocaleString("id-ID", {
                                  day: "numeric",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                })}
                              </span>
                            </div>
                            <div>
                              <strong>Masuk:</strong> {teksBersih(log.input)}
                            </div>
                            <div className="redup" style={{ fontWeight: 500 }}>
                              <strong>Keluar:</strong> {teksBersih(log.output)}
                            </div>
                          </div>
                        ))
                    )}
                    {mobile && state.logs.length > batasLog && !query.trim() && (
                      <button type="button" className="btn" onClick={() => setBatasLog((n) => n + 20)}>
                        Tampilkan 20 catatan lagi
                      </button>
                    )}
                  </div>
                </section>
              </div>

              {!mobile && (
<aside className="ps-tile ps-summary">
                <div className="ps-tile-body">
                  <h2 className="judul-seksi" style={{ margin: 0 }}>
                    Status mesin AI
                  </h2>
                  <div className="ps-kpi-row">
                    <span>Total catatan</span>
                    <strong>{state.logs.length}</strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Gemini API</span>
                    <strong>{state.geminiActive ? "Aktif" : "Mode deterministik"}</strong>
                  </div>
                  <div className="ps-kpi-row">
                    <span>Cuaca</span>
                    <strong>{state.weatherSource === "open-meteo" ? "Open-Meteo" : "Estimasi"}</strong>
                  </div>
                  <p className="ps-note">
                    Setiap pemanggilan tool agen tercatat secara kronologis dan tidak dapat diubah dari sisi klien.
                  </p>
                </div>
              </aside>
)}
            </div>
          </div>
        )}
      </main>

      <PortalFooter />
      <ConfirmModal
        open={confirmResetOpen}
        title="Reset Data Demo ke Kondisi Awal?"
        message="Seluruh perubahan pesanan, kontrak, stok uji coba, dan log agent akan dikembalikan ke data awal."
        confirmLabel="Ya, reset sekarang"
        busy={busy}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          void act({ type: "reset" }, "Data demo dikembalikan ke kondisi awal.");
        }}
      />
      <ToastModal toast={toast} onClose={() => setToast(null)} />
      <Confetti putaran={confetti} />
    </div>
  );
}
