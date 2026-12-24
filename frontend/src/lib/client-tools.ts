// Utilitas hitung tampilan sisi klien untuk peta rute & pratinjau kontrak.
// Logika bisnis & otorisasi tetap berada di layanan backend (backend/src/).

import {
  COMMODITIES,
  getOrderItems,
  type BuyerLocation,
  type Commodity,
  type Farmer,
  type FarmerGroup,
  type Order,
  type Quota,
} from "./types";

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function getPriceForCommodity(
  order: Order,
  commodity: Commodity,
  quota?: Pick<Quota, "pricePerKg">,
): number {
  if (quota?.pricePerKg && quota.pricePerKg > 0) {
    return quota.pricePerKg;
  }
  const items = getOrderItems(order);
  const found = items.find((i) => i.commodity === commodity);
  return found?.proposedPricePerKg || found?.pricePerKg || order.proposedPricePerKg || order.pricePerKg;
}

export function hitungBagiHasil(quotas: Quota[], priceOrOrder: number | Order) {
  const perBaris = quotas
    .filter((q) => q.status !== "keluar" && q.kg > 0)
    .map((q) => {
      const unitPrice =
        typeof priceOrOrder === "number"
          ? priceOrOrder
          : getPriceForCommodity(priceOrOrder, q.commodity ?? priceOrOrder.commodity, q);
      return {
        farmerId: q.farmerId,
        commodity: q.commodity,
        kg: q.kg,
        pricePerKg: unitPrice,
        nilai: q.kg * unitPrice,
      };
    });

  const mapPetani = new Map<string, { farmerId: string; kg: number; nilai: number }>();
  for (const r of perBaris) {
    const prev = mapPetani.get(r.farmerId) ?? { farmerId: r.farmerId, kg: 0, nilai: 0 };
    prev.kg += r.kg;
    prev.nilai += r.nilai;
    mapPetani.set(r.farmerId, prev);
  }

  return {
    perBaris,
    perPetani: [...mapPetani.values()],
    totalKg: perBaris.reduce((s, p) => s + p.kg, 0),
    totalNilai: perBaris.reduce((s, p) => s + p.nilai, 0),
  };
}

export function buatKontrak(
  order: Order,
  buyer: BuyerLocation,
  farmers: Farmer[],
  groups: FarmerGroup[],
) {
  const items = getOrderItems(order);
  const bagiHasil = hitungBagiHasil(order.quotas, order);

  const ringkasanBahan = items
    .map((it) => {
      const itemRows = bagiHasil.perBaris.filter((r) => (r.commodity ?? order.commodity) === it.commodity);
      const activeKg = itemRows.reduce((s, r) => s + r.kg, 0);
      const activeNilai = itemRows.reduce((s, r) => s + r.nilai, 0);
      const hargaRata = activeKg > 0 ? Math.round(activeNilai / activeKg) : it.proposedPricePerKg || it.pricePerKg;
      return `${COMMODITIES[it.commodity].label} ${activeKg} kg @ Rp${hargaRata.toLocaleString("id-ID")}/kg`;
    })
    .join(", ");

  const baris = bagiHasil.perBaris.map((p) => {
    const f = farmers.find((x) => x.id === p.farmerId);
    const g = groups.find((x) => x.id === f?.groupId);
    const comLabel = p.commodity ? ` ${COMMODITIES[p.commodity].label}` : "";
    return `${f?.name ?? p.farmerId} (${g?.name ?? f?.village ?? "-"}): ${p.kg} kg${comLabel} @ Rp${p.pricePerKg.toLocaleString("id-ID")}`;
  });

  return {
    ringkasan:
      `Kesepakatan pasokan ${ringkasanBahan} antara ${buyer.name} dan kelompok tani. ` +
      `Rincian: ${baris.join("; ")}. Total ${bagiHasil.totalKg} kg senilai Rp${bagiHasil.totalNilai.toLocaleString("id-ID")}, kirim ${order.deliveryDate}.`,
    totalKg: bagiHasil.totalKg,
    totalNilai: bagiHasil.totalNilai,
  };
}
