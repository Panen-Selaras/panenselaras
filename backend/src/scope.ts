// Penyaringan data berbasis peran & kepemilikan (server-side RBAC).
// Memastikan data sensitif antar-akun (pembeli, ketua kelompok, dan tiap petani)
// benar-benar terpisah di API, bukan sekadar disembunyikan di tampilan.

import { availableFarmerStock, cariKelompokTerdekat, haversineKm, reservedFarmerStock } from "./tools";
import {
  COMMODITIES,
  COMMODITY_KEYS,
  createEmptyStock,
  isActiveQuota,
  type AppState,
  type BuyerLocation,
  type Commodity,
  type Farmer,
  type FarmerStockDetail,
  type Order,
  type PublicUser,
  type ScopedAppState,
} from "./types";

const ROAD_FACTOR = 1.35;
const BERANGKAT_MENIT = 7 * 60 + 22;
const KECEPATAN_KMH = 22;

function jamDariMenit(menit: number): string {
  const total = Math.round(menit);
  const j = Math.floor(total / 60);
  const m = total % 60;
  return `${String(j).padStart(2, "0")}.${String(m).padStart(2, "0")}`;
}

export function resolveUserGroupLabel(state: AppState, user: PublicUser): string {
  if (user.groupId) {
    const g = state.groups.find((x) => x.id === user.groupId);
    if (g) return g.name;
  }
  if (user.role === "pembeli") {
    const b = state.buyers.find((x) => x.id === user.buyerId) ?? state.buyer;
    return `Pembeli Mitra · ${b.name}`;
  }
  if (user.role === "juri") {
    return "Auditor Sistem · Semua Kelompok Desa";
  }
  return user.groupLabel ?? "PanenSelaras";
}

function computeFarmerPickupInfo(
  buyer: BuyerLocation,
  farmers: Farmer[],
  order: Order,
  farmerId: string,
): { myPickupOrder?: number; totalPickupStops?: number; myPickupTime?: string } {
  const perFarmerKg = new Map<string, number>();
  for (const q of order.quotas) {
    if (q.status === "keluar" || q.kg <= 0) continue;
    perFarmerKg.set(q.farmerId, (perFarmerKg.get(q.farmerId) ?? 0) + q.kg);
  }
  const kandidat = [...perFarmerKg.entries()].map(([fid, kg]) => {
    const f = farmers.find((x) => x.id === fid);
    return {
      farmerId: fid,
      kg,
      lat: f?.lat ?? -7.555,
      lng: f?.lng ?? 110.277,
    };
  });

  let kini: { lat: number; lng: number } = buyer;
  let menit = BERANGKAT_MENIT;
  const sisa = [...kandidat];
  let idx = 0;

  while (sisa.length > 0) {
    sisa.sort((a, b) => haversineKm(kini, a) - haversineKm(kini, b));
    const next = sisa.shift()!;
    const jarakKm = haversineKm(kini, next) * ROAD_FACTOR;
    menit += (jarakKm / KECEPATAN_KMH) * 60;
    idx += 1;
    if (next.farmerId === farmerId) {
      return {
        myPickupOrder: idx,
        totalPickupStops: kandidat.length,
        myPickupTime: jamDariMenit(menit),
      };
    }
    menit += 15 + 0.2 * next.kg;
    kini = next;
  }
  return { totalPickupStops: kandidat.length };
}

function buildGroupSummary(state: AppState, refBuyer: BuyerLocation) {
  const ranked = cariKelompokTerdekat(refBuyer, state.groups, state.farmers, "cabai-rawit", [], state.orders);
  return ranked.map((r) => {
    const stockByCommodity = createEmptyStock();
    for (const f of r.farmers) {
      for (const c of COMMODITY_KEYS) {
        stockByCommodity[c] += availableFarmerStock(f, c, state.orders);
      }
    }
    return {
      groupId: r.group.id,
      groupName: r.group.name,
      leaderName: r.group.leaderName,
      village: r.group.village,
      jarakKm: r.jarakKm,
      farmerCount: r.farmers.length,
      stockByCommodity,
    };
  });
}

export function scopeStateForUser(state: AppState, rawUser: PublicUser): ScopedAppState {
  const user: PublicUser = {
    ...rawUser,
    groupLabel: resolveUserGroupLabel(state, rawUser),
  };
  const allBuyers = state.buyers.length > 0 ? state.buyers : [state.buyer];

  if (user.role === "pembeli") {
    const myBuyer = allBuyers.find((b) => b.id === user.buyerId) ?? allBuyers[0];
    const myOrders = state.orders.filter((o) => o.buyerId === myBuyer.id);
    const mySchedules = state.schedules.filter((s) => s.buyerId === myBuyer.id);
    const activeFarmerIds = new Set<string>();
    for (const o of myOrders) {
      for (const q of o.quotas) activeFarmerIds.add(q.farmerId);
    }
    for (const s of mySchedules) {
      for (const i of s.items) activeFarmerIds.add(i.farmerId);
    }

    // Pembeli hanya melihat identitas titik jemput pada pesanannya (tanpa membocorkan stok pribadi petani lain)
    const maskedFarmers: Farmer[] = state.farmers
      .filter((f) => activeFarmerIds.has(f.id))
      .map((f) => ({
        ...f,
        tanaman: undefined,
        stock: createEmptyStock(),
      }));

    return {
      user,
      buyer: myBuyer,
      buyers: [myBuyer],
      groups: state.groups,
      farmers: maskedFarmers,
      orders: myOrders,
      schedules: mySchedules,
      notifications: state.notifications.filter((n) => n.accountId === user.id),
      logs: [],
      weatherSource: state.weatherSource,
      geminiActive: state.geminiActive,
      recipes: state.recipes.filter((r) => !r.buyerId || r.buyerId === myBuyer.id),
      groupSupplySummary: buildGroupSummary(state, myBuyer),
    };
  }

  if (user.role === "petani") {
    const myFarmer = state.farmers.find((f) => f.id === user.farmerId);
    const myOrdersRaw = myFarmer
      ? state.orders.filter(
          (o) =>
            o.status !== "gagal" &&
            o.status !== "menunggu-persetujuan-ketua" &&
            o.quotas.some((q) => q.farmerId === myFarmer.id),
        )
      : [];

    const farmerOrderMeta: NonNullable<ScopedAppState["farmerOrderMeta"]> = {};
    const scopedOrders: Order[] = myOrdersRaw.map((o) => {
      const orderBuyer = allBuyers.find((b) => b.id === o.buyerId) ?? allBuyers[0];
      const otherFarmers = new Set(
        o.quotas.filter((q) => q.farmerId !== user.farmerId && q.status !== "keluar" && q.kg > 0).map((q) => q.farmerId),
      );
      const pickup = myFarmer ? computeFarmerPickupInfo(orderBuyer, state.farmers, o, myFarmer.id) : {};
      const myGroupSub = myFarmer ? o.groupSubmissions?.[myFarmer.groupId] : undefined;
      const myGroupDeliveryStatus = myGroupSub?.deliveryStatus ?? o.deliveryStatus;

      farmerOrderMeta[o.id] = {
        buyerName: orderBuyer.name,
        buyerAddress: orderBuyer.address,
        otherFarmersCount: otherFarmers.size,
        myGroupDeliveryStatus,
        chairmanNegotiationNote: myGroupSub?.note,
        ...pickup,
      };
      return {
        ...o,
        groupSubmissions: undefined,
        // Hanya kirim kuota milik petani ini saja
        quotas: o.quotas.filter((q) => q.farmerId === user.farmerId),
      };
    });

    const mySchedules = myFarmer
      ? state.schedules
          .filter((s) => s.items.some((i) => i.farmerId === myFarmer.id))
          .map((s) => ({
            ...s,
            items: s.items.filter((i) => i.farmerId === myFarmer.id),
          }))
      : [];

    const usedBuyerIds = new Set(myOrdersRaw.map((o) => o.buyerId));
    const visibleBuyers = allBuyers.filter((b) => usedBuyerIds.has(b.id));
    const refBuyer = visibleBuyers[0] ?? allBuyers[0];

    const farmerStockDetails: FarmerStockDetail[] = myFarmer
      ? COMMODITY_KEYS.map((c) => {
          const totalStockKg = myFarmer.stock[c] ?? 0;
          const reservedKg = reservedFarmerStock(myFarmer.id, c, state.orders);
          const availableKg = myFarmer.readyForHarvest === false ? 0 : Math.max(0, totalStockKg - reservedKg);
          return {
            commodity: c,
            label: COMMODITIES[c].label,
            category: COMMODITIES[c].category,
            totalStockKg,
            reservedKg,
            availableKg,
          };
        })
      : [];

    return {
      user,
      buyer: refBuyer,
      buyers: visibleBuyers.length > 0 ? visibleBuyers : [refBuyer],
      groups: state.groups.filter((g) => g.id === user.groupId),
      farmers: myFarmer ? [myFarmer] : [],
      orders: scopedOrders,
      schedules: mySchedules,
      notifications: state.notifications.filter((n) => n.accountId === user.id),
      logs: [],
      weatherSource: state.weatherSource,
      geminiActive: state.geminiActive,
      groupSupplySummary: myFarmer ? buildGroupSummary(state, refBuyer).filter((g) => g.groupId === myFarmer.groupId) : [],
      farmerOrderMeta,
      farmerStockDetails,
    };
  }

  if (user.role === "ketua") {
    // Isolasi ketat: Ketua hanya melihat anggota, kuota, item, jadwal, dan pengajuan harga kelompok desanya sendiri.
    const ownGroup = state.groups.find((g) => g.id === user.groupId);
    const groupName = ownGroup?.name ?? "kelompok Anda";
    const ownFarmers = state.farmers.filter((f) => f.groupId === user.groupId);
    const groupFarmerIds = new Set(ownFarmers.map((f) => f.id));
    // Kuota lama tetap ada di riwayat pusat, tetapi bukan tugas kelompok setelah dialihkan.
    const ownsActiveQuota = (q: Order["quotas"][number]) =>
      groupFarmerIds.has(q.farmerId) && isActiveQuota(q);
    const groupOrdersRaw = state.orders.filter(
      o => o.status !== "gagal" && o.quotas.some(ownsActiveQuota),
    );

    const scopedOrders: Order[] = groupOrdersRaw.map((o) => {
      const activeOwnQuotas = o.quotas.filter(ownsActiveQuota);
      const ownSubmission = user.groupId ? o.groupSubmissions?.[user.groupId] : undefined;

      // Bangun ringkasan item & total kg khusus porsi anggota kelompok ini saja
      const ownCommodities: Commodity[] = [];
      for (const q of activeOwnQuotas) {
        const c = q.commodity ?? o.commodity;
        if (!ownCommodities.includes(c)) ownCommodities.push(c);
      }
      const origItems = Array.isArray(o.items) && o.items.length > 0 ? o.items : [];
      const scopedItems = ownCommodities.map((com) => {
        const orig = origItems.find((it) => it.commodity === com);
        const activeComQuotas = activeOwnQuotas.filter((q) => (q.commodity ?? o.commodity) === com);
        const comKg = activeComQuotas.reduce((s, q) => s + q.kg, 0);
        const comValue = activeComQuotas.reduce(
          (s, q) => s + q.kg * (q.pricePerKg ?? orig?.proposedPricePerKg ?? orig?.pricePerKg ?? o.pricePerKg),
          0,
        );
        const subPrice = ownSubmission?.itemPrices?.[com];
        const avgProposed =
          comKg > 0
            ? Math.round(comValue / comKg)
            : subPrice ?? orig?.proposedPricePerKg ?? orig?.pricePerKg ?? o.proposedPricePerKg;
        return {
          commodity: com,
          totalKg: comKg,
          pricePerKg: orig?.pricePerKg ?? avgProposed,
          proposedPricePerKg: avgProposed,
          farmerApprovedPricePerKg: orig?.farmerApprovedPricePerKg,
        };
      });

      const scopedTotalKg = scopedItems.reduce((s, it) => s + it.totalKg, 0);
      const scopedInitialVal = scopedItems.reduce((s, it) => s + it.totalKg * it.pricePerKg, 0);
      const scopedProposedVal = scopedItems.reduce((s, it) => s + it.totalKg * it.proposedPricePerKg, 0);
      const scopedPrice = scopedTotalKg > 0 ? Math.round(scopedInitialVal / scopedTotalKg) : o.pricePerKg;
      const scopedProposedPrice =
        scopedTotalKg > 0 ? Math.round(scopedProposedVal / scopedTotalKg) : o.proposedPricePerKg;

      const scopedSummary =
        o.status === "menunggu-persetujuan-ketua"
          ? `Pesanan baru masuk untuk ${groupName} (${scopedTotalKg.toLocaleString("id-ID")} kg). Setujui pesanan terlebih dahulu sebelum diteruskan ke anggota petani.`
          : o.status === "menunggu-kuota"
            ? `Kuota anggota ${groupName} sebesar ${scopedTotalKg.toLocaleString("id-ID")} kg sedang menunggu tanggapan petani.`
            : o.status === "menunggu-ketua"
              ? `Seluruh anggota ${groupName} menyetujui total ${scopedTotalKg.toLocaleString("id-ID")} kg. Ketua dapat meninjau atau menego harga sebelum diajukan ke pembeli.`
              : o.status === "menunggu-kontrak"
                ? `Penawaran harga ${groupName} (${scopedTotalKg.toLocaleString("id-ID")} kg) sedang ditinjau pembeli.`
                : o.status === "kontrak-terbit"
                  ? `Kontrak ${o.contractNo ?? ""} aktif untuk pasokan ${scopedTotalKg.toLocaleString("id-ID")} kg dari anggota ${groupName}.`
                  : o.status === "menunggu-konfirmasi-pembeli"
                    ? `Pasokan anggota ${groupName} terkumpul ${scopedTotalKg.toLocaleString("id-ID")} kg dan menunggu konfirmasi pembeli.`
                    : `Pesanan ini tidak dilanjutkan untuk ${groupName}.`;

      return {
        ...o,
        commodity: scopedItems[0]?.commodity ?? o.commodity,
        items: scopedItems,
        totalKg: scopedTotalKg,
        originalTotalKg: undefined,
        shortfallKg: undefined,
        pricePerKg: scopedPrice,
        proposedPricePerKg: scopedProposedPrice,
        usedBackupGroup: false,
        quotas: activeOwnQuotas,
        groupSubmissions: ownSubmission && user.groupId ? { [user.groupId]: ownSubmission } : undefined,
        chairmanNote: ownSubmission?.note,
        chairmanConfirmedAt: ownSubmission?.submittedAt,
        deliveryStatus: o.deliveryStatus === "diterima" ? "diterima" : ownSubmission?.deliveryStatus ?? "belum",
        aiSummary: scopedSummary,
      };
    });

    const groupSchedules = state.schedules
      .map((s) => ({
        ...s,
        items: s.items.filter((i) => groupFarmerIds.has(i.farmerId)),
      }))
      .filter((s) => s.items.length > 0);

    const usedBuyerIds = new Set<string>([
      ...groupOrdersRaw.map((o) => o.buyerId),
      ...groupSchedules.map((s) => s.buyerId),
    ]);
    const visibleBuyers = allBuyers.filter((b) => usedBuyerIds.has(b.id));
    const refBuyer = visibleBuyers[0] ?? allBuyers[0];

    return {
      user,
      buyer: refBuyer,
      buyers: visibleBuyers.length > 0 ? visibleBuyers : [refBuyer],
      groups: state.groups.filter((g) => g.id === user.groupId),
      farmers: ownFarmers,
      orders: scopedOrders,
      schedules: groupSchedules,
      notifications: state.notifications.filter((n) => n.accountId === user.id),
      logs: [],
      weatherSource: state.weatherSource,
      geminiActive: state.geminiActive,
      groupSupplySummary: buildGroupSummary(state, refBuyer).filter((g) => g.groupId === user.groupId),
    };
  }

  // Juri: tampilan audit lengkap (tetap tanpa passwordHash karena state.users tidak dikirim)
  const refBuyer = allBuyers[0];
  return {
    user,
    buyer: refBuyer,
    buyers: allBuyers,
    groups: state.groups,
    farmers: state.farmers,
    orders: state.orders,
    schedules: state.schedules,
    notifications: state.notifications,
    logs: state.logs,
    weatherSource: state.weatherSource,
    geminiActive: state.geminiActive,
    groupSupplySummary: buildGroupSummary(state, refBuyer),
  };
}
