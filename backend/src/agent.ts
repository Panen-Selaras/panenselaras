// Orkestrator agent PanenSelaras.
//
// Alur mengikuti rancangan:
// - Agen memilih kelompok tani desa terdekat dari lokasi pembeli (Usaha Catering) dan
//   memecah kuota per jenis bahan makanan ke petani berdasarkan stok & kesiapan panen.
// - Batas waktu respons petani (`quotaDeadlineAt`): jika petani belum menjawab sampai batas waktu,
//   kuota otomatis dilepas dan dialihkan melalui fallback 2 lapis.
// - Fallback 2 lapis saat penolakan / sanggup sebagian / batas waktu habis:
//     Lapis 1: bagi rata ke petani lain di kelompok desa yang sama.
//     Lapis 2: jika masih kurang, rekomendasikan kelompok desa terdekat lain.
// - Validasi manusia bertingkat:
//     Order masuk (persetujuan awal tiap ketua) -> Petani (Gerbang 2) ->
//     Masing-masing Ketua Kelompok ajukan harga sendiri ->
//     Pembeli setujui kontrak atau minta revisi beserta harga harapan (kembali ke petani) (Gerbang 3) ->
//     Progres penjemputan diperbarui per Ketua Kelompok masing-masing -> Diterima Pembeli.

import {
  ambilPrakiraanCuaca,
  ambilPrakiraanCuacaLive,
  availableFarmerStock,
  reservedFarmerStock,
  bacaPermintaanPembeli,
  buatKontrak,
  cariKelompokTerdekat,
  cekStokPetani,
  getPriceForCommodity,
  haversineKm,
  hitungBagiHasil,
  hitungRute,
  kirimNotifikasi,
  pecahKuota,
  susunJadwalTanam,
} from "./tools";
import {
  COMMODITIES,
  COMMODITY_KEYS,
  formatRupiah,
  getOrderItems,
  isActiveQuota,
  type AppState,
  type Commodity,
  type DeliveryStatus,
  type GroupChairmanSubmission,
  type Order,
  type OrderItem,
  type Quota,
  type Schedule,
} from "./types";

export const GEMINI_ENABLED = Boolean(process.env.GEMINI_API_KEY);
export const DEFAULT_RESPONSE_MINUTES = 120;

export function jakartaDate(offset = 0) {
  return new Date(Date.now() + 3600000 * (7 + 24 * offset)).toISOString().slice(0,10);
}

function now(): string {
  return new Date().toISOString();
}

export function normalizeWindowMinutes(minutes?: number): number {
  if (typeof minutes === "number" && Number.isFinite(minutes) && minutes >= 1) {
    return Math.min(10080, Math.round(minutes));
  }
  return DEFAULT_RESPONSE_MINUTES;
}

export function computeDeadlineIso(minutes?: number): string {
  const m = normalizeWindowMinutes(minutes);
  return new Date(Date.now() + m * 60_000).toISOString();
}

function logTool(state: AppState, tool: string, input: string, output: string) {
  state.logs.push({ id: ++state.counters.log, time: now(), tool, input, output });
}

function notify(state: AppState, pesan: { accountId: string; text: string }[]) {
  if (pesan.length === 0) return;
  const terkirim = kirimNotifikasi(pesan);
  for (const p of terkirim) {
    state.notifications.push({ id: ++state.counters.notif, time: now(), ...p });
  }
  logTool(
    state,
    "kirim_notifikasi",
    `${terkirim.length} penerima`,
    terkirim.map((p) => `${p.accountId}: "${p.text}"`).join(" | "),
  );
}

const akunPetani = (farmerId: string) => `petani-${farmerId}`;
const namaPetani = (state: AppState, farmerId: string) =>
  state.farmers.find((f) => f.id === farmerId)?.name ?? farmerId;
const namaKelompok = (state: AppState, groupId: string) =>
  state.groups.find((g) => g.id === groupId)?.name ?? groupId;
const resolveBuyer = (state: AppState, buyerId?: string) =>
  (buyerId ? state.buyers.find((b) => b.id === buyerId) : undefined) ?? state.buyers[0] ?? state.buyer;
const akunPembeli = (state: AppState, buyerId?: string) =>
  state.users.find((u) => u.role === "pembeli" && u.buyerId === buyerId)?.id ?? "pembeli";
const akunKetua = (state: AppState, groupId?: string) =>
  state.groups.find((g) => g.id === groupId)?.leaderAccountId ?? "ketua";

export function activeGroupIdsForOrder(state: AppState, order: Order): string[] {
  const groupIds = new Set<string>();
  for (const q of order.quotas) {
    if (!isActiveQuota(q)) continue;
    const f = state.farmers.find((x) => x.id === q.farmerId);
    if (f) groupIds.add(f.groupId);
  }
  return [...groupIds];
}

function involvedKetuaAccounts(state: AppState, order: Order): string[] {
  const accounts = new Set<string>();
  for (const gid of activeGroupIdsForOrder(state, order)) {
    accounts.add(akunKetua(state, gid));
  }
  if (accounts.size === 0 && order.primaryGroupId) {
    accounts.add(akunKetua(state, order.primaryGroupId));
  }
  return [...accounts];
}

function summarizeOrderItems(order: Order): string {
  const items = getOrderItems(order);
  return items
    .map((it) => `${it.totalKg.toLocaleString("id-ID")} kg ${COMMODITIES[it.commodity].label}`)
    .join(", ");
}

function summarizeGroupOrderItems(state: AppState, order: Order, groupId: string): string {
  const groupFarmerIds = new Set(state.farmers.filter((f) => f.groupId === groupId).map((f) => f.id));
  const perCom = new Map<Commodity, number>();
  for (const q of order.quotas) {
    if (q.status === "keluar" || q.kg <= 0 || !groupFarmerIds.has(q.farmerId)) continue;
    const com = q.commodity ?? order.commodity;
    perCom.set(com, (perCom.get(com) ?? 0) + q.kg);
  }
  if (perCom.size === 0) return summarizeOrderItems(order);
  return [...perCom.entries()]
    .map(([com, kg]) => `${kg.toLocaleString("id-ID")} kg ${COMMODITIES[com].label}`)
    .join(", ");
}

function syncOrderDeadline(order: Order) {
  const waitingDeadlines = order.quotas
    .filter((q) => q.status === "menunggu" && q.kg > 0)
    .map((q) => q.deadlineAt ?? order.quotaDeadlineAt)
    .filter((d): d is string => Boolean(d))
    .map((d) => ({ iso: d, ms: Date.parse(d) }))
    .filter((d) => Number.isFinite(d.ms))
    .sort((a, b) => a.ms - b.ms);
  order.quotaDeadlineAt = waitingDeadlines[0]?.iso;
}

export function ensureGroupSubmissions(
  state: AppState,
  order: Order,
  options?: { resetStatus?: boolean; resetDelivery?: boolean; resetNegotiation?: boolean },
): Record<string, GroupChairmanSubmission> {
  const activeGroups = activeGroupIdsForOrder(state, order);
  const next: Record<string, GroupChairmanSubmission> = {};
  const existing = order.groupSubmissions ?? {};
  const defaultAccepted = false;

  for (const gid of activeGroups) {
    const prev = existing[gid];
    const groupQuotas = order.quotas.filter((q) => {
      if (!isActiveQuota(q)) return false;
      const f = state.farmers.find((x) => x.id === q.farmerId);
      return f?.groupId === gid;
    });

    const itemPrices: Partial<Record<Commodity, number>> = {};
    for (const q of groupQuotas) {
      const com = q.commodity ?? order.commodity;
      if (itemPrices[com] === undefined) {
        itemPrices[com] =
          (!options?.resetStatus ? prev?.itemPrices?.[com] : undefined) ??
          getPriceForCommodity(order, com, q);
      }
    }

    next[gid] = {
      groupId: gid,
      orderAccepted: prev?.orderAccepted ?? defaultAccepted,
      orderAcceptedAt: prev?.orderAcceptedAt,
      status: options?.resetStatus ? "menunggu" : prev?.status ?? "menunggu",
      itemPrices,
      note: prev?.note,
      submittedAt: options?.resetStatus ? undefined : prev?.submittedAt,
      negotiatedAt: options?.resetStatus ? undefined : prev?.negotiatedAt,
      negotiationPendingBuyer: options?.resetNegotiation ? false : prev?.negotiationPendingBuyer,
      buyerApprovedNegotiation: options?.resetNegotiation ? false : prev?.buyerApprovedNegotiation,
      deliveryStatus: options?.resetDelivery
        ? "belum"
        : prev?.deliveryStatus ?? (order.deliveryStatus === "belum" ? "belum" : order.deliveryStatus),
      deliveryUpdatedAt: options?.resetDelivery ? undefined : prev?.deliveryUpdatedAt,
    };
  }

  order.groupSubmissions = next;
  return next;
}

function syncOrderAggregateTotals(order: Order) {
  const items = getOrderItems(order);
  const aktif = order.quotas.filter((q) => q.status !== "keluar" && q.kg > 0);

  for (const it of items) {
    const itemQuotas = aktif.filter((q) => (q.commodity ?? order.commodity) === it.commodity);
    if (itemQuotas.length > 0) {
      const kgSum = itemQuotas.reduce((s, q) => s + q.kg, 0);
      const valSum = itemQuotas.reduce(
        (s, q) => s + q.kg * getPriceForCommodity(order, it.commodity, q),
        0,
      );
      if (kgSum > 0) {
        it.proposedPricePerKg = Math.round(valSum / kgSum);
      }
    }
  }

  const totalKg = items.reduce((s, it) => s + it.totalKg, 0);
  const totalNilai = items.reduce((s, it) => s + it.totalKg * (it.proposedPricePerKg || it.pricePerKg), 0);
  const totalAwal = items.reduce((s, it) => s + it.totalKg * it.pricePerKg, 0);
  order.totalKg = totalKg;
  if (totalKg > 0) {
    order.pricePerKg = Math.round(totalAwal / totalKg);
    order.proposedPricePerKg = Math.round(totalNilai / totalKg);
  }
}

function formatWindowText(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    return `${minutes / 60} jam`;
  }
  return `${minutes} menit`;
}

function advanceIfAllFarmersApproved(state: AppState, order: Order): boolean {
  const aktif = order.quotas.filter((q) => q.status !== "keluar" && q.kg > 0);
  if (aktif.length === 0 || !aktif.every((q) => q.status === "disetujui")) {
    return false;
  }
  if (requireChairs(state, order)) return false;
  const items = getOrderItems(order);
  const buyer = resolveBuyer(state, order.buyerId);
  const buyerAcc = akunPembeli(state, order.buyerId);
  const rute = hitungRute(buyer, state.farmers, order.quotas);
  logTool(
    state,
    "hitung_rute",
    `${rute.urutan.length} titik jemput untuk ${order.id}`,
    `urutan: ${rute.urutan.map((u) => `${u.name} (${u.kg} kg)`).join(" -> ")}; total ${rute.totalJarakKm} km pulang-pergi`,
  );
  const bagiHasil = hitungBagiHasil(order.quotas, order);
  logTool(
    state,
    "hitung_bagi_hasil",
    `${bagiHasil.totalKg} kg (${summarizeOrderItems(order)})`,
    bagiHasil.perPetani
      .map((p) => `${namaPetani(state, p.farmerId)} ${formatRupiah(p.nilai)}`)
      .join(", ") + `; total ${formatRupiah(bagiHasil.totalNilai)}`,
  );

  syncOrderAggregateTotals(order);
  for (const it of items) {
    it.farmerApprovedPricePerKg = it.proposedPricePerKg || it.pricePerKg;
  }
  order.farmerApprovedPricePerKg = order.proposedPricePerKg || order.pricePerKg;
  order.quotaDeadlineAt = undefined;
  order.status = "menunggu-ketua";

  const submissions = ensureGroupSubmissions(state, order, { resetStatus: true, resetDelivery: true });
  const groupCount = Object.keys(submissions).length;

  const uniqueFarmers = new Set(aktif.map((q) => q.farmerId)).size;
  order.aiSummary =
    `Seluruh ${uniqueFarmers} petani telah menyetujui total ${bagiHasil.totalKg} kg (${summarizeOrderItems(order)}). ` +
    `Menunggu masing-masing Ketua Kelompok (${groupCount} kelompok) cek data & ajukan harga sendiri ke ${buyer.name}.`;

  notify(state, [
    ...Object.keys(submissions).map((gid) => ({
      accountId: akunKetua(state, gid),
      text: `Semua petani ${namaKelompok(state, gid)} setuju pada ${order.id} (${summarizeOrderItems(order)}). Cek data & ajukan harga kelompok Anda ke ${buyer.name}.`,
    })),
    {
      accountId: buyerAcc,
      text: `Petani telah menyetujui kuota ${order.id} (${bagiHasil.totalKg} kg). Menunggu ${groupCount} Ketua Kelompok mengirim pengajuan harga.`,
    },
  ]);
  return true;
}

// ---------------------------------------------------------------------------
// Batas waktu respons petani — pengalihan otomatis jika kedaluwarsa
// ---------------------------------------------------------------------------
export function cancelPending(state: AppState, order: Order, reason: string) {
  if (order.status !== "menunggu-persetujuan-ketua") throw new Error("Persetujuan awal sudah selesai.");
  order.status = "gagal";
  order.aiSummary = reason;
  order.chairDeadlineAt = order.quotaDeadlineAt = undefined;
  for (const q of order.quotas) q.deadlineAt = undefined;
  logTool(state, "lepas_reservasi", order.id, reason);
  notify(state, [...new Set([akunPembeli(state, order.buyerId), ...involvedKetuaAccounts(state, order),
    ...order.quotas.map(q => akunPetani(q.farmerId))])].map(accountId => ({
      accountId, text: order.id + " dibatalkan. " + reason + " Stok dilepaskan."
    })));
}

function requireChairs(state: AppState, order: Order) {
  const pending = Object.values(ensureGroupSubmissions(state, order)).filter(sub => !sub.orderAccepted);
  if (!pending.length) return false;
  order.status = "menunggu-persetujuan-ketua";
  order.chairDeadlineAt ??= computeDeadlineIso(order.responseWindowMinutes);
  order.quotaDeadlineAt = undefined;
  for (const q of order.quotas) q.deadlineAt = undefined;
  order.aiSummary = "Kuota ditahan sampai disetujui ketua " + pending.map(p => namaKelompok(state,p.groupId)).join(", ");
  notify(state, [...pending.map(p => akunKetua(state,p.groupId)), akunPembeli(state,order.buyerId)]
    .map(accountId => ({accountId, text: order.id + " • " + order.aiSummary})));
  return true;
}

export function processExpiredOrderDeadlines(state: AppState): boolean {
  let changed = false;
  const currentMs = Date.now();

  for (const order of state.orders) {
    if (order.status === "menunggu-persetujuan-ketua" && order.chairDeadlineAt &&
        currentMs >= Date.parse(order.chairDeadlineAt)) {
      cancelPending(state, order, "Batas persetujuan ketua telah lewat.");
      changed = true;
    }
    if (order.status !== "menunggu-kuota") continue;

    const expired: { farmerId: string; commodity: Commodity; kg: number }[] = [];
    for (const q of order.quotas) {
      if (q.status !== "menunggu" || q.kg <= 0) continue;
      const deadlineIso = q.deadlineAt ?? order.quotaDeadlineAt;
      if (!deadlineIso) continue;
      const deadlineMs = Date.parse(deadlineIso);
      if (Number.isFinite(deadlineMs) && currentMs >= deadlineMs) {
        expired.push({
          farmerId: q.farmerId,
          commodity: q.commodity ?? order.commodity,
          kg: q.kg,
        });
        q.kg = 0;
        q.previousKg = undefined;
        q.addedKg = undefined;
        q.reallocationSource = undefined;
        q.status = "keluar";
        q.deadlineAt = undefined;
      }
    }

    if (expired.length === 0) continue;
    changed = true;
    order.revision += 1;

    notify(
      state,
      expired.map((e) => ({
        accountId: akunPetani(e.farmerId),
        text: `Batas waktu respons ${order.id} (${COMMODITIES[e.commodity].label} ${e.kg} kg) telah habis. Kuota dialihkan otomatis ke petani lain.`,
      })),
    );

    for (const [idx,e] of expired.entries()) {
      redistributeShortfall(state, order, e.farmerId, e.commodity, e.kg, { mode: "timeout", defer: idx < expired.length - 1 });
    }

    if ((order.status as string) === "menunggu-kuota") {
      syncOrderDeadline(order);
      ensureGroupSubmissions(state, order);
      advanceIfAllFarmersApproved(state, order);
    } else {
      order.quotaDeadlineAt = undefined;
      ensureGroupSubmissions(state, order);
    }
  }

  return changed;
}

// ---------------------------------------------------------------------------
// Fase 2 — buat pesanan (1 atau banyak komoditas), cari kelompok terdekat, pecah kuota
// ---------------------------------------------------------------------------
export interface CreateOrderItemInput {
  commodity: Commodity;
  totalKg: number;
  pricePerKg?: number;
}

export function createOrder(
  state: AppState,
  input: {
    commodity?: Commodity;
    totalKg?: number;
    pricePerKg?: number;
    items?: CreateOrderItemInput[];
    deliveryDate: string;
    buyerId?: string;
    responseWindowMinutes?: number;
  },
  fixedSplit?: { farmerId: string; kg: number; commodity?: Commodity }[],
): Order {
  const buyer = resolveBuyer(state, input.buyerId);
  const windowMinutes = normalizeWindowMinutes(input.responseWindowMinutes);
  const deadlineIso = computeDeadlineIso(windowMinutes);

  const rawItems: CreateOrderItemInput[] =
    Array.isArray(input.items) && input.items.length > 0
      ? input.items
      : input.commodity && input.totalKg !== undefined
        ? [{ commodity: input.commodity, totalKg: input.totalKg, pricePerKg: input.pricePerKg }]
        : [];

  if (rawItems.length === 0) {
    throw new Error("Pilih minimal satu komoditas bahan makanan dengan jumlah kg yang valid.");
  }

  // Gabungkan baris komoditas kembar agar kuota rapi per bahan
  const mergedMap = new Map<Commodity, { commodity: Commodity; totalKg: number; pricePerKg: number }>();
  for (const raw of rawItems) {
    if (!COMMODITY_KEYS.includes(raw.commodity)) {
      throw new Error(`Komoditas tidak dikenal: ${raw.commodity}`);
    }
    const kg = raw.totalKg;
    if (!Number.isSafeInteger(kg) || kg < 1) {
      throw new Error(`Pesanan ${COMMODITIES[raw.commodity].label} minimal 1 kg. Gunakan kilogram bulat.`);
    }
    const price = Math.round(Number(raw.pricePerKg ?? COMMODITIES[raw.commodity].defaultPrice));
    if (!Number.isSafeInteger(kg * price) || !(price > 0)) {
      throw new Error(`Periksa harga dan nilai pesanan ${COMMODITIES[raw.commodity].label}.`);
    }
    const prev = mergedMap.get(raw.commodity);
    if (prev) {
      if (prev.pricePerKg !== price) throw new Error("Gunakan satu harga per komoditas.");
      prev.totalKg += kg;
      prev.pricePerKg = price;
    } else {
      mergedMap.set(raw.commodity, { commodity: raw.commodity, totalKg: kg, pricePerKg: price });
    }
  }

  const normalizedItems = [...mergedMap.values()];
  if (!Number.isSafeInteger(normalizedItems.reduce((sum,i) => sum + i.totalKg * i.pricePerKg,0)))
    throw new Error("Nilai pesanan terlalu besar.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.deliveryDate) ||
      !Number.isFinite(Date.parse(input.deliveryDate)) ||
      new Date(input.deliveryDate).toISOString().slice(0,10) !== input.deliveryDate ||
      input.deliveryDate < jakartaDate()) throw new Error("Tanggal kirim tidak valid atau sudah lewat.");
  const permintaan = bacaPermintaanPembeli({
    items: normalizedItems,
    deliveryDate: input.deliveryDate,
  });

  logTool(
    state,
    "baca_permintaan_pembeli",
    `${buyer.name} meminta ${normalizedItems.map((i) => `${i.totalKg} kg ${COMMODITIES[i.commodity].label}`).join(", ")}`,
    `total ${permintaan.totalKg} kg, estimasi nilai ${formatRupiah(permintaan.totalNilai)}, kirim ${input.deliveryDate}, batas respons petani ${formatWindowText(windowMinutes)}`,
  );

  const kelompokTerdekatUmum = cariKelompokTerdekat(
    buyer,
    state.groups,
    state.farmers,
    normalizedItems[0].commodity,
    [],
    state.orders,
  );
  const primary = kelompokTerdekatUmum[0];
  if (!primary) {
    throw new Error("Belum ada kelompok tani desa yang terdaftar.");
  }

  const quotas: Quota[] = [];
  let usedBackupGroup = false;

  for (const item of normalizedItems) {
    const label = COMMODITIES[item.commodity].label;
    const kandidatKelompok = cariKelompokTerdekat(
      buyer,
      state.groups,
      state.farmers,
      item.commodity,
      [],
      state.orders,
    );
    const totalStokSemua = kandidatKelompok.reduce((s, k) => s + k.totalStokKg, 0);

    logTool(
      state,
      "cari_kelompok_terdekat",
      `dari ${buyer.name} (${buyer.lat.toFixed(3)}, ${buyer.lng.toFixed(3)}) untuk ${item.totalKg} kg ${label}`,
      kandidatKelompok
        .map((k) => `${k.group.name} (${k.jarakKm} km, stok ${k.totalStokKg} kg)`)
        .join(" | "),
    );

    if (totalStokSemua < item.totalKg) {
      logTool(
        state,
        "cek_stok_petani",
        `komoditas ${label}`,
        `total stok siap panen seluruh kelompok hanya ${totalStokSemua} kg < ${item.totalKg} kg`,
      );
      throw new Error(
        `Total stok siap panen ${label} seluruh kelompok hanya ${totalStokSemua} kg, tidak cukup untuk pesanan ${item.totalKg} kg.`,
      );
    }

    let splitForItem: { farmerId: string; kg: number }[] = [];
    if (fixedSplit && normalizedItems.length === 1) {
      splitForItem = fixedSplit.map((s) => ({ farmerId: s.farmerId, kg: s.kg }));
    } else if (fixedSplit && fixedSplit.some((s) => s.commodity === item.commodity)) {
      splitForItem = fixedSplit
        .filter((s) => s.commodity === item.commodity)
        .map((s) => ({ farmerId: s.farmerId, kg: s.kg }));
    } else {
      let sisaKg = item.totalKg;
      for (let idx = 0; idx < kandidatKelompok.length && sisaKg > 0; idx++) {
        const k = kandidatKelompok[idx];
        const ambil = Math.min(sisaKg, k.totalStokKg);
        if (ambil <= 0) continue;
        if (k.group.id !== primary.group.id) usedBackupGroup = true;
        const bagian = pecahKuota(
          ambil,
          k.farmers.map((f) => ({
            farmerId: f.id,
            cap: availableFarmerStock(f, item.commodity, state.orders),
          })),
          "proporsional",
        ).filter((s) => s.kg > 0);
        splitForItem.push(...bagian);
        sisaKg -= ambil;
      }
    }

    const stokUtama = cekStokPetani(primary.farmers, item.commodity, state.orders);
    logTool(
      state,
      "cek_stok_petani",
      `prioritas stok ${label} (${primary.group.name}${usedBackupGroup ? " + cadangan terdekat" : ""})`,
      `stok utama: ${stokUtama.perPetani.map((p) => `${p.name} ${p.stokKg} kg`).join(", ")} -> kuota: ${splitForItem
        .map((s) => `${namaPetani(state, s.farmerId)} ${s.kg} kg`)
        .join(", ")}`,
    );

    for (const s of splitForItem) {
      if (s.kg > 0) {
        quotas.push({
          farmerId: s.farmerId,
          commodity: item.commodity,
          kg: s.kg,
          status: "menunggu",
          pricePerKg: item.pricePerKg,
        });
      }
    }
  }

  const orderItems: OrderItem[] = normalizedItems.map((it) => ({
    commodity: it.commodity,
    totalKg: it.totalKg,
    pricePerKg: it.pricePerKg,
    proposedPricePerKg: it.pricePerKg,
  }));

  const primaryItem = orderItems[0];
  const totalKgAll = permintaan.totalKg;
  const avgPrice = totalKgAll > 0 ? Math.round(permintaan.totalNilai / totalKgAll) : primaryItem.pricePerKg;

  const order: Order = {
    id: `PS-ORD-${String(++state.counters.order).padStart(3, "0")}`,
    buyerId: buyer.id,
    commodity: primaryItem.commodity,
    items: orderItems,
    totalKg: totalKgAll,
    pricePerKg: orderItems.length === 1 ? primaryItem.pricePerKg : avgPrice,
    proposedPricePerKg: orderItems.length === 1 ? primaryItem.pricePerKg : avgPrice,
    deliveryDate: input.deliveryDate,
    quotas,
    primaryGroupId: primary.group.id,
    usedBackupGroup,
    status: "menunggu-persetujuan-ketua",
    deliveryStatus: "belum",
    responseWindowMinutes: windowMinutes,
    quotaDeadlineAt: undefined,
    chairDeadlineAt: deadlineIso,
    aiSummary: usedBackupGroup
      ? `Rencana pasokan: gabungkan ${primary.group.name} (${primary.jarakKm} km) dengan kelompok desa cadangan terdekat untuk ${orderItems.length} jenis bahan. Menunggu Ketua Kelompok menyetujui pesanan masuk sebelum diteruskan ke anggota petani.`
      : `Rencana pasokan: pilih ${primary.group.name} (${primary.jarakKm} km dari ${buyer.name}) untuk ${orderItems.length} jenis bahan. Menunggu Ketua Kelompok menyetujui pesanan masuk sebelum diteruskan ke anggota petani.`,
    revision: 1,
    createdAt: now(),
  };
  ensureGroupSubmissions(state, order, { resetStatus: true, resetDelivery: true, resetNegotiation: true });
  state.orders.unshift(order);

  // Tahap awal: kirim notifikasi ke masing-masing Ketua Kelompok untuk menyetujui pesanan masuk terlebih dahulu
  const ketuaNotifs = activeGroupIdsForOrder(state, order).map((gid) => ({
    accountId: akunKetua(state, gid),
    text: `Orderan baru masuk (${order.id}) dari ${buyer.name} untuk ${namaKelompok(state, gid)}: ${summarizeGroupOrderItems(state, order, gid)}. Setujui pesanan di Portal Ketua agar diteruskan ke anggota petani.`,
  }));

  notify(state, ketuaNotifs);

  return order;
}

// ---------------------------------------------------------------------------
// Persetujuan awal pesanan masuk oleh Ketua Kelompok sebelum ke petani & banding harga
// ---------------------------------------------------------------------------
export function chairmanAcceptOrder(
  state: AppState,
  orderId: string,
  groupId: string,
): Order {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Pesanan tidak ditemukan.");
  if (order.status !== "menunggu-persetujuan-ketua") {
    throw new Error("Pesanan ini sudah melewati tahap persetujuan awal Ketua Kelompok.");
  }

  const submissions = ensureGroupSubmissions(state, order);
  const sub = submissions[groupId];
  if (!sub) {
    throw new Error("Kelompok tani Anda tidak terlibat pada pesanan ini.");
  }
  if (sub.orderAccepted) {
    throw new Error("Kelompok Anda sudah menyetujui pesanan masuk ini. Menunggu Ketua kelompok lain.");
  }

  const buyer = resolveBuyer(state, order.buyerId);
  const buyerAcc = akunPembeli(state, order.buyerId);
  const groupName = namaKelompok(state, groupId);
  sub.orderAccepted = true;
  sub.orderAcceptedAt = now();

  logTool(
    state,
    "baca_permintaan_pembeli",
    `Ketua ${groupName} menyetujui pesanan masuk ${order.id}`,
    `porsi kelompok: ${summarizeGroupOrderItems(state, order, groupId)}`,
  );

  const pendingGroups = Object.values(submissions).filter((s) => !s.orderAccepted);
  if (pendingGroups.length > 0) {
    const pendingNames = pendingGroups.map((s) => namaKelompok(state, s.groupId));
    order.aiSummary =
      `${groupName} telah menyetujui pesanan masuk ${order.id}. ` +
      `Menunggu persetujuan awal dari ${pendingNames.join(", ")} sebelum diteruskan ke anggota petani.`;
    notify(state, [
      {
        accountId: buyerAcc,
        text: `Ketua ${groupName} menyetujui pesanan ${order.id}. Menunggu persetujuan Ketua kelompok desa lain.`,
      },
    ]);
    return order;
  }

  order.chairDeadlineAt = undefined;
  // Seluruh Ketua Kelompok terlibat telah menyetujui pesanan -> lanjut ke Gerbang 2 (menunggu petani + banding harga)
  const windowMinutes = normalizeWindowMinutes(order.responseWindowMinutes);
  const deadlineIso = computeDeadlineIso(windowMinutes);
  for (const q of order.quotas) {
    if (q.status === "menunggu" && q.kg > 0) {
      q.deadlineAt = deadlineIso;
    }
  }
  order.status = "menunggu-kuota";
  syncOrderDeadline(order);
  order.aiSummary =
    `Ketua Kelompok telah menyetujui pesanan ${order.id}. Kini menunggu jawaban anggota petani (batas waktu ${formatWindowText(windowMinutes)}) dan Ketua dapat mengajukan banding harga.`;

  const notifPerFarmer = new Map<string, string[]>();
  for (const q of order.quotas) {
    if (q.status !== "menunggu" || q.kg <= 0) continue;
    const itemPrice = getPriceForCommodity(order, q.commodity ?? order.commodity, q);
    const list = notifPerFarmer.get(q.farmerId) ?? [];
    list.push(`${q.kg} kg ${COMMODITIES[q.commodity ?? order.commodity].label} (${formatRupiah(q.kg * itemPrice)})`);
    notifPerFarmer.set(q.farmerId, list);
  }

  notify(state, [
    {
      accountId: buyerAcc,
      text: `Ketua Kelompok menyetujui pesanan ${order.id}. Kuota diteruskan ke anggota petani (batas waktu ${formatWindowText(windowMinutes)}).`,
    },
    ...[...notifPerFarmer.entries()].map(([farmerId, parts]) => ({
      accountId: akunPetani(farmerId),
      text: `Ketua Kelompok menyetujui pesanan ${order.id}: kuota Anda ${parts.join(", ")}. Jawab sebelum batas waktu ${formatWindowText(windowMinutes)} di Portal Petani (Gerbang 2).`,
    })),
  ]);
  return order;
}

// ---------------------------------------------------------------------------
// Gerbang 2 — keputusan petani (penuh / sebagian / tolak / negosiasi harga) + Fallback 2 Lapis
// ---------------------------------------------------------------------------
function remainingFarmerRoom(
  state: AppState,
  farmer: AppState["farmers"][number],
  order: Order,
  commodity: Commodity,
): number {
  const existing = order.quotas.find((q) => q.farmerId === farmer.id && (q.commodity ?? order.commodity) === commodity);
  if (existing?.status === "keluar") return 0;
  const stockCap = availableFarmerStock(farmer, commodity, state.orders, order.id);
  const maxAllowed =
    existing?.maxKg !== undefined ? Math.min(stockCap, existing.maxKg) : stockCap;
  return Math.max(0, maxAllowed - (existing?.kg ?? 0));
}

function applyQuotaAddition(
  order: Order,
  farmerId: string,
  commodity: Commodity,
  addKg: number,
  deadlineIso: string,
  unitPrice: number,
  reallocationSource?: "tolak" | "sebagian" | "timeout",
) {
  const existing = order.quotas.find((x) => x.farmerId === farmerId && (x.commodity ?? order.commodity) === commodity);
  if (existing) {
    if (existing.status === "disetujui" || !existing.addedKg) {
      existing.previousKg = existing.kg;
      existing.addedKg = addKg;
    } else {
      existing.addedKg += addKg;
    }
    existing.kg += addKg;
    existing.status = "menunggu";
    existing.deadlineAt = deadlineIso;
    if (reallocationSource) existing.reallocationSource = reallocationSource;
    if (!existing.pricePerKg) existing.pricePerKg = unitPrice;
  } else {
    order.quotas.push({
      farmerId,
      commodity,
      kg: addKg,
      previousKg: 0,
      addedKg: addKg,
      reallocationSource,
      status: "menunggu",
      deadlineAt: deadlineIso,
      pricePerKg: unitPrice,
    });
  }
}

function redistributeShortfall(
  state: AppState,
  order: Order,
  sourceFarmerId: string,
  commodity: Commodity,
  kgKurang: number,
  meta: { defer?: boolean; mode: "tolak" | "sebagian" | "timeout"; awalKg?: number; acceptedKg?: number },
): Order {
  const label = COMMODITIES[commodity].label;
  const buyer = resolveBuyer(state, order.buyerId);
  const buyerAcc = akunPembeli(state, order.buyerId);
  const farmerSumber = state.farmers.find((f) => f.id === sourceFarmerId);
  const groupSumberId = farmerSumber?.groupId ?? order.primaryGroupId;
  const namaSumber = namaPetani(state, sourceFarmerId);
  const windowMinutes = normalizeWindowMinutes(order.responseWindowMinutes);
  const deadlineIso = computeDeadlineIso(windowMinutes);
  const fallbackUnitPrice =
    order.buyerExpectedPrices?.[commodity] ?? getPriceForCommodity(order, commodity);

  const alasanSingkat =
    meta.mode === "sebagian"
      ? `${namaSumber} hanya sanggup ${meta.acceptedKg} dari ${meta.awalKg} kg ${label} (kurang ${kgKurang} kg)`
      : meta.mode === "timeout"
        ? `${namaSumber} melewati batas waktu respons untuk ${kgKurang} kg ${label}`
        : `${namaSumber} menolak ${kgKurang} kg ${label}`;

  // Lapis 1: seluruh petani aktif lain di kelompok desa yang sama
  const penerimaLapis1 = state.farmers
    .filter((f) => f.groupId === groupSumberId && f.id !== sourceFarmerId)
    .map((f) => ({ farmerId: f.id, cap: remainingFarmerRoom(state, f, order, commodity) }))
    .filter((c) => c.cap > 0);

  const alihanLapis1 = pecahKuota(kgKurang, penerimaLapis1, "rata").filter((a) => a.kg > 0);
  const terisiLapis1 = alihanLapis1.reduce((s, a) => s + a.kg, 0);
  let sisaKurang = kgKurang - terisiLapis1;

  for (const a of alihanLapis1) {
    applyQuotaAddition(order, a.farmerId, commodity, a.kg, deadlineIso, fallbackUnitPrice, meta.mode);
  }

  logTool(
    state,
    "cek_stok_petani",
    `Lapis 1 (${label}): ${alasanSingkat} (${order.id})`,
    alihanLapis1.length > 0
      ? `bagi rata di ${namaKelompok(state, groupSumberId)}: ${alihanLapis1
          .map((a) => `${namaPetani(state, a.farmerId)} +${a.kg} kg`)
          .join(", ")}${sisaKurang > 0 ? ` (masih kurang ${sisaKurang} kg)` : ""}`
      : `tidak ada ruang tersisa di ${namaKelompok(state, groupSumberId)}, kurang ${sisaKurang} kg`,
  );

  // Lapis 2: jika masih ada kekurangan, AI cari kelompok desa lain terdekat via Maps
  const alihanLapis2: { farmerId: string; kg: number; groupName: string }[] = [];
  if (sisaKurang > 0) {
    const kelompokSudahTerlibat = new Set(
      order.quotas.map((q) => state.farmers.find((f) => f.id === q.farmerId)?.groupId).filter(Boolean) as string[],
    );
    const kandidatLain = cariKelompokTerdekat(
      buyer,
      state.groups,
      state.farmers,
      commodity,
      [groupSumberId],
      state.orders,
    );

    logTool(
      state,
      "cari_kelompok_terdekat",
      `Lapis 2: cari kelompok desa lain untuk menutup kekurangan ${sisaKurang} kg ${label}`,
      kandidatLain.length > 0
        ? kandidatLain.map((k) => `${k.group.name} (${k.jarakKm} km, stok ${k.totalStokKg} kg)`).join(" | ")
        : "tidak ada kelompok desa lain yang tersedia",
    );

    for (const k of kandidatLain) {
      if (sisaKurang <= 0) break;
      const capK = k.farmers.map((f) => ({
        farmerId: f.id,
        cap: remainingFarmerRoom(state, f, order, commodity),
      }));
      const pembagian = pecahKuota(sisaKurang, capK, "rata").filter((a) => a.kg > 0);
      for (const a of pembagian) {
        applyQuotaAddition(order, a.farmerId, commodity, a.kg, deadlineIso, fallbackUnitPrice, meta.mode);
        alihanLapis2.push({ farmerId: a.farmerId, kg: a.kg, groupName: k.group.name });
        sisaKurang -= a.kg;
      }
      if (pembagian.length > 0 && !kelompokSudahTerlibat.has(k.group.id)) {
        order.usedBackupGroup = true;
      }
    }
  }

  // Tunggu semua pengalihan dalam satu batch sebelum menentukan hasil akhir.
  const items = getOrderItems(order);
  const item = items.find(i=>i.commodity===commodity);
  if (item && sisaKurang > 0) item.shortfallKg = (item.shortfallKg ?? 0) + sisaKurang;
  if (meta.defer) return order;
  ensureGroupSubmissions(state, order);
  const affected = items.filter(i => (i.shortfallKg ?? 0) > 0);
  if (affected.length) {
    const missing = affected.map(i => COMMODITIES[i.commodity].label + " " + i.shortfallKg + " kg").join(", ");
    order.chairDeadlineAt = undefined;

    const terkumpulKg = order.quotas
      .filter((q) => q.status !== "keluar" && q.kg > 0)
      .reduce((s, q) => s + q.kg, 0);
    order.shortfallKg = Math.max(0, order.totalKg - terkumpulKg);

    if (terkumpulKg <= 0) {
      order.status = "gagal";
      order.quotaDeadlineAt = undefined;
      order.aiSummary = `Stok seluruh kelompok desa habis (0 kg tersedia dari permintaan ${order.totalKg} kg).`;
      logTool(
        state,
        "cek_stok_petani",
        `pesanan ${order.id} gagal`,
        `0 kg stok tersedia dari permintaan ${order.totalKg} kg; pesanan masuk riwayat`,
      );
      notify(state, [
        {
          accountId: buyerAcc,
          text: `Pesanan ${order.id} gagal dan dibatalkan: seluruh petani tidak menyanggupi atau melewati batas waktu dan tidak ada stok cadangan tersisa.`,
        },
        ...involvedKetuaAccounts(state, order).map((accountId) => ({
          accountId,
          text: `Pesanan ${order.id} gagal dan dibatalkan: stok anggota tidak mencukupi untuk melanjutkan pesanan.`,
        })),
      ]);
      return order;
    }

    order.status = "menunggu-konfirmasi-pembeli";
    order.quotaDeadlineAt = undefined;
    order.aiSummary =
      `Stok gabungan hanya mencukupi ${terkumpulKg} kg dari ${order.totalKg} kg (kekurangan ${missing}). ` +
      `Menunggu konfirmasi ${buyer.name} untuk tetap menerima ${terkumpulKg} kg atau menolak pesanan.`;
    notify(state, [
      {
        accountId: buyerAcc,
        text: `Pasokan ${order.id} hanya tersedia ${terkumpulKg} dari ${order.totalKg} kg (kekurangan ${missing}). Konfirmasi di Portal Pembeli untuk tetap menerima atau menolak.`,
      },
      ...involvedKetuaAccounts(state, order).map((accountId) => ({
        accountId,
        text: `Pesanan ${order.id} kekurangan ${missing} setelah cadangan 2 lapis. Menunggu konfirmasi ${buyer.name}.`,
      })),
    ]);
    return order;
  }

  order.status = "menunggu-kuota";
  syncOrderDeadline(order);

  if (requireChairs(state, order)) return order;
  const ringkasanAlihan = [
    ...alihanLapis1.map((a) => `${namaPetani(state, a.farmerId)} +${a.kg} kg`),
    ...alihanLapis2.map((a) => `${namaPetani(state, a.farmerId)} (${a.groupName}) +${a.kg} kg`),
  ];
  order.aiSummary =
    meta.mode === "sebagian"
      ? `Sanggup sebagian ${label} (revisi ${order.revision}): ${namaSumber} sanggup ${meta.acceptedKg} kg, sisa ${kgKurang} kg dialihkan ke ${ringkasanAlihan.join(", ")}.`
      : meta.mode === "timeout"
        ? `Pengalihan otomatis batas waktu ${label} (revisi ${order.revision}): ${ringkasanAlihan.join(", ")} menggantikan ${namaSumber}.`
        : alihanLapis2.length > 0
          ? `Fallback Lapis 2 aktif untuk ${label} (revisi ${order.revision}): ${ringkasanAlihan.join(", ")} untuk menutup penolakan ${namaSumber}.`
          : `Fallback Lapis 1 untuk ${label} (revisi ${order.revision}): kekurangan ${kgKurang} kg dibagi rata ke ${ringkasanAlihan.join(", ")}.`;

  const penerimaNotif = [...alihanLapis1, ...alihanLapis2].map((a) => {
    const q = order.quotas.find((x) => x.farmerId === a.farmerId && (x.commodity ?? order.commodity) === commodity)!;
    return {
      accountId: akunPetani(a.farmerId),
      text: `Kuota pengalihan ${label}: Anda mendapat +${a.kg} kg sehingga total ${q.kg} kg (${order.id} revisi ${order.revision}). Jawab dalam ${formatWindowText(windowMinutes)} di Gerbang 2.`,
    };
  });

  const ketuaShortfallNotifs = activeGroupIdsForOrder(state, order).map((gid) => {
    const sameGroup = groupSumberId === gid;
    const text = sameGroup
      ? meta.mode === "sebagian"
        ? `${namaSumber} hanya sanggup ${meta.acceptedKg} kg ${label} pada ${order.id}; kekurangan ${kgKurang} kg dialihkan.`
        : meta.mode === "timeout"
          ? `${namaSumber} melewati batas waktu pada ${order.id}; ${kgKurang} kg dialihkan otomatis.`
          : `${namaSumber} menolak ${label} pada ${order.id}; kekurangan ${kgKurang} kg dialihkan.`
      : `Ada penyesuaian kuota baru ${label} untuk anggota ${namaKelompok(state, gid)} pada ${order.id}.`;
    return { accountId: akunKetua(state, gid), text };
  });
  const infoPembeli =
    meta.mode === "sebagian"
      ? `${namaSumber} menyanggupi ${meta.acceptedKg} dari ${meta.awalKg} kg ${label} (${order.id}); sisa ${kgKurang} kg dialihkan (revisi ${order.revision}).`
      : meta.mode === "timeout"
        ? `${namaSumber} melewati batas waktu respons ${label} (${order.id}); ${kgKurang} kg dialihkan otomatis (revisi ${order.revision}).`
        : `${namaSumber} menolak kuota ${label} ${order.id}; ${kgKurang} kg dialihkan (revisi ${order.revision}). Menunggu persetujuan petani.`;

  notify(state, [
    ...ketuaShortfallNotifs,
    { accountId: buyerAcc, text: infoPembeli },
    ...penerimaNotif,
  ]);

  return order;
}

export function buyerShortfallDecision(
  state: AppState,
  orderId: string,
  acceptPartial: boolean,
): Order {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Pesanan tidak ditemukan.");
  if (order.status !== "menunggu-konfirmasi-pembeli") {
    throw new Error("Pesanan ini tidak sedang menunggu konfirmasi kekurangan stok.");
  }

  const buyer = resolveBuyer(state, order.buyerId);
  const aktif = order.quotas.filter((q) => q.status !== "keluar" && q.kg > 0);
  const terkumpulKg = aktif.reduce((s, q) => s + q.kg, 0);
  const ketuaList = involvedKetuaAccounts(state, order);

  if (!acceptPartial) {
    order.status = "gagal";
    order.quotaDeadlineAt = undefined;
    order.aiSummary = `${buyer.name} menolak pesanan ${order.id} karena pasokan hanya tersedia ${terkumpulKg} kg dari ${order.totalKg} kg.`;
    logTool(
      state,
      "baca_permintaan_pembeli",
      `${buyer.name} menolak pengiriman parsial ${order.id}`,
      `tersedia ${terkumpulKg} kg dari ${order.totalKg} kg, pesanan dibatalkan dan masuk riwayat`,
    );
    notify(state, [
      ...ketuaList.map((accountId) => ({
        accountId,
        text: `${buyer.name} menolak pengiriman parsial ${order.id} (${terkumpulKg}/${order.totalKg} kg); pesanan dibatalkan.`,
      })),
      ...[...new Set(aktif.map((q) => q.farmerId))].map((fid) => ({
        accountId: akunPetani(fid),
        text: `Pesanan ${order.id} dibatalkan oleh ${buyer.name} karena total pasokan (${terkumpulKg} kg) belum memenuhi kebutuhan.`,
      })),
    ]);
    return order;
  }

  if (terkumpulKg <= 0) {
    throw new Error("Tidak ada pasokan tersisa yang dapat diterima.");
  }

  const awalTotal = order.originalTotalKg ?? order.totalKg;
  order.originalTotalKg = awalTotal;
  for (const item of getOrderItems(order)) {
    const itemKg = aktif
      .filter((q) => (q.commodity ?? order.commodity) === item.commodity)
      .reduce((s, q) => s + q.kg, 0);
    item.originalTotalKg = item.originalTotalKg ?? item.totalKg;
    item.totalKg = itemKg;
    item.shortfallKg = 0;
  }
  order.items = getOrderItems(order).filter((it) => it.totalKg > 0);
  syncOrderAggregateTotals(order);
  order.shortfallKg = 0;
  order.revision += 1;
  ensureGroupSubmissions(state, order);

  logTool(
    state,
    "baca_permintaan_pembeli",
    `${buyer.name} menyetujui pengiriman parsial ${order.id}`,
    `target disesuaikan dari ${awalTotal} kg menjadi ${terkumpulKg} kg (revisi ${order.revision})`,
  );

  if (requireChairs(state, order)) return order;
  if (!advanceIfAllFarmersApproved(state, order)) {
    order.status = "menunggu-kuota";
    const freshDeadline = computeDeadlineIso(order.responseWindowMinutes);
    for (const q of aktif) {
      if (q.status === "menunggu") q.deadlineAt = freshDeadline;
    }
    syncOrderDeadline(order);
    order.aiSummary =
      `${buyer.name} tetap menerima pengiriman parsial ${terkumpulKg} kg (dari permintaan awal ${awalTotal} kg). ` +
      `Menunggu persetujuan petani yang masih berstatus menunggu.`;
    const menungguPetani = [...new Set(aktif.filter((q) => q.status === "menunggu").map((q) => q.farmerId))];
    notify(state, [
      ...ketuaList.map((accountId) => ({
        accountId,
        text: `${buyer.name} tetap menerima ${terkumpulKg} kg untuk ${order.id} (revisi ${order.revision}). Menunggu persetujuan ${menungguPetani.length} petani.`,
      })),
      ...menungguPetani.map((fid) => ({
        accountId: akunPetani(fid),
        text: `${buyer.name} menyetujui pengiriman parsial ${order.id} (${terkumpulKg} kg). Mohon konfirmasi kuota Anda di Gerbang 2.`,
      })),
    ]);
  }

  return order;
}

export function quotaDecision(
  state: AppState,
  orderId: string,
  farmerId: string,
  approve: boolean,
  acceptedKg?: number,
  commodity?: Commodity,
  counterPricePerKg?: number,
): Order {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Pesanan tidak ditemukan.");
  if (order.status === "menunggu-persetujuan-ketua") {
    throw new Error("Pesanan ini masih menunggu persetujuan awal dari Ketua Kelompok.");
  }
  if (order.status === "menunggu-konfirmasi-pembeli") {
    throw new Error("Pesanan sedang menunggu konfirmasi Pembeli Usaha Catering atas kekurangan stok.");
  }
  if (order.status !== "menunggu-kuota") {
    throw new Error("Pesanan sudah tidak berada di tahap persetujuan kuota.");
  }

  const quota = commodity
    ? order.quotas.find((q) => q.farmerId === farmerId && (q.commodity ?? order.commodity) === commodity)
    : order.quotas.find((q) => q.farmerId === farmerId && q.status === "menunggu") ??
      order.quotas.find((q) => q.farmerId === farmerId);

  if (!quota || quota.status === "keluar") throw new Error("Kuota tidak ditemukan.");
  if (quota.status === "disetujui") throw new Error("Kuota Anda untuk bahan ini sudah disetujui sebelumnya.");

  const targetCommodity = quota.commodity ?? order.commodity;
  const label = COMMODITIES[targetCommodity].label;

  let targetKg: number | undefined;
  if (acceptedKg !== undefined) {
    if (!Number.isSafeInteger(acceptedKg)) {
      throw new Error("Jumlah kg kesanggupan harus berupa angka yang valid.");
    }
    targetKg = Math.round(acceptedKg);
    if (targetKg < 0 || targetKg > quota.kg) {
      throw new Error(`Jumlah kesanggupan harus antara 0 dan ${quota.kg} kg.`);
    }
  }

  // Penolakan penuh
  if (!approve || targetKg === 0) {
    const kgDitolak = quota.kg;
    quota.kg = 0;
    quota.previousKg = undefined;
    quota.addedKg = undefined;
    quota.reallocationSource = undefined;
    quota.status = "keluar";
    quota.deadlineAt = undefined;
    order.revision += 1;
    return redistributeShortfall(state, order, farmerId, targetCommodity, kgDitolak, { mode: "tolak" });
  }

  if (typeof counterPricePerKg === "number" && Number.isFinite(counterPricePerKg) && counterPricePerKg > 0) {
    quota.pricePerKg = Math.round(counterPricePerKg);
  } else if (!quota.pricePerKg) {
    quota.pricePerKg = getPriceForCommodity(order, targetCommodity);
  }

  // Sanggup sebagian
  if (targetKg !== undefined && targetKg < quota.kg) {
    const awalKg = quota.kg;
    const kgKurang = awalKg - targetKg;
    quota.kg = targetKg;
    quota.previousKg = undefined;
    quota.addedKg = undefined;
    quota.reallocationSource = undefined;
    quota.maxKg = targetKg;
    quota.status = "disetujui";
    quota.deadlineAt = undefined;
    order.revision += 1;
    return redistributeShortfall(state, order, farmerId, targetCommodity, kgKurang, {
      mode: "sebagian",
      awalKg,
      acceptedKg: targetKg,
    });
  }

  // Setuju penuh
  quota.status = "disetujui";
  quota.deadlineAt = undefined;
  syncOrderDeadline(order);

  const farmer = state.farmers.find((f) => f.id === farmerId);
  const groupKetua = farmer ? [akunKetua(state, farmer.groupId)] : involvedKetuaAccounts(state, order);
  const priceText = quota.pricePerKg ? ` @ ${formatRupiah(quota.pricePerKg)}/kg` : "";
  notify(
    state,
    groupKetua.map((accountId) => ({
      accountId,
      text: `${namaPetani(state, farmerId)} menyetujui kuota ${quota.kg} kg ${label}${priceText} (${order.id}).`,
    })),
  );

  advanceIfAllFarmersApproved(state, order);
  return order;
}

// ---------------------------------------------------------------------------
// Validasi Ketua Kelompok — masing-masing kelompok cek data & ajukan harga sendiri
// ---------------------------------------------------------------------------
export function chairmanSubmit(
  state: AppState,
  orderId: string,
  groupId: string,
  proposedPricePerKg: number,
  note?: string,
  itemPrices?: Partial<Record<Commodity, number>>,
): Order {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Pesanan tidak ditemukan.");
  if (order.status !== "menunggu-ketua") {
    throw new Error("Pesanan belum berada di tahap konfirmasi Ketua Kelompok.");
  }

  const submissions = ensureGroupSubmissions(state, order);
  const sub = submissions[groupId];
  if (!sub) {
    throw new Error("Kelompok tani Anda tidak memiliki kuota aktif pada pesanan ini.");
  }
  if (sub.status === "diajukan") {
    throw new Error(
      "Kelompok Anda sudah mengajukan harga untuk pesanan ini. Menunggu Ketua kelompok desa lain atau keputusan pembeli.",
    );
  }

  const buyer = resolveBuyer(state, order.buyerId);
  const buyerAcc = akunPembeli(state, order.buyerId);
  if (sub.negotiationPendingBuyer) {
    throw new Error(`Pengajuan banding harga sedang menunggu approval dari ${buyer.name}.`);
  }
  const groupQuotas = order.quotas.filter((q) => {
    if (q.status === "keluar" || q.kg <= 0) return false;
    const f = state.farmers.find((x) => x.id === q.farmerId);
    return f?.groupId === groupId;
  });
  const groupCommodities = [...new Set(groupQuotas.map((q) => q.commodity ?? order.commodity))];

  const changedCommodities = new Set<Commodity>();
  for (const com of groupCommodities) {
    const fallbackPrice = sub.itemPrices[com] ?? getPriceForCommodity(order, com);
    const rawNew = itemPrices?.[com] ?? (groupCommodities.length === 1 ? proposedPricePerKg : fallbackPrice);
    const hargaBaru = Math.round(Number(rawNew));
    if (!(hargaBaru > 0)) {
      throw new Error(`Harga pengajuan ${COMMODITIES[com].label} harus lebih dari 0.`);
    }

    const approvedByGroupFarmers = groupQuotas
      .filter((q) => (q.commodity ?? order.commodity) === com)
      .map((q) => q.pricePerKg ?? getPriceForCommodity(order, com));
    const hasPriceChange = approvedByGroupFarmers.some((p) => p !== hargaBaru);
    if (hasPriceChange) {
      changedCommodities.add(com);
    }

    sub.itemPrices[com] = hargaBaru;
    for (const q of groupQuotas) {
      if ((q.commodity ?? order.commodity) === com) {
        q.pricePerKg = hargaBaru;
      }
    }
  }

  syncOrderAggregateTotals(order);

  // Jika harga kelompok ini berbeda dari kesepakatan petaninya, hanya petani kelompok ini yang diminta setuju ulang
  if (changedCommodities.size > 0) {
    const freshDeadline = computeDeadlineIso(order.responseWindowMinutes);
    sub.note = note?.trim() || sub.note;
    sub.status = "menunggu";
    sub.negotiatedAt = now();
    sub.negotiationPendingBuyer = true;
    sub.buyerApprovedNegotiation = false;
    order.revision += 1;

    const petaniMenunggu = new Set<string>();
    for (const q of groupQuotas) {
      const com = q.commodity ?? order.commodity;
      if (q.status === "disetujui" && q.kg > 0 && changedCommodities.has(com)) {
        q.status = "menunggu";
        q.deadlineAt = freshDeadline;
        petaniMenunggu.add(q.farmerId);
      }
    }
    syncOrderDeadline(order);
    order.status = "menunggu-kuota";

    const bagiHasilKelompok = hitungBagiHasil(groupQuotas, order);
    const changedLabels = [...changedCommodities].map((c) => COMMODITIES[c].label).join(", ");
    logTool(
      state,
      "hitung_bagi_hasil",
      `Ketua ${namaKelompok(state, groupId)} mengubah harga ${changedLabels} pada ${order.id}`,
      `persetujuan ulang ${petaniMenunggu.size} petani ${namaKelompok(state, groupId)} diperlukan; nilai kelompok ${formatRupiah(bagiHasilKelompok.totalNilai)}`,
    );
    order.aiSummary =
      `Harga ${changedLabels} untuk ${namaKelompok(state, groupId)} diubah oleh Ketua Kelompok (revisi ${order.revision}). ` +
      `Menunggu persetujuan ulang petani kelompok tersebut sebelum diajukan ke ${buyer.name}.`;

    notify(state, [
      ...[...petaniMenunggu].map((fid) => ({
        accountId: akunPetani(fid),
        text: `Harga ${changedLabels} pada ${order.id} (revisi ${order.revision}) diperbarui Ketua ${namaKelompok(state, groupId)}. Mohon setujui ulang di Gerbang 2.`,
      })),
      {
        accountId: akunKetua(state, groupId),
        text: `Perubahan harga ${order.id} menunggu persetujuan ulang ${petaniMenunggu.size} petani kelompok Anda (revisi ${order.revision}).`,
      },
      {
        accountId: buyerAcc,
        text: `Ketua ${namaKelompok(state, groupId)} memperbarui penawaran harga ${order.id}. Menunggu persetujuan ulang petani sebelum ditinjau di Gerbang 3.`,
      },
    ]);
    return order;
  }

  sub.status = "diajukan";
  sub.note = note?.trim() || "Stok & kesiapan panen kelompok sudah diverifikasi Ketua.";
  sub.submittedAt = now();

  const groupName = namaKelompok(state, groupId);
  const allSubmittedNotes = Object.values(submissions)
    .filter((s) => s.status === "diajukan" && s.note)
    .map((s) => `${namaKelompok(state, s.groupId)}: ${s.note}`);
  order.chairmanNote = allSubmittedNotes.join(" | ") || sub.note;
  order.chairmanConfirmedAt = sub.submittedAt;

  const bagiHasilKelompok = hitungBagiHasil(groupQuotas, order);
  logTool(
    state,
    "hitung_bagi_hasil",
    `Ketua ${groupName} mengajukan harga untuk ${order.id}`,
    `nilai kelompok ${formatRupiah(bagiHasilKelompok.totalNilai)} untuk ${bagiHasilKelompok.perPetani.length} petani`,
  );

  const pendingGroups = Object.values(submissions).filter((s) => s.status !== "diajukan");
  if (pendingGroups.length > 0) {
    const pendingNames = pendingGroups.map((s) => namaKelompok(state, s.groupId));
    order.status = "menunggu-ketua";
    order.aiSummary =
      `${groupName} telah mengajukan harga (${formatRupiah(bagiHasilKelompok.totalNilai)}). ` +
      `Menunggu ${pendingNames.join(", ")} mengajukan harga masing-masing sebelum dikirim ke ${buyer.name}.`;

    notify(state, [
      {
        accountId: buyerAcc,
        text: `${groupName} telah mengajukan harga untuk ${order.id}. Menunggu pengajuan dari kelompok lain.`,
      },
    ]);
    return order;
  }

  const bagiHasilTotal = hitungBagiHasil(order.quotas, order);
  const kontrak = buatKontrak(order, buyer, state.farmers, state.groups);
  logTool(
    state,
    "buat_kontrak",
    `seluruh Ketua Kelompok (${Object.keys(submissions).length} kelompok) mengajukan harga untuk ${order.id} revisi ${order.revision}`,
    kontrak.ringkasan,
  );

  order.status = "menunggu-kontrak";
  order.aiSummary =
    `Seluruh Ketua Kelompok (${Object.keys(submissions).length} kelompok) telah mengajukan total nilai ` +
    `${formatRupiah(bagiHasilTotal.totalNilai)} beserta laporan ${bagiHasilTotal.perPetani.length} petani ke ${buyer.name}.`;

  notify(state, [
    {
      accountId: buyerAcc,
      text: `Seluruh Ketua Kelompok mengonfirmasi ${order.id} dengan total pengajuan ${formatRupiah(bagiHasilTotal.totalNilai)}. Tinjau di Gerbang 3.`,
    },
  ]);
  return order;
}

// ---------------------------------------------------------------------------
// Negosiasi harga oleh Ketua Kelompok (saat menunggu petani, menunggu ketua, atau pratinjau kontrak)
// ---------------------------------------------------------------------------
export function chairmanNegotiate(
  state: AppState,
  orderId: string,
  groupId: string,
  itemPrices: Partial<Record<Commodity, number>>,
  note?: string,
): Order {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Pesanan tidak ditemukan.");
  if (order.status === "menunggu-persetujuan-ketua") {
    throw new Error("Setujui pesanan masuk terlebih dahulu sebelum mengajukan banding harga.");
  }
  if (
    order.status !== "menunggu-kuota" &&
    order.status !== "menunggu-ketua" &&
    order.status !== "menunggu-kontrak"
  ) {
    throw new Error("Negosiasi harga Ketua hanya dapat dilakukan sebelum kontrak diterbitkan.");
  }

  const submissions = ensureGroupSubmissions(state, order);
  const sub = submissions[groupId];
  if (!sub) {
    throw new Error("Kelompok tani Anda tidak memiliki kuota aktif pada pesanan ini.");
  }
  const buyerForGuard = resolveBuyer(state, order.buyerId);
  if (sub.negotiationPendingBuyer) {
    throw new Error(`Pengajuan banding harga sedang menunggu approval dari ${buyerForGuard.name}.`);
  }

  const groupQuotas = order.quotas.filter((q) => {
    if (q.status === "keluar" || q.kg <= 0) return false;
    const f = state.farmers.find((x) => x.id === q.farmerId);
    return f?.groupId === groupId;
  });
  const groupCommodities = [...new Set(groupQuotas.map((q) => q.commodity ?? order.commodity))];
  if (groupCommodities.length === 0) {
    throw new Error("Tidak ada kuota anggota kelompok Anda yang aktif pada pesanan ini.");
  }

  if (order.status === "menunggu-ketua") {
    const primaryPrice =
      itemPrices[groupCommodities[0]] ?? sub.itemPrices[groupCommodities[0]] ?? order.proposedPricePerKg;
    return chairmanSubmit(state, orderId, groupId, primaryPrice, note, itemPrices);
  }

  const buyer = resolveBuyer(state, order.buyerId);
  const buyerAcc = akunPembeli(state, order.buyerId);
  if (sub.negotiationPendingBuyer) {
    throw new Error(`Pengajuan banding harga sedang menunggu approval dari ${buyer.name}.`);
  }
  const groupName = namaKelompok(state, groupId);
  const freshDeadline = computeDeadlineIso(order.responseWindowMinutes);
  const changedCommodities = new Set<Commodity>();
  const approvedChangedCommodities = new Set<Commodity>();
  const priceParts: string[] = [];

  for (const com of groupCommodities) {
    const fallbackPrice = sub.itemPrices[com] ?? getPriceForCommodity(order, com);
    const rawNew = itemPrices[com] ?? fallbackPrice;
    const hargaBaru = Math.round(Number(rawNew));
    if (!(hargaBaru > 0)) {
      throw new Error(`Harga negosiasi ${COMMODITIES[com].label} harus lebih dari 0.`);
    }

    const comQuotas = groupQuotas.filter((q) => (q.commodity ?? order.commodity) === com);
    if (comQuotas.some((q) => (q.pricePerKg ?? getPriceForCommodity(order, com)) !== hargaBaru)) {
      changedCommodities.add(com);
    }
    if (
      comQuotas.some(
        (q) => q.status === "disetujui" && (q.pricePerKg ?? getPriceForCommodity(order, com)) !== hargaBaru,
      )
    ) {
      approvedChangedCommodities.add(com);
    }

    sub.itemPrices[com] = hargaBaru;
    for (const q of comQuotas) {
      q.pricePerKg = hargaBaru;
    }
    priceParts.push(`${COMMODITIES[com].label} ${formatRupiah(hargaBaru)}/kg`);
  }

  const cleanNote = note?.trim();
  sub.note = cleanNote || sub.note || `Penawaran negosiasi harga dari Ketua ${groupName}.`;
  sub.negotiatedAt = now();
  sub.negotiationPendingBuyer = true;
  sub.buyerApprovedNegotiation = false;
  order.chairmanNote = sub.note;
  syncOrderAggregateTotals(order);

  if (order.status === "menunggu-kontrak") {
    if (approvedChangedCommodities.size > 0) {
      order.revision += 1;
      sub.status = "menunggu";
      const petaniMenunggu = new Set<string>();
      for (const q of groupQuotas) {
        const com = q.commodity ?? order.commodity;
        if (q.status === "disetujui" && q.kg > 0 && approvedChangedCommodities.has(com)) {
          q.status = "menunggu";
          q.deadlineAt = freshDeadline;
          petaniMenunggu.add(q.farmerId);
        }
      }
      order.status = "menunggu-kuota";
      syncOrderDeadline(order);

      const bagiHasilKelompok = hitungBagiHasil(groupQuotas, order);
      logTool(
        state,
        "hitung_bagi_hasil",
        `Ketua ${groupName} menegosiasikan ulang harga ${order.id} (${priceParts.join(", ")})`,
        `menunggu persetujuan ${petaniMenunggu.size} anggota kelompok; nilai ${formatRupiah(bagiHasilKelompok.totalNilai)}`,
      );
      notify(state, [
        ...[...petaniMenunggu].map((fid) => ({
          accountId: akunPetani(fid),
          text: `Negosiasi harga dari Ketua ${groupName} pada ${order.id}: ${priceParts.join(", ")}. Catatan: ${sub.note}. Tinjau di Gerbang 2.`,
        })),
        {
          accountId: akunKetua(state, groupId),
          text: `Nego harga ${order.id} (${priceParts.join(", ")}) dikirim ke ${petaniMenunggu.size} anggota ${groupName}.`,
        },
        {
          accountId: buyerAcc,
          text: `Ketua ${groupName} mengajukan revisi negosiasi harga ${order.id}: ${priceParts.join(", ")}. Menunggu konfirmasi petani.`,
        },
      ]);
      return order;
    }

    const bagiHasilKelompok = hitungBagiHasil(groupQuotas, order);
    logTool(
      state,
      "hitung_bagi_hasil",
      `Ketua ${groupName} memperbarui catatan negosiasi ${order.id}`,
      `harga ${priceParts.join(", ")}; nilai ${formatRupiah(bagiHasilKelompok.totalNilai)}; catatan: ${sub.note}`,
    );
    notify(state, [
      {
        accountId: buyerAcc,
        text: `Pembaruan catatan nego dari Ketua ${groupName} (${order.id}): ${sub.note}.`,
      },
      {
        accountId: akunKetua(state, groupId),
        text: `Catatan negosiasi harga ${order.id} berhasil diperbarui ke ${buyer.name}.`,
      },
    ]);
    return order;
  }

  // Status: menunggu-kuota
  order.revision += 1;
  const resetFarmers = new Set<string>();
  const allGroupFarmers = new Set<string>();
  for (const q of groupQuotas) {
    allGroupFarmers.add(q.farmerId);
    const com = q.commodity ?? order.commodity;
    if (q.status === "disetujui" && approvedChangedCommodities.has(com)) {
      q.status = "menunggu";
      q.deadlineAt = freshDeadline;
      resetFarmers.add(q.farmerId);
    } else if (q.status === "menunggu" && !q.deadlineAt) {
      q.deadlineAt = freshDeadline;
    }
  }
  syncOrderDeadline(order);

  const bagiHasilKelompok = hitungBagiHasil(groupQuotas, order);
  logTool(
    state,
    "hitung_bagi_hasil",
    `Ketua ${groupName} mengajukan nego harga pada ${order.id} (${priceParts.join(", ")})`,
    `nilai kelompok ${formatRupiah(bagiHasilKelompok.totalNilai)}; catatan: ${sub.note}`,
  );

  notify(state, [
    ...[...allGroupFarmers].map((fid) => ({
      accountId: akunPetani(fid),
      text: resetFarmers.has(fid)
        ? `Ketua ${groupName} menegosiasikan harga ${order.id} menjadi ${priceParts.join(", ")}. Catatan: ${sub.note}. Mohon konfirmasi ulang di Gerbang 2.`
        : `Ketua ${groupName} memperbarui harga nego ${order.id}: ${priceParts.join(", ")}. Catatan: ${sub.note}.`,
    })),
    {
      accountId: akunKetua(state, groupId),
      text: `Nego harga ${order.id} (${priceParts.join(", ")}) telah dikirim ke anggota ${groupName} dan diinformasikan ke ${buyer.name}.`,
    },
    {
      accountId: buyerAcc,
      text: `Ketua ${groupName} mengajukan negosiasi harga untuk ${order.id}: ${priceParts.join(", ")}. Catatan: ${sub.note}.`,
    },
  ]);

  void changedCommodities;
  return order;
}

// ---------------------------------------------------------------------------
// Konfirmasi & negosiasi ulang harga oleh Pembeli (Usaha Catering): Setuju / Nego Lagi / Tolak
// ---------------------------------------------------------------------------
export function buyerNegotiateDecision(
  state: AppState,
  orderId: string,
  decision: "accept" | "counter" | "reject",
  expectedPrices?: Partial<Record<Commodity, number>>,
  feedback?: string,
  groupId?: string,
): Order {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Pesanan tidak ditemukan.");
  if (
    order.status !== "menunggu-kuota" &&
    order.status !== "menunggu-ketua" &&
    order.status !== "menunggu-kontrak"
  ) {
    throw new Error("Negosiasi harga hanya dapat diproses sebelum kontrak diterbitkan.");
  }

  const buyer = resolveBuyer(state, order.buyerId);
  const buyerAcc = akunPembeli(state, order.buyerId);
  const ketuaList = involvedKetuaAccounts(state, order);
  const aktifQuotas = order.quotas.filter((q) => q.status !== "keluar" && q.kg > 0);
  const activeFarmers = [...new Set(aktifQuotas.map((q) => q.farmerId))];

  if (decision === "reject") {
    order.status = "gagal";
    order.quotaDeadlineAt = undefined;
    const reason = feedback?.trim() || "Penawaran harga tidak disepakati dalam negosiasi.";
    order.aiSummary = reason;
    logTool(
      state,
      "buat_kontrak",
      `${buyer.name} menolak negosiasi harga ${order.id}`,
      `pesanan dibatalkan dan masuk riwayat (${reason})`,
    );
    notify(state, [
      {
        accountId: buyerAcc,
        text: `Pesanan ${order.id} dibatalkan karena negosiasi harga ditolak (${reason}).`,
      },
      ...ketuaList.map((accountId) => ({
        accountId,
        text: `${buyer.name} menolak negosiasi harga ${order.id}; pesanan dibatalkan.`,
      })),
      ...activeFarmers.map((fid) => ({
        accountId: akunPetani(fid),
        text: `Pesanan ${order.id} dibatalkan oleh ${buyer.name} karena harga negosiasi belum sepakat.`,
      })),
    ]);
    return order;
  }

  if (decision === "accept") {
    if (order.status === "menunggu-kontrak") {
      return contractDecision(state, orderId, true);
    }
    const submissions = ensureGroupSubmissions(state, order);
    const targetSubs = groupId
      ? [submissions[groupId]].filter(Boolean)
      : Object.values(submissions).filter((s) => s.negotiationPendingBuyer);
    if (targetSubs.length === 0) {
      throw new Error("Tidak ada penawaran negosiasi harga yang sedang menunggu konfirmasi.");
    }

    const acceptedParts: string[] = [];
    for (const sub of targetSubs) {
      sub.negotiationPendingBuyer = false;
      sub.buyerApprovedNegotiation = true;
      const gName = namaKelompok(state, sub.groupId);
      const priceText = Object.entries(sub.itemPrices)
        .map(([c, p]) => `${COMMODITIES[c as Commodity]?.label ?? c} ${formatRupiah(Number(p))}/kg`)
        .join(", ");
      acceptedParts.push(`${gName}: ${priceText}`);

      const groupQuotas = aktifQuotas.filter((q) => {
        const f = state.farmers.find((x) => x.id === q.farmerId);
        return f?.groupId === sub.groupId;
      });
      for (const q of groupQuotas) {
        const com = q.commodity ?? order.commodity;
        if (sub.itemPrices[com]) q.pricePerKg = sub.itemPrices[com];
      }
    }

    syncOrderAggregateTotals(order);
    order.buyerExpectedPrices = undefined;
    order.buyerExpectedPricePerKg = undefined;
    order.buyerFeedback = undefined;
    order.revision += 1;

    logTool(
      state,
      "buat_kontrak",
      `${buyer.name} menyetujui harga negosiasi ${order.id}`,
      acceptedParts.join(" | "),
    );

    notify(state, [
      ...targetSubs.map((sub) => ({
        accountId: akunKetua(state, sub.groupId),
        text: `${buyer.name} menyetujui harga negosiasi ${order.id} (${Object.entries(sub.itemPrices)
          .map(([c, p]) => `${COMMODITIES[c as Commodity]?.label ?? c} ${formatRupiah(Number(p))}/kg`)
          .join(", ")}).`,
      })),
      ...activeFarmers.map((fid) => ({
        accountId: akunPetani(fid),
        text: `${buyer.name} menyetujui harga negosiasi untuk ${order.id}.`,
      })),
      {
        accountId: buyerAcc,
        text: `Anda menyetujui harga negosiasi ${order.id} (${acceptedParts.join("; ")}).`,
      },
    ]);
    return order;
  }

  // decision === "counter" (Usaha Catering nego lagi)
  if (order.status === "menunggu-kontrak") {
    return contractDecision(state, orderId, false, feedback, expectedPrices);
  }

  const items = getOrderItems(order);
  const normalizedExpected: Partial<Record<Commodity, number>> = {};
  let weightedSum = 0;
  let totalKg = 0;
  for (const it of items) {
    const rawVal = expectedPrices?.[it.commodity];
    const val =
      typeof rawVal === "number" && Number.isFinite(rawVal) && rawVal > 0
        ? Math.round(rawVal)
        : it.proposedPricePerKg || it.pricePerKg;
    normalizedExpected[it.commodity] = val;
    weightedSum += val * it.totalKg;
    totalKg += it.totalKg;
  }

  order.revision += 1;
  order.buyerExpectedPrices = normalizedExpected;
  order.buyerExpectedPricePerKg = totalKg > 0 ? Math.round(weightedSum / totalKg) : order.proposedPricePerKg;
  order.buyerFeedback = feedback?.trim() || "Usaha Catering mengajukan harga negosiasi baru.";

  const submissions = ensureGroupSubmissions(state, order);
  for (const sub of Object.values(submissions)) {
    if (!groupId || sub.groupId === groupId) {
      sub.negotiationPendingBuyer = false;
      sub.buyerApprovedNegotiation = false;
      sub.status = "menunggu";
    }
  }

  const freshDeadline = computeDeadlineIso(order.responseWindowMinutes);
  const affectedFarmers = new Set<string>();
  for (const q of aktifQuotas) {
    const f = state.farmers.find((x) => x.id === q.farmerId);
    if (groupId && f?.groupId !== groupId) continue;
    const com = q.commodity ?? order.commodity;
    const expPrice = normalizedExpected[com] ?? order.buyerExpectedPricePerKg ?? q.pricePerKg;
    if (q.status === "disetujui" && expPrice && q.pricePerKg !== expPrice) {
      q.status = "menunggu";
    }
    if (q.status === "menunggu") {
      q.deadlineAt = freshDeadline;
    }
    affectedFarmers.add(q.farmerId);
  }
  order.status = "menunggu-kuota";
  syncOrderDeadline(order);

  const expectedSummary = items
    .map(
      (it) =>
        `${COMMODITIES[it.commodity].label} ${formatRupiah(normalizedExpected[it.commodity] ?? it.proposedPricePerKg)}/kg`,
    )
    .join(", ");

  order.aiSummary =
    `${buyer.name} mengajukan negosiasi harga ulang (revisi ${order.revision}): ${expectedSummary}. ` +
    `Menunggu tanggapan Ketua Kelompok dan petani.`;

  logTool(
    state,
    "buat_kontrak",
    `${buyer.name} mengajukan nego harga ulang ${order.id}`,
    `revisi ${order.revision} · harga harapan: ${expectedSummary} · catatan: ${order.buyerFeedback}`,
  );

  notify(state, [
    ...[...affectedFarmers].map((fid) => ({
      accountId: akunPetani(fid),
      text: `${buyer.name} mengajukan nego ulang ${order.id} (harga harapan: ${expectedSummary}). Catatan: ${order.buyerFeedback}. Tinjau di Gerbang 2.`,
    })),
    ...ketuaList.map((accountId) => ({
      accountId,
      text: `${buyer.name} mengajukan nego harga ulang ${order.id} (harga harapan: ${expectedSummary}). Catatan: ${order.buyerFeedback}.`,
    })),
  ]);
  return order;
}

// ---------------------------------------------------------------------------
// Gerbang 3 — keputusan pembeli atas pengajuan harga & draf kontrak
// ---------------------------------------------------------------------------
export function contractDecision(
  state: AppState,
  orderId: string,
  approve: boolean,
  feedback?: string,
  expectedPrices?: Partial<Record<Commodity, number>>,
  reject?: boolean,
): Order {
  if (reject) {
    return buyerNegotiateDecision(state, orderId, "reject", expectedPrices, feedback);
  }
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Pesanan tidak ditemukan.");
  if (order.status !== "menunggu-kontrak") throw new Error("Pengajuan belum siap di Gerbang 3.");

  const buyer = resolveBuyer(state, order.buyerId);
  const ketuaList = involvedKetuaAccounts(state, order);

  if (!approve) {
    order.revision += 1;
    const items = getOrderItems(order);
    const normalizedExpected: Partial<Record<Commodity, number>> = {};
    let weightedSum = 0;
    let totalKg = 0;

    for (const it of items) {
      const rawVal = expectedPrices?.[it.commodity];
      const val =
        typeof rawVal === "number" && Number.isFinite(rawVal) && rawVal > 0
          ? Math.round(rawVal)
          : it.proposedPricePerKg || it.pricePerKg;
      normalizedExpected[it.commodity] = val;
      weightedSum += val * it.totalKg;
      totalKg += it.totalKg;
    }

    order.buyerExpectedPrices = normalizedExpected;
    order.buyerExpectedPricePerKg = totalKg > 0 ? Math.round(weightedSum / totalKg) : order.proposedPricePerKg;
    order.buyerFeedback = feedback?.trim() || "Pembeli meminta peninjauan ulang harga penawaran.";

    const expectedSummary = items
      .map((it) => `${COMMODITIES[it.commodity].label} ${formatRupiah(normalizedExpected[it.commodity] ?? it.proposedPricePerKg)}/kg`)
      .join(", ");

    // Kembalikan orderan ke Petani (Gerbang 2) agar petani mengetahui harga yang diharapkan pembeli
    const freshDeadline = computeDeadlineIso(order.responseWindowMinutes);
    const activeFarmers = new Set<string>();
    for (const q of order.quotas) {
      if (q.status === "keluar" || q.kg <= 0) continue;
      q.status = "menunggu";
      q.deadlineAt = freshDeadline;
      activeFarmers.add(q.farmerId);
    }
    syncOrderDeadline(order);
    order.status = "menunggu-kuota";
    ensureGroupSubmissions(state, order, { resetStatus: true, resetDelivery: true, resetNegotiation: true });
    order.aiSummary =
      `${buyer.name} meminta negosiasi harga (revisi ${order.revision}) dengan harga harapan: ${expectedSummary}. ` +
      `Pesanan dikembalikan ke petani agar petani mengetahui harga yang diinginkan pembeli.`;

    logTool(
      state,
      "buat_kontrak",
      `${buyer.name} meminta revisi harga ${order.id}`,
      `dikembalikan ke petani (revisi ${order.revision}) · harga harapan: ${expectedSummary} · catatan: ${order.buyerFeedback}`,
    );

    notify(state, [
      ...[...activeFarmers].map((fid) => ({
        accountId: akunPetani(fid),
        text: `${buyer.name} meminta negosiasi harga ${order.id} (harga harapan: ${expectedSummary}). Catatan: ${order.buyerFeedback}. Tanggapi di Gerbang 2.`,
      })),
      ...ketuaList.map((accountId) => ({
        accountId,
        text: `${buyer.name} meminta revisi harga ${order.id} (harga harapan: ${expectedSummary}). Orderan dikembalikan ke petani untuk negosiasi.`,
      })),
    ]);
    return order;
  }

  order.contractNo = `PS-KTR-${String(++state.counters.contract).padStart(3, "0")}`;
  order.status = "kontrak-terbit";
  order.acceptedAt = now();
  order.deliveryStatus = "disiapkan";
  order.deliveryUpdatedAt = now();

  const submissions = ensureGroupSubmissions(state, order);
  for (const sub of Object.values(submissions)) {
    sub.status = "diajukan";
    sub.negotiationPendingBuyer = false;
    sub.buyerApprovedNegotiation = true;
    sub.deliveryStatus = "disiapkan";
    sub.deliveryUpdatedAt = order.deliveryUpdatedAt;
  }

  const bagiHasil = hitungBagiHasil(order.quotas, order);
  const kontrak = buatKontrak(order, buyer, state.farmers, state.groups);
  logTool(
    state,
    "buat_kontrak",
    `${buyer.name} menyetujui ${order.id}`,
    `kontrak ${order.contractNo} terbit. ${kontrak.ringkasan}`,
  );
  logTool(
    state,
    "perbarui_status_pengiriman",
    `inisialisasi pengiriman ${order.contractNo} (${Object.keys(submissions).length} kelompok)`,
    `status masing-masing kelompok: disiapkan`,
  );

  const perPetani = new Map<string, string[]>();
  for (const q of order.quotas) {
    if (q.status === "keluar" || q.kg <= 0) continue;
    const com = q.commodity ?? order.commodity;
    const list = perPetani.get(q.farmerId) ?? [];
    list.push(`${q.kg} kg ${COMMODITIES[com].label}`);
    perPetani.set(q.farmerId, list);
  }

  notify(state, [
    ...ketuaList.map((accountId) => ({
      accountId,
      text: `Kontrak ${order.contractNo} disetujui ${buyer.name} (total ${formatRupiah(bagiHasil.totalNilai)})! Perbarui progres penjemputan kelompok Anda.`,
    })),
    ...[...perPetani.entries()].map(([farmerId, parts]) => ({
      accountId: akunPetani(farmerId),
      text: `Kontrak ${order.contractNo} terbit! Siapkan ${parts.join(", ")} sebelum ${order.deliveryDate}.`,
    })),
  ]);
  return order;
}

// ---------------------------------------------------------------------------
// Progres Penjemputan & Penerimaan (per Ketua Kelompok masing-masing + Pembeli)
// ---------------------------------------------------------------------------
const DELIVERY_FLOW: DeliveryStatus[] = [
  "disiapkan",
  "dijemput",
  "dalam-perjalanan",
  "diterima",
];

const DELIVERY_LABEL: Record<DeliveryStatus, string> = {
  belum: "Belum mulai",
  disiapkan: "Disiapkan petani",
  dijemput: "Sedang dijemput",
  "dalam-perjalanan": "Dalam perjalanan ke Usaha Catering",
  diterima: "Diterima oleh Pembeli Usaha Catering",
};

function computeOverallDeliveryStatus(submissions: Record<string, GroupChairmanSubmission>): DeliveryStatus {
  const list = Object.values(submissions);
  if (list.length === 0) return "disiapkan";
  if (list.every((s) => s.deliveryStatus === "diterima")) return "diterima";
  if (list.every((s) => s.deliveryStatus === "dalam-perjalanan" || s.deliveryStatus === "diterima")) {
    return "dalam-perjalanan";
  }
  if (list.some((s) => s.deliveryStatus === "dijemput" || s.deliveryStatus === "dalam-perjalanan")) {
    return "dijemput";
  }
  if (list.some((s) => s.deliveryStatus === "disiapkan")) return "disiapkan";
  return "belum";
}

export function advanceDelivery(
  state: AppState,
  orderId: string,
  nextStatus?: DeliveryStatus,
  groupId?: string,
): Order {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error("Pesanan tidak ditemukan.");
  if (order.status !== "kontrak-terbit") {
    throw new Error("Pengiriman baru bisa berjalan setelah kontrak terbit.");
  }

  const submissions = ensureGroupSubmissions(state, order);
  const buyerAcc = akunPembeli(state, order.buyerId);
  const updatedAt = now();

  // Pembeli mengonfirmasi barang sudah diterima
  if (nextStatus === "diterima") {
    if (order.deliveryStatus !== "dalam-perjalanan" ||
        !Object.values(submissions).every(sub => sub.deliveryStatus === "dalam-perjalanan"))
      throw new Error("Semua kelompok harus dalam perjalanan dan belum diterima.");
    order.receivedAt = updatedAt;
    const prevStatus: string = order.deliveryStatus;
    order.deliveryStatus = "diterima";
    order.deliveryUpdatedAt = updatedAt;
    for (const sub of Object.values(submissions)) {
      sub.deliveryStatus = "diterima";
      sub.deliveryUpdatedAt = updatedAt;
    }

    if (prevStatus !== "diterima") {
      for (const q of order.quotas) {
        if (q.status === "keluar" || q.kg <= 0) continue;
        const farmer = state.farmers.find((f) => f.id === q.farmerId);
        const com = q.commodity ?? order.commodity;
        if (farmer) {
          farmer.stock[com] = Math.max(0, (farmer.stock[com] ?? 0) - q.kg);
        }
      }
    }

    logTool(
      state,
      "perbarui_status_pengiriman",
      `${order.contractNo ?? order.id}`,
      `status diperbarui ke "${DELIVERY_LABEL.diterima}"`,
    );

    const ketuaList = involvedKetuaAccounts(state, order);
    notify(state, [
      {
        accountId: buyerAcc,
        text: `Update pengiriman ${order.contractNo ?? order.id}: ${DELIVERY_LABEL.diterima}.`,
      },
      ...ketuaList.map((accountId) => ({
        accountId,
        text: `Status pengiriman ${order.contractNo ?? order.id}: ${DELIVERY_LABEL.diterima}.`,
      })),
    ]);
    return order;
  }

  // Ketua Kelompok memperbarui progres penjemputan kelompoknya masing-masing
  const targetGroupId = groupId ?? Object.keys(submissions)[0];
  const sub = targetGroupId ? submissions[targetGroupId] : undefined;
  if (!sub) {
    throw new Error("Kelompok Anda tidak terlibat dalam pengiriman pesanan ini.");
  }

  const curDeliv = sub.deliveryStatus === "belum" ? "disiapkan" : sub.deliveryStatus;
  if (curDeliv === "dalam-perjalanan" || curDeliv === "diterima") {
    throw new Error(`Pengiriman ${namaKelompok(state, sub.groupId)} sudah dalam perjalanan atau selesai.`);
  }

  const ketuaFlow: DeliveryStatus[] = ["disiapkan", "dijemput", "dalam-perjalanan"];
  const curIdx = ketuaFlow.indexOf(curDeliv);
  const target =
    nextStatus && ketuaFlow.includes(nextStatus)
      ? nextStatus
      : ketuaFlow[Math.min(ketuaFlow.length - 1, curIdx + 1)];

  if (target !== ketuaFlow[curIdx + 1]) throw new Error("Ikuti urutan penjemputan.");
  sub.deliveryStatus = target;
  sub.deliveryUpdatedAt = updatedAt;

  order.deliveryStatus = computeOverallDeliveryStatus(submissions);
  order.deliveryUpdatedAt = updatedAt;

  const groupName = namaKelompok(state, sub.groupId);
  logTool(
    state,
    "perbarui_status_pengiriman",
    `${order.contractNo ?? order.id} (${groupName})`,
    `status penjemputan ${groupName} diperbarui ke "${DELIVERY_LABEL[target]}"`,
  );

  notify(state, [
    {
      accountId: buyerAcc,
      text: `Update penjemputan ${order.contractNo ?? order.id} (${groupName}): ${DELIVERY_LABEL[target]}.`,
    },
    {
      accountId: akunKetua(state, sub.groupId),
      text: `Progres penjemputan ${groupName} (${order.contractNo ?? order.id}): ${DELIVERY_LABEL[target]}.`,
    },
  ]);

  return order;
}

// ---------------------------------------------------------------------------
// Maps — Usaha Catering & Petani Daftar Lokasi + Update Stok Petani
// ---------------------------------------------------------------------------
export function registerLocation(
  state: AppState,
  input: { target: "buyer" | string; lat: number; lng: number; label?: string; buyerId?: string },
): AppState {
  if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) {
    throw new Error("Koordinat lintang dan bujur harus berupa angka yang valid.");
  }
  if (input.target === "buyer") {
    const buyer = resolveBuyer(state, input.buyerId);
    buyer.lat = input.lat;
    buyer.lng = input.lng;
    if (input.label?.trim()) buyer.address = input.label.trim();
    if (buyer.id === state.buyer.id) {
      state.buyer.lat = buyer.lat;
      state.buyer.lng = buyer.lng;
      state.buyer.address = buyer.address;
    }
    const terdekat = cariKelompokTerdekat(buyer, state.groups, state.farmers, "cabai-rawit", [], state.orders);
    logTool(
      state,
      "cari_kelompok_terdekat",
      `${buyer.name} mendaftarkan lokasi baru (${input.lat.toFixed(4)}, ${input.lng.toFixed(4)})`,
      `kelompok terdekat sekarang: ${terdekat.map((k) => `${k.group.name} (${k.jarakKm} km)`).join(" | ")}`,
    );
    return state;
  }

  const farmer = state.farmers.find((f) => f.id === input.target);
  if (!farmer) throw new Error("Petani tidak ditemukan.");
  farmer.lat = input.lat;
  farmer.lng = input.lng;
  if (input.label?.trim()) farmer.village = input.label.trim();
  const jarakKePembeli = Math.round(haversineKm(state.buyer, farmer) * 10) / 10;
  logTool(
    state,
    "hitung_rute",
    `petani ${farmer.name} memperbarui lokasi Maps (${input.lat.toFixed(4)}, ${input.lng.toFixed(4)})`,
    `jarak lurus ke ${state.buyer.name}: ${jarakKePembeli} km`,
  );
  return state;
}

export function updateFarmerStock(
  state: AppState,
  farmerId: string,
  stock: Partial<Record<Commodity, number>>,
  landHa?: number,
  readyForHarvest?: boolean,
): AppState {
  const farmer = state.farmers.find((f) => f.id === farmerId);
  if (!farmer) throw new Error("Profil petani tidak ditemukan.");
  for (const key of COMMODITY_KEYS) {
    const val = stock[key];
    if (typeof val === "number" && Number.isFinite(val)) {
      if (!Number.isSafeInteger(val) || val < reservedFarmerStock(farmer.id, key, state.orders)) {
        throw new Error("Periksa stok " + COMMODITIES[key].label + ". Jumlah harus bulat dan mencakup semua reservasi aktif.");
      }
      farmer.stock[key] = val;
    }
  }
  if (typeof landHa === "number" && Number.isFinite(landHa) && landHa > 0) {
    farmer.landHa = Math.round(landHa * 100) / 100;
  }
  farmer.readyForHarvest = readyForHarvest !== undefined ? Boolean(readyForHarvest) : true;
  farmer.stockUpdatedAt = now();

  const ringkasanStok = COMMODITY_KEYS.filter((k) => (farmer.stock[k] ?? 0) > 0)
    .map((k) => `${COMMODITIES[k].label} ${farmer.stock[k]} kg`)
    .join(", ");
  logTool(
    state,
    "cek_stok_petani",
    `${farmer.name} memperbarui kebun (${farmer.readyForHarvest ? "Siap Panen" : "Belum Siap"})`,
    ringkasanStok || "semua stok 0 kg",
  );
  return state;
}

/** Menambah atau mengurangi satu sayur dari stok terbaru, supaya dua perangkat tidak saling menimpa. */
export function ubahStok(state: AppState, farmerId: string, commodity: Commodity, selisih: number) {
  const farmer = state.farmers.find((f) => f.id === farmerId);
  if (!farmer) throw new Error("Profil petani tidak ditemukan.");
  if (!COMMODITY_KEYS.includes(commodity)) throw new Error("Sayur ini belum tersedia di PanenSelaras.");
  if (!Number.isSafeInteger(selisih) || selisih === 0 || Math.abs(selisih) > 1_000_000) {
    throw new Error("Isi berat dalam kg bulat, minimal 1 kg.");
  }
  const kini = farmer.stock[commodity] ?? 0;
  const bisa = Math.max(0, kini - reservedFarmerStock(farmerId, commodity, state.orders));
  if (kini + selisih < kini - bisa) {
    throw new Error(`Stok ${COMMODITIES[commodity].label} paling banyak dikurangi ${bisa} kg. Sisanya sudah dipesan.`);
  }
  farmer.stock[commodity] = kini + selisih;
  farmer.stockUpdatedAt = now();
  if (farmer.tanaman && !farmer.tanaman.includes(commodity)) {
    farmer.tanaman = COMMODITY_KEYS.filter((c) => c === commodity || farmer.tanaman!.includes(c));
  }
  logTool(state, "ubah_stok", `${farmer.name}, ${COMMODITIES[commodity].label}`, `${kini} kg menjadi ${kini + selisih} kg`);
}

/** Tanaman yang tampil di layar stok petani. Yang masih berstok atau dipesan tidak bisa disembunyikan. */
export function pilihTanaman(state: AppState, farmerId: string, tanaman: Commodity[]) {
  const farmer = state.farmers.find((f) => f.id === farmerId);
  if (!farmer) throw new Error("Profil petani tidak ditemukan.");
  if (!Array.isArray(tanaman) || !tanaman.length || tanaman.some((c) => !COMMODITY_KEYS.includes(c))) {
    throw new Error("Pilih minimal satu tanaman dari daftar.");
  }
  const tertinggal = COMMODITY_KEYS.find(
    (c) => !tanaman.includes(c) && ((farmer.stock[c] ?? 0) > 0 || reservedFarmerStock(farmerId, c, state.orders) > 0),
  );
  if (tertinggal) throw new Error(`${COMMODITIES[tertinggal].label} masih punya stok atau sedang dipesan, jadi belum bisa disembunyikan.`);
  farmer.tanaman = COMMODITY_KEYS.filter((c) => tanaman.includes(c));
}

// ---------------------------------------------------------------------------
// Fase 1 — susun jadwal tanam berselang (dengan Open-Meteo real-time)
// ---------------------------------------------------------------------------
export function buildScheduleSync(
  state: AppState,
  input: { commodity: Commodity; weeklyKg: number; yieldKgHa?: number; buyerId?: string; groupId?: string },
  weatherResult: { items: ReturnType<typeof ambilPrakiraanCuaca>; source: "open-meteo" | "estimasi" },
): Schedule {
  const buyer = resolveBuyer(state, input.buyerId);
  const label = COMMODITIES[input.commodity].label;
  const growth = COMMODITIES[input.commodity].growthWeeks;
  const targetGroupId = input.groupId ?? state.groups[0].id;
  const primaryFarmers = state.farmers.filter((f) => f.groupId === targetGroupId);

  logTool(
    state,
    "ambil_prakiraan_cuaca",
    `prakiraan ${weatherResult.items.length} minggu untuk ${label} (sumber: ${weatherResult.source})`,
    weatherResult.items
      .slice(0, 6)
      .map((w) => `mg${w.week} ${w.condition} ${w.rainMm}mm ${w.tempC}°C`)
      .join(", "),
  );
  logTool(
    state,
    "baca_permintaan_pembeli",
    `kebutuhan mingguan ${buyer.name}`,
    `${input.weeklyKg} kg ${label} per minggu, panen bergiliran antarpetani`,
  );

  const yieldKgHa = input.yieldKgHa;
  if (yieldKgHa !== undefined && (!Number.isSafeInteger(yieldKgHa) || yieldKgHa < 1 || yieldKgHa > 1000000))
    throw new Error("Periksa proyeksi hasil per hektare.");
  const items = susunJadwalTanam({
    farmers: primaryFarmers,
    commodity: input.commodity,
    weeklyKg: input.weeklyKg,
    weather: weatherResult.items,
    startDate: new Date(jakartaDate()+"T00:00:00Z"),
  });
  if (yieldKgHa) {
    for (const [index, item] of items.entries()) {
      item.kg = Math.min(item.kg, Math.floor(primaryFarmers[index].landHa * yieldKgHa));
      if (item.kg < 1) throw new Error("Periksa luas lahan dan proyeksi. Kapasitas satu giliran kurang dari 1 kg.");
    }
  }
  logTool(
    state,
    "susun_jadwal_tanam",
    `${label}, target ${input.weeklyKg} kg/minggu, masa tanam ${growth} minggu`,
    items
      .map((i) => `${namaPetani(state, i.farmerId)} tanam minggu ${i.plantWeek} -> panen ${i.harvestDate}`)
      .join("; "),
  );

  state.weatherSource = weatherResult.source;

  const schedule: Schedule = {
    id: `PS-JDW-${String(++state.counters.schedule).padStart(3, "0")}`,
    buyerId: buyer.id,
    commodity: input.commodity,
    weeklyKg: input.weeklyKg,
    groupId: targetGroupId,
    yieldKgHa,
    weatherUpdatedAt: weatherResult.source === "open-meteo" ? now() : undefined,
    items,
    weather: weatherResult.items,
    status: "menunggu",
    revision: 1,
    createdAt: now(),
  };
  items.forEach((item, i) => { item.slotId = schedule.id + "-" + (i + 1); });
  state.schedules.unshift(schedule);
  notify(
    state,
    items.map((i) => ({
      accountId: akunPetani(i.farmerId),
      text: `Jadwal tanam baru (${schedule.id}): tanam ${label} minggu ke-${i.plantWeek} (${i.plantDate}), target panen ${i.kg} kg pada ${i.harvestDate}. Mohon persetujuan di Gerbang 1.`,
    })),
  );
  return schedule;
}

export async function weatherForGroup(state: AppState, commodity: Commodity, groupId?: string) {
  const group = groupId ? state.groups.find(g => g.id === groupId) : state.groups[0];
  if (!group || !COMMODITY_KEYS.includes(commodity)) throw new Error("Periksa kelompok dan komoditas.");
  const count = state.farmers.filter(f => f.groupId === group.id).length;
  if (!count) throw new Error("Kelompok belum memiliki anggota.");
  return ambilPrakiraanCuacaLive(group.lat, group.lng, Math.max(12, COMMODITIES[commodity].growthWeeks + count + 2), commodity);
}

// Prakiraan baru hanya dapat menggeser rencana masa depan, bukan penanaman yang sudah lewat.
export function refreshForecast(state: AppState, schedule: Schedule, weather: Awaited<ReturnType<typeof weatherForGroup>>) {
  if (weather.source !== "open-meteo") return false;
  schedule.weather = weather.items;
  schedule.weatherUpdatedAt = now();
  state.weatherSource = weather.source;
  const changes: string[] = [];
  const active = schedule.items.filter(i => i.status !== "keluar");
  const used = new Set(active.map(i => i.plantDate));
  for (const item of active.sort((a,b) => a.plantDate.localeCompare(b.plantDate))) {
    if (item.harvestedAt || item.plantDate < jakartaDate()) continue;
    const days = (Date.parse(item.plantDate) - Date.parse(jakartaDate())) / 86400000;
    const storm = (offset: number) => {
      const week = weather.items[Math.floor(offset / 7)];
      return week?.source === "open-meteo" && week.condition === "hujan-lebat";
    };
    if (!storm(days)) continue;
    let shift = 7;
    while (storm(days+shift) || used.has(jakartaDate(days+shift))) shift += 7;
    item.previousPlantDate = item.plantDate;
    item.plantDate = jakartaDate(days+shift);
    item.plantWeek += shift / 7;
    item.harvestDate = jakartaDate(days+shift+COMMODITIES[schedule.commodity].growthWeeks*7);
    item.status = "menunggu";
    used.add(item.plantDate);
    const change = item.previousPlantDate + " → " + item.plantDate;
    changes.push(change);
    notify(state,[{accountId: akunPetani(item.farmerId), text: schedule.id + " • Hujan lebat, usulan tanam " + change + ". Harap setujui ulang."}]);
  }
  if (changes.length) {
    schedule.revision++;
    schedule.chairApprovedAt = undefined;
    schedule.status = "menunggu";
    notify(state, [akunKetua(state,schedule.groupId),akunPembeli(state,schedule.buyerId)].map(accountId =>
      ({accountId,text:schedule.id + " • Usulan baru akibat hujan lebat. " + changes.join(", ")})));
  }
  logTool(state,"periksa_cuaca",schedule.id,changes.join(", ") || "Jadwal tetap.");
  return true;
}

export function approveSchedule(state: AppState, schedule: Schedule, groupId: string) {
  if (schedule.coverageNote) throw new Error(schedule.coverageNote);
  if (schedule.groupId !== groupId || schedule.chairApprovedAt || schedule.status !== "menunggu")
    throw new Error("Jadwal tidak tersedia untuk persetujuan kelompok Anda.");
  const active = schedule.items.filter(i=>i.status !== "keluar");
  if (!active.length || active.some(i=>i.status !== "disetujui")) throw new Error("Tunggu persetujuan petani.");
  schedule.chairApprovedAt = now();
  schedule.status = "disetujui";
  logTool(state,"validasi_jadwal",schedule.id,"Ketua menyetujui revisi " + schedule.revision);
  notify(state,[akunPembeli(state,schedule.buyerId), ...new Set(active.map(i=>akunPetani(i.farmerId)))]
    .map(accountId=>({accountId,text:schedule.id+" • Jadwal disetujui ketua dan petani."})));
}

export function recordHarvest(state: AppState, schedule: Schedule, farmerId: string, slotId: string, kg: number) {
  const item = schedule.items.find(i => i.slotId === slotId && i.farmerId === farmerId);
  const farmer = state.farmers.find(f => f.id === farmerId);
  if (!farmer || !item || item.status !== "disetujui" || schedule.status !== "disetujui" || !schedule.chairApprovedAt ||
      item.harvestedAt || item.harvestDate > jakartaDate()) throw new Error("Slot belum siap atau sudah dipanen.");
  if (!Number.isSafeInteger(kg) || kg < 0 || kg > 1000000) throw new Error("Periksa berat hasil panen.");
  item.harvestedKg = kg;
  item.harvestedAt = now();
  farmer.stock[schedule.commodity] += kg;
  farmer.stockUpdatedAt = now();
  const message = COMMODITIES[schedule.commodity].label + " • realisasi " + kg + " dari " + item.kg + " kg";
  logTool(state,"catat_panen",schedule.id+" / "+slotId,message);
  notify(state,[akunKetua(state,schedule.groupId),akunPembeli(state,schedule.buyerId)]
    .map(accountId=>({accountId,text:schedule.id+" • "+message})));
}

// ---------------------------------------------------------------------------
// Gerbang 1 — keputusan petani atas jadwal tanamnya (+ loop adaptif)
// ---------------------------------------------------------------------------
export function scheduleDecision(
  state: AppState,
  scheduleId: string,
  farmerId: string,
  approve: boolean,
  slotId: string,
  revision: number,
): Schedule {
  const schedule = state.schedules.find((s) => s.id === scheduleId);
  if (!schedule || schedule.status !== "menunggu" || schedule.revision !== revision || typeof approve !== "boolean")
    throw new Error("Jadwal berubah. Periksa revisi terbaru.");
  const item = schedule.items.find(i => i.farmerId === farmerId && i.slotId === slotId && i.status === "menunggu");
  if (!item || !slotId) throw new Error("Slot tidak tersedia atau sudah dijawab.");
  logTool(state, "jawaban_jadwal", schedule.id + " / " + slotId, approve ? "Setuju" : "Tolak");
  const label = COMMODITIES[schedule.commodity].label;

  const buyerAcc = akunPembeli(state, schedule.buyerId);
  const firstFarmer = state.farmers.find((f) => f.id === item.farmerId);
  const ketuaAcc = akunKetua(state, firstFarmer?.groupId);

  if (approve) {
    item.status = "disetujui";
    const aktif = schedule.items.filter((i) => i.status !== "keluar");
    if (!schedule.coverageNote && aktif.every((i) => i.status === "disetujui")) {
      schedule.status = "menunggu";
      notify(state, [
        {
          accountId: ketuaAcc,
          text: `Jadwal tanam ${schedule.id} (${label} ${schedule.weeklyKg} kg/minggu) disetujui semua petani. Mohon validasi Ketua di Gerbang 1.`,
        },
        {
          accountId: buyerAcc,
          text: `Jadwal tanam ${schedule.id} (${label} ${schedule.weeklyKg} kg/minggu) menunggu validasi Ketua setelah disetujui petani.`,
        },
      ]);
    }
    return schedule;
  }

  item.status = "keluar";
  schedule.revision += 1;
  const beban = new Map<string, number>();
  for (const i of schedule.items) {
    if (i.status !== "keluar") beban.set(i.farmerId, (beban.get(i.farmerId) ?? 0) + 1);
  }
  const sekelompok = firstFarmer
    ? state.farmers.filter((f) => f.id !== farmerId && f.groupId === firstFarmer.groupId)
    : [];
  const kandidatPengganti = sekelompok.filter(f => (!schedule.yieldKgHa || f.landHa * schedule.yieldKgHa >= 1) && !schedule.items.some(i =>
    i.farmerId === f.id && i.plantWeek === item.plantWeek && i.status === "keluar"));
  schedule.chairApprovedAt = undefined;
  if (!kandidatPengganti.length) {
    schedule.coverageNote = "Tidak ada pengganti untuk minggu " + item.plantWeek + ". Susun rencana tambahan.";
    notify(state,[ketuaAcc,buyerAcc].map(accountId=>({accountId,text:schedule.id+" • "+schedule.coverageNote})));
    return schedule;
  }
  const pengganti = kandidatPengganti.sort(
    (a, b) => (beban.get(a.id) ?? 0) - (beban.get(b.id) ?? 0),
  )[0];
  const replacementKg = schedule.yieldKgHa ? Math.min(schedule.weeklyKg, Math.floor(pengganti.landHa * schedule.yieldKgHa)) : schedule.weeklyKg;
  schedule.items.push({
    slotId: schedule.id + "-" + (schedule.items.length + 1),
    farmerId: pengganti.id,
    plantWeek: item.plantWeek,
    plantDate: item.plantDate,
    harvestDate: item.harvestDate,
    kg: replacementKg,
    status: "menunggu",
  });
  schedule.status = "menunggu";
  logTool(
    state,
    "susun_jadwal_tanam",
    `${namaPetani(state, farmerId)} menolak slot tanam minggu ${item.plantWeek} (${schedule.id})`,
    `hitung ulang revisi ${schedule.revision}: slot dialihkan ke ${pengganti.name}, panen tetap ${item.harvestDate}`,
  );
  notify(state, [
    {
      accountId: akunPetani(pengganti.id),
      text: `Slot tanam ${label} minggu ke-${item.plantWeek} (${schedule.id} revisi ${schedule.revision}) dialihkan ke Anda, target panen ${replacementKg} kg pada ${item.harvestDate}. Mohon persetujuan di Gerbang 1.`,
    },
    {
      accountId: ketuaAcc,
      text: `${namaPetani(state, farmerId)} menolak jadwal ${schedule.id}; slot dialihkan ke ${pengganti.name}.`,
    },
  ]);
  return schedule;
}

// ---------------------------------------------------------------------------
// Data awal demo: pesanan 200 kg cabai (Gerbang 2) + jadwal tanam (Gerbang 1)
// ---------------------------------------------------------------------------
export function seedInitialFlows(state: AppState) {

  createOrder(
    state,
    {
      items: [{ commodity: "cabai-rawit", totalKg: 200, pricePerKg: 38000 }],
      deliveryDate: jakartaDate(7),
    },
    [
      { farmerId: "slamet", commodity: "cabai-rawit", kg: 70 },
      { farmerId: "rina", commodity: "cabai-rawit", kg: 50 },
      { farmerId: "dedi", commodity: "cabai-rawit", kg: 45 },
      { farmerId: "sari", commodity: "cabai-rawit", kg: 35 },
    ],
  );
  const growth = COMMODITIES["cabai-rawit"].growthWeeks;
  const weather = ambilPrakiraanCuaca(growth + 6, "cabai-rawit");
  buildScheduleSync(state, { commodity: "cabai-rawit", weeklyKg: 100 }, { items: weather, source: "estimasi" });
}
