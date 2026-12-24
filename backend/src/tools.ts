// Tool agent PanenSelaras sebagai fungsi murni & adaptor API eksternal aman.
//
// Prinsip desain:
// 1. Semua angka (jarak, kuota, bagi hasil, rute, jadwal) dihitung secara
//    deterministik di sini — model bahasa hanya memilih tool dan merangkum alasan.
// 2. Cuaca memakai API terbuka Open-Meteo (real-time 14 hari untuk Magelang)
//    dengan fallback deterministik bila offline/timeout.

import {
  COMMODITIES,
  getOrderItems,
  type BuyerLocation,
  type Commodity,
  type Farmer,
  type FarmerGroup,
  type Order,
  type Quota,
  type ScheduleItem,
  type WeatherWeek,
} from "./types";

/** Hitung jarak geografis nyata (km) antara dua koordinat (rumus Haversine). */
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

/** PRNG deterministik sederhana (mulberry32) dari string kunci. */
function seededRandom(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Konversi kode WMO Open-Meteo + curah hujan harian menjadi 4 kategori UI. */
function mapWmoToCondition(wmo: number, rainMm: number): WeatherWeek["condition"] {
  if (wmo >= 95 || rainMm >= 40) return "hujan-lebat";
  if (wmo >= 51 || rainMm >= 8) return "hujan-ringan";
  if (wmo >= 2) return "berawan";
  return "cerah";
}

// ---------------------------------------------------------------------------
// 1. ambil_prakiraan_cuaca — versi sinkron (cadangan) & async (Open-Meteo).
// ---------------------------------------------------------------------------
export function ambilPrakiraanCuaca(weeks: number, seedKey: string): WeatherWeek[] {
  const rnd = seededRandom("cuaca:" + seedKey);
  const conditions: WeatherWeek["condition"][] = [
    "cerah",
    "berawan",
    "cerah",
    "hujan-ringan",
    "berawan",
    "hujan-lebat",
  ];
  return Array.from({ length: weeks }, (_, i) => {
    const condition = conditions[Math.floor(rnd() * conditions.length)];
    const rainMm =
      condition === "cerah"
        ? Math.floor(rnd() * 5)
        : condition === "berawan"
          ? 5 + Math.floor(rnd() * 15)
          : condition === "hujan-ringan"
            ? 20 + Math.floor(rnd() * 30)
            : 60 + Math.floor(rnd() * 60);
    return {
      week: i + 1,
      condition,
      rainMm,
      tempC: 26 + Math.floor(rnd() * 6),
      source: "estimasi",
    };
  });
}

export async function ambilPrakiraanCuacaLive(
  lat: number,
  lng: number,
  weeks: number,
  seedKey: string,
): Promise<{ items: WeatherWeek[]; source: "open-meteo" | "estimasi" }> {
  const fallback = ambilPrakiraanCuaca(weeks, seedKey);
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3200);
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
      `&daily=weather_code,precipitation_sum,temperature_2m_max&timezone=Asia%2FJakarta&forecast_days=14`;
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    clearTimeout(timer);
    if (!res.ok) return { items: fallback, source: "estimasi" };
    const json = (await res.json()) as {
      daily?: {
        weather_code?: (number | null)[];
        precipitation_sum?: (number | null)[];
        temperature_2m_max?: (number | null)[];
      };
    };
    const codes = json.daily?.weather_code ?? [];
    const rains = json.daily?.precipitation_sum ?? [];
    const temps = json.daily?.temperature_2m_max ?? [];
    const complete = (start:number) => [codes,rains,temps].every(arr=>
      arr.length>=start+7 && arr.slice(start,start+7).every(v=>Number.isFinite(v)));
    if (!complete(0)) return { items: fallback, source: "estimasi" };

    const summarizeSlice = (start: number, end: number, weekNo: number): WeatherWeek => {
      let maxCode = 0;
      let totalRain = 0;
      let tempSum = 0;
      let count = 0;
      for (let i = start; i < end && i < codes.length; i++) {
        const c = codes[i];
        const r = rains[i];
        const t = temps[i];
        if (typeof c === "number" && c > maxCode) maxCode = c;
        if (typeof r === "number") totalRain += r;
        if (typeof t === "number") {
          tempSum += t;
          count++;
        }
      }
      const rainRounded = Math.round(totalRain);
      return {
        week: weekNo,
        condition: mapWmoToCondition(maxCode, rainRounded),
        rainMm: rainRounded,
        tempC: count > 0 ? Math.round(tempSum / count) : 29,
        source: "open-meteo",
      };
    };

    const out = [...fallback];
    out[0] = summarizeSlice(0, 7, 1);
    if (out.length > 1 && complete(7)) {
      out[1] = summarizeSlice(7, 14, 2);
    }
    return { items: out, source: "open-meteo" };
  } catch {
    return { items: fallback, source: "estimasi" };
  }
}

// ---------------------------------------------------------------------------
// 2. baca_permintaan_pembeli — normalisasi & ringkasan permintaan pembeli.
// ---------------------------------------------------------------------------
export interface PermintaanPembeli {
  items: { commodity: Commodity; totalKg: number; pricePerKg: number; subtotal: number }[];
  totalKg: number;
  deliveryDate: string;
  totalNilai: number;
}

export function bacaPermintaanPembeli(input: {
  items: { commodity: Commodity; totalKg: number; pricePerKg: number }[];
  deliveryDate: string;
}): PermintaanPembeli {
  const items = input.items.map((it) => ({
    ...it,
    subtotal: it.totalKg * it.pricePerKg,
  }));
  return {
    items,
    totalKg: items.reduce((s, it) => s + it.totalKg, 0),
    deliveryDate: input.deliveryDate,
    totalNilai: items.reduce((s, it) => s + it.subtotal, 0),
  };
}

// ---------------------------------------------------------------------------
// 3. cari_kelompok_terdekat — urutkan kelompok tani berdasarkan jarak dari
//    lokasi usaha catering/pembeli + ketersediaan stok komoditas.
// ---------------------------------------------------------------------------
export interface KandidatKelompok {
  group: FarmerGroup;
  jarakKm: number;
  totalStokKg: number;
  farmers: Farmer[];
}

/** Hitung stok yang sedang terkunci di pesanan aktif lain untuk satu petani & komoditas. */
export function reservedFarmerStock(
  farmerId: string,
  commodity: Commodity,
  orders: Order[],
  excludeOrderId?: string,
): number {
  let reserved = 0;
  for (const o of orders) {
    if (o.id === excludeOrderId) continue;
    if (o.status === "gagal" || o.deliveryStatus === "diterima") continue;
    for (const q of o.quotas) {
      if (q.farmerId !== farmerId) continue;
      if ((q.commodity ?? o.commodity) !== commodity) continue;
      if (q.status !== "keluar" && q.kg > 0) {
        reserved += q.kg;
      }
    }
  }
  return reserved;
}

/**
 * Hitung stok siap pesan yang benar-benar tersedia untuk satu petani & komoditas
 * setelah dikurangi kuota yang masih terkunci pada pesanan aktif lain.
 */
export function availableFarmerStock(
  farmer: Farmer,
  commodity: Commodity,
  orders: Order[],
  excludeOrderId?: string,
): number {
  if (farmer.readyForHarvest === false) return 0;
  const raw = farmer.stock[commodity] ?? 0;
  const reserved = reservedFarmerStock(farmer.id, commodity, orders, excludeOrderId);
  return Math.max(0, raw - reserved);
}

export function cariKelompokTerdekat(
  buyer: BuyerLocation,
  groups: FarmerGroup[],
  farmers: Farmer[],
  commodity: Commodity,
  excludeGroupIds: string[] = [],
  orders: Order[] = [],
): KandidatKelompok[] {
  const excluded = new Set(excludeGroupIds);
  return groups
    .filter((g) => !excluded.has(g.id))
    .map((group) => {
      const anggota = farmers.filter((f) => f.groupId === group.id);
      const totalStokKg = anggota.reduce(
        (s, f) => s + availableFarmerStock(f, commodity, orders),
        0,
      );
      return {
        group,
        jarakKm: Math.round(haversineKm(buyer, group) * 10) / 10,
        totalStokKg,
        farmers: anggota,
      };
    })
    .sort((a, b) => a.jarakKm - b.jarakKm);
}

// ---------------------------------------------------------------------------
// 4. cek_stok_petani — stok siap panen tiap petani untuk satu komoditas.
// ---------------------------------------------------------------------------
export function cekStokPetani(farmers: Farmer[], commodity: Commodity, orders: Order[] = []) {
  const perPetani = farmers.map((f) => ({
    farmerId: f.id,
    groupId: f.groupId,
    name: f.name,
    stokKg: availableFarmerStock(f, commodity, orders),
  }));
  return {
    perPetani,
    totalStokKg: perPetani.reduce((s, p) => s + p.stokKg, 0),
  };
}

/**
 * Pecah `totalKg` ke petani berbatas kapasitas masing-masing:
 * - mode "proporsional": sebanding dengan kapasitas/stok petani (pembagian awal).
 * - mode "rata": dibagi rata ke petani yang tersedia hingga kapasitas penuh.
 */
export function pecahKuota(
  totalKg: number,
  capacities: { farmerId: string; cap: number }[],
  mode: "proporsional" | "rata" = "proporsional",
): { farmerId: string; kg: number }[] {
  const result = new Map<string, number>(capacities.map((c) => [c.farmerId, 0]));
  let remaining = totalKg;
  let active = capacities.filter((c) => c.cap > 0);

  if (mode === "rata") {
    while (remaining > 0 && active.length > 0) {
      let moved = false;
      for (const c of active) {
        if (remaining === 0) break;
        const cur = result.get(c.farmerId) ?? 0;
        if (cur < c.cap) {
          result.set(c.farmerId, cur + 1);
          remaining--;
          moved = true;
        }
      }
      if (!moved) break;
      active = capacities.filter((c) => (result.get(c.farmerId) ?? 0) < c.cap);
    }
    return capacities.map((c) => ({ farmerId: c.farmerId, kg: result.get(c.farmerId) ?? 0 }));
  }

  while (remaining > 0 && active.length > 0) {
    const totalCap = active.reduce((s, c) => s + (c.cap - (result.get(c.farmerId) ?? 0)), 0);
    if (totalCap <= 0) break;
    const shares = active.map((c) => {
      const room = c.cap - (result.get(c.farmerId) ?? 0);
      const exact = (remaining * room) / totalCap;
      return { farmerId: c.farmerId, room, floor: Math.min(room, Math.floor(exact)), frac: exact % 1 };
    });
    let assigned = 0;
    for (const s of shares) {
      result.set(s.farmerId, (result.get(s.farmerId) ?? 0) + s.floor);
      assigned += s.floor;
    }
    let leftover = remaining - assigned;
    const sorted = [...shares].sort((a, b) => b.frac - a.frac);
    let progressed = assigned > 0;
    while (leftover > 0) {
      let moved = false;
      for (const s of sorted) {
        if (leftover === 0) break;
        const cur = result.get(s.farmerId) ?? 0;
        if (cur < capacities.find((c) => c.farmerId === s.farmerId)!.cap) {
          result.set(s.farmerId, cur + 1);
          leftover--;
          moved = true;
          progressed = true;
        }
      }
      if (!moved) break;
    }
    remaining = leftover;
    active = capacities.filter((c) => (result.get(c.farmerId) ?? 0) < c.cap);
    if (!progressed) break;
  }

  return capacities.map((c) => ({ farmerId: c.farmerId, kg: result.get(c.farmerId) ?? 0 }));
}

// ---------------------------------------------------------------------------
// 5. susun_jadwal_tanam — jadwal tanam berselang antarpetani.
// ---------------------------------------------------------------------------
export function susunJadwalTanam(input: {
  farmers: Farmer[];
  commodity: Commodity;
  weeklyKg: number;
  weather: WeatherWeek[];
  startDate: Date;
}): ScheduleItem[] {
  const growth = COMMODITIES[input.commodity].growthWeeks;
  const usedWeeks = new Set<number>();

  return input.farmers.map((farmer, i) => {
    let plantWeek = i + 1;
    const isHeavyRain = (w: number) =>
      input.weather[w - 1]?.condition === "hujan-lebat";
    while (usedWeeks.has(plantWeek) || (input.weather[plantWeek-1]?.source === "open-meteo" && isHeavyRain(plantWeek))) plantWeek++;
    usedWeeks.add(plantWeek);

    const plant = new Date(input.startDate);
    plant.setDate(plant.getDate() + (plantWeek - 1) * 7);
    const harvest = new Date(plant);
    harvest.setDate(harvest.getDate() + growth * 7);

    return {
      farmerId: farmer.id,
      plantWeek,
      plantDate: plant.toISOString().slice(0, 10),
      harvestDate: harvest.toISOString().slice(0, 10),
      kg: input.weeklyKg,
      status: "menunggu" as const,
    };
  });
}

// ---------------------------------------------------------------------------
// 6. hitung_rute — urutan penjemputan (menggabungkan semua bahan di titik petani).
// ---------------------------------------------------------------------------
export interface RuteJemput {
  urutan: { farmerId: string; name: string; kg: number; jarakKm: number }[];
  totalJarakKm: number;
}

const ROAD_FACTOR = 1.35;

export function hitungRute(
  buyer: BuyerLocation,
  farmers: Farmer[],
  quotas: Quota[],
): RuteJemput {
  const perFarmerKg = new Map<string, number>();
  for (const q of quotas) {
    if (q.status === "keluar" || q.kg <= 0) continue;
    perFarmerKg.set(q.farmerId, (perFarmerKg.get(q.farmerId) ?? 0) + q.kg);
  }
  const titik = [...perFarmerKg.entries()]
    .map(([farmerId, kg]) => ({ farmerId, kg, farmer: farmers.find((f) => f.id === farmerId)! }))
    .filter((t) => t.farmer);

  const urutan: RuteJemput["urutan"] = [];
  let current: { lat: number; lng: number } = buyer;
  let total = 0;
  const sisa = [...titik];
  while (sisa.length > 0) {
    sisa.sort((a, b) => haversineKm(current, a.farmer) - haversineKm(current, b.farmer));
    const next = sisa.shift()!;
    const d = haversineKm(current, next.farmer) * ROAD_FACTOR;
    total += d;
    urutan.push({
      farmerId: next.farmer.id,
      name: next.farmer.name,
      kg: next.kg,
      jarakKm: Math.round(d * 10) / 10,
    });
    current = next.farmer;
  }
  if (titik.length > 0) {
    total += haversineKm(current, buyer) * ROAD_FACTOR;
  }
  return { urutan, totalJarakKm: Math.round(total * 10) / 10 };
}

// ---------------------------------------------------------------------------
// 7. hitung_bagi_hasil — mendukung satu maupun banyak komoditas & harga per kuota/kelompok.
// ---------------------------------------------------------------------------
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

  // Agregat per petani untuk ringkasan cepat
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

// ---------------------------------------------------------------------------
// 8. buat_kontrak — draf kontrak / laporan persetujuan untuk Gerbang 3.
// ---------------------------------------------------------------------------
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

// ---------------------------------------------------------------------------
// 9. kirim_notifikasi — membangun payload notifikasi per akun.
// ---------------------------------------------------------------------------
export function kirimNotifikasi(pesan: { accountId: string; text: string }[]) {
  return pesan.map((p) => ({ ...p }));
}
