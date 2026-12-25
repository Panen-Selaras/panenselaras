// Menyusun kartu keputusan untuk tampilan HP dari data portal. Tanpa React, supaya bisa diuji langsung.

import { getPriceForCommodity, hitungBagiHasil } from "./client-tools";
import {
  COMMODITIES,
  formatRupiah,
  getOrderItems,
  type Commodity,
  type Order,
  type Quota,
  type Schedule,
  type ScopedAppState,
} from "./types";

interface Dasar {
  id: string;
  /** Sidik isi keputusan. Bila berubah, kartu yang sedang dibuka sudah tidak berlaku. */
  isi: string;
  tanya: string;
  konteks: string;
  bahan: Commodity[];
  dibuat: string;
  batas?: string;
  orderId?: string;
}
interface Giliran {
  scheduleId: string;
  slotId?: string;
  revision: number;
  commodity: Commodity;
  kg: number;
}
export interface HargaBahan {
  commodity: Commodity;
  kg: number;
  awal: number;
  /** Harga yang sudah disetujui petani; bila diubah, mereka diminta setuju lagi. */
  petani: number[];
  harapan?: number;
}
export interface UsulanHarga {
  kelompok: string;
  commodity: Commodity;
  harga: number;
  catatan?: string;
}

export type KartuKuota = Dasar & {
  jenis: "kuota";
  orderId: string;
  commodity: Commodity;
  kg: number;
  harga: number;
  hargaCatering?: number;
  tambahanKg: number;
  catatan: string[];
};
export type KartuGiliran = Dasar & Giliran & { jenis: "giliran"; tanam: string; panen: string };
export type KartuPanen = Dasar & Giliran & { jenis: "panen" };
export type KartuTerima = Dasar & { jenis: "terima"; orderId: string; nilai: number; rincian: string[] };
export type KartuHarga = Dasar & { jenis: "harga"; orderId: string; harga: HargaBahan[]; catatanKetua?: string; catatanCatering?: string };
export type KartuSahkan = Dasar & { jenis: "sahkan"; scheduleId: string; revision: number; rincian: string[] };
export type KartuJemput = Dasar & { jenis: "jemput"; orderId: string; rincian: string[] };
export type KartuBerangkat = Dasar & { jenis: "berangkat"; orderId: string; rincian: string[] };
export type KartuKurang = Dasar & { jenis: "kurang"; orderId: string; ada: number; nilai: number };
export type KartuNego = Dasar & { jenis: "nego"; orderId: string; usulan: UsulanHarga[]; harga: HargaBahan[] };
export type KartuKontrak = Dasar & { jenis: "kontrak"; orderId: string; harga: HargaBahan[]; rincian: { nama: string; harga: string }[]; catatan?: string };
export type KartuSampai = Dasar & { jenis: "sampai"; orderId: string; rincian: string[] };
export type Kartu =
  | KartuKuota
  | KartuGiliran
  | KartuPanen
  | KartuTerima
  | KartuHarga
  | KartuSahkan
  | KartuJemput
  | KartuBerangkat
  | KartuKurang
  | KartuNego
  | KartuKontrak
  | KartuSampai;

/** Nama sehari-hari untuk judul besar. */
export const PENDEK: Record<Commodity, string> = {
  "cabai-rawit": "cabai",
  "bawang-merah": "bawang",
  tomat: "tomat",
  wortel: "wortel",
  kentang: "kentang",
  kangkung: "kangkung",
  bayam: "bayam",
  "sawi-hijau": "sawi",
  buncis: "buncis",
  "jagung-manis": "jagung",
};
export const besar = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const kgTeks = (n: number) => `${n.toLocaleString("id-ID")} kg`;
export const tanggalPanjang = (iso: string) =>
  new Date(iso.slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long" });
const hariIniWib = (kini: Date) => new Date(kini.getTime() + 7 * 3600000).toISOString().slice(0, 10);
const aktif = (q: Quota) => q.status !== "keluar" && q.kg > 0;
const unik = <T>(isi: T[]) => [...new Set(isi)];

/** "60 kg bayam" atau "180 kg, 2 bahan". */
export function namaPesanan(order: Order): string {
  const items = getOrderItems(order);
  const total = kgTeks(items.reduce((s, i) => s + i.totalKg, 0));
  return items.length === 1 ? `${total} ${PENDEK[items[0].commodity]}` : `${total}, ${items.length} bahan`;
}

/** Jumlah dan harga rata-rata tiap bahan menurut kuota yang masih berlaku. */
export function rincianHarga(order: Order): { nama: string; harga: string }[] {
  const baris = hitungBagiHasil(order.quotas, order).perBaris;
  return getOrderItems(order).map((i) => {
    const milik = baris.filter((b) => (b.commodity ?? order.commodity) === i.commodity);
    const kg = milik.reduce((s, b) => s + b.kg, 0);
    const rata = kg ? Math.round(milik.reduce((s, b) => s + b.nilai, 0) / kg) : i.proposedPricePerKg || i.pricePerKg;
    return { nama: `${COMMODITIES[i.commodity].label} ${kgTeks(kg || i.totalKg)}`, harga: `${formatRupiah(rata)}/kg` };
  });
}

const daftarBahan = (order: Order) =>
  getOrderItems(order).map((i) => `${COMMODITIES[i.commodity].label} ${kgTeks(i.totalKg)}`);

/** Harga awal per bahan saat catering menawar. */
export function hargaCatering(order: Order): HargaBahan[] {
  return getOrderItems(order).map((i) => ({
    commodity: i.commodity,
    kg: i.totalKg,
    awal: order.buyerExpectedPrices?.[i.commodity] ?? (i.proposedPricePerKg || i.pricePerKg),
    petani: [],
  }));
}

/** Harga awal per bahan saat ketua menentukan harga, dimulai dari kesepakatan petani. */
export function hargaKetua(order: Order, groupId?: string): HargaBahan[] {
  const sub = groupId ? order.groupSubmissions?.[groupId] : undefined;
  const kuota = order.quotas.filter(aktif);
  return unik(kuota.map((q) => q.commodity ?? order.commodity)).map((commodity) => {
    const baris = kuota.filter((q) => (q.commodity ?? order.commodity) === commodity);
    const petani = unik(baris.map((q) => getPriceForCommodity(order, commodity, q)));
    return {
      commodity,
      kg: baris.reduce((s, q) => s + q.kg, 0),
      awal: sub?.itemPrices?.[commodity] ?? petani[0],
      petani,
      harapan: order.buyerExpectedPrices?.[commodity],
    };
  });
}

function kartuPetani(s: ScopedAppState, kini: Date): Kartu[] {
  const kuota = s.orders
    .filter((o) => o.status === "menunggu-kuota")
    .flatMap((o) =>
      o.quotas
        .filter((q) => q.status === "menunggu" && q.kg > 0)
        .map((q): KartuKuota => {
          const commodity = q.commodity ?? o.commodity;
          const harga = getPriceForCommodity(o, commodity, q);
          const hargaCatering = o.buyerExpectedPrices?.[commodity] ?? o.buyerExpectedPricePerKg ?? undefined;
          const meta = s.farmerOrderMeta?.[o.id];
          const tambahanKg = q.addedKg ?? 0;
          const catatan: string[] = [];
          if (tambahanKg) catatan.push(`Termasuk ${kgTeks(tambahanKg)} tambahan dari petani lain`);
          if (meta?.chairmanNegotiationNote) catatan.push(`Pesan ketua: ${meta.chairmanNegotiationNote}`);
          if (hargaCatering && o.buyerFeedback) catatan.push(`Pesan catering: ${o.buyerFeedback}`);
          return {
            jenis: "kuota",
            id: `kuota:${o.id}:${commodity}`,
            isi: JSON.stringify([q.kg, harga, hargaCatering]),
            tanya: `Sanggup berapa ${PENDEK[commodity]}?`,
            konteks: `${meta?.buyerName ?? "Pesanan catering"}, kirim ${tanggalPanjang(o.deliveryDate)}`,
            bahan: [commodity],
            dibuat: o.createdAt,
            batas: q.deadlineAt ?? o.quotaDeadlineAt,
            orderId: o.id,
            commodity,
            kg: q.kg,
            harga,
            hargaCatering: hargaCatering && hargaCatering > 0 ? hargaCatering : undefined,
            tambahanKg,
            catatan,
          };
        }),
    );
  const giliran = s.schedules.flatMap((j) =>
    j.items.flatMap((g): Kartu[] => {
      const nama = PENDEK[j.commodity];
      const dasar = {
        isi: JSON.stringify([j.revision, g.kg, g.plantDate, g.harvestDate]),
        bahan: [j.commodity],
        dibuat: j.createdAt,
        scheduleId: j.id,
        slotId: g.slotId,
        revision: j.revision,
        commodity: j.commodity,
        kg: g.kg,
      };
      if (g.status === "menunggu") {
        return [{
          ...dasar,
          jenis: "giliran",
          id: `giliran:${j.id}:${g.slotId ?? g.plantWeek}`,
          tanya: `Tanam ${nama} ${tanggalPanjang(g.plantDate)}?`,
          konteks: "Giliran tanam Anda",
          tanam: g.plantDate,
          panen: g.harvestDate,
        }];
      }
      if (g.status === "disetujui" && j.chairApprovedAt && !g.harvestedAt && g.harvestDate <= hariIniWib(kini)) {
        return [{
          ...dasar,
          jenis: "panen",
          id: `panen:${j.id}:${g.slotId ?? g.plantWeek}`,
          tanya: "Dapat berapa kilo?",
          konteks: `Panen ${nama}, rencana ${kgTeks(g.kg)}`,
        }];
      }
      return [];
    }),
  );
  return [...kuota, ...giliran];
}

function kartuKetua(s: ScopedAppState): Kartu[] {
  const groupId = s.user.groupId;
  const pesanan = s.orders.flatMap((o): Kartu[] => {
    const sub = groupId ? o.groupSubmissions?.[groupId] : undefined;
    const pembeli = s.buyers.find((b) => b.id === o.buyerId)?.name ?? s.buyer.name;
    const dasar = {
      bahan: getOrderItems(o).map((i) => i.commodity),
      dibuat: o.createdAt,
      orderId: o.id,
      konteks: `${pembeli}, kirim ${tanggalPanjang(o.deliveryDate)}`,
      rincian: daftarBahan(o),
    };
    if (o.status === "menunggu-persetujuan-ketua" && !sub?.orderAccepted) {
      const items = getOrderItems(o);
      return [{
        ...dasar,
        jenis: "terima",
        id: `terima:${o.id}`,
        isi: JSON.stringify(items.map((i) => [i.commodity, i.totalKg, i.pricePerKg])),
        tanya: `Terima ${namaPesanan(o)}?`,
        batas: o.chairDeadlineAt,
        nilai: items.reduce((n, i) => n + i.totalKg * i.pricePerKg, 0),
        rincian: items.map((i) => `${COMMODITIES[i.commodity].label} ${kgTeks(i.totalKg)}, ${formatRupiah(i.pricePerKg)}/kg`),
      }];
    }
    if (o.status === "menunggu-ketua" && sub?.status !== "diajukan" && !sub?.negotiationPendingBuyer) {
      const harga = hargaKetua(o, groupId);
      if (!harga.length) return [];
      return [{
        ...dasar,
        jenis: "harga",
        id: `harga:${o.id}`,
        isi: JSON.stringify(harga),
        tanya: harga.length === 1 ? `${besar(PENDEK[harga[0].commodity])}, harga berapa?` : "Berapa harganya?",
        bahan: harga.map((h) => h.commodity),
        harga,
        catatanKetua: sub?.note,
        catatanCatering: o.buyerFeedback,
      }];
    }
    if (o.status === "kontrak-terbit" && o.deliveryStatus !== "diterima") {
      const kirim = sub?.deliveryStatus && sub.deliveryStatus !== "belum" ? sub.deliveryStatus : "disiapkan";
      if (kirim !== "disiapkan" && kirim !== "dijemput") return [];
      const jenis = kirim === "disiapkan" ? "jemput" : "berangkat";
      const milik = hargaKetua(o, groupId);
      return [{
        ...dasar,
        jenis,
        id: `${jenis}:${o.id}`,
        isi: jenis,
        tanya: jenis === "jemput" ? "Mulai jemput?" : "Berangkat ke catering?",
        rincian: milik.length ? milik.map((h) => `${COMMODITIES[h.commodity].label} ${kgTeks(h.kg)}`) : dasar.rincian,
      }];
    }
    return [];
  });
  const jadwal = s.schedules.filter(jadwalSiapSah).map((j): KartuSahkan => ({
    jenis: "sahkan",
    id: `sahkan:${j.id}`,
    isi: JSON.stringify([j.revision, j.items.map((i) => [i.farmerId, i.plantDate, i.kg, i.status])]),
    tanya: `Sahkan jadwal ${PENDEK[j.commodity]}?`,
    konteks: `Target ${kgTeks(j.weeklyKg)} tiap minggu`,
    bahan: [j.commodity],
    dibuat: j.createdAt,
    scheduleId: j.id,
    revision: j.revision,
    rincian: j.items
      .filter((i) => i.status === "disetujui")
      .map((i) => `${s.farmers.find((f) => f.id === i.farmerId)?.name ?? "Anggota"} tanam ${tanggalPanjang(i.plantDate)}`),
  }));
  return [...pesanan, ...jadwal];
}

const jadwalSiapSah = (j: Schedule) =>
  !j.coverageNote &&
  !j.chairApprovedAt &&
  j.items.some((i) => i.status === "disetujui") &&
  j.items.every((i) => i.status !== "menunggu");

function kartuPembeli(s: ScopedAppState): Kartu[] {
  return s.orders.flatMap((o): Kartu[] => {
    const dasar = {
      bahan: getOrderItems(o).map((i) => i.commodity),
      dibuat: o.createdAt,
      orderId: o.id,
      konteks: `${besar(namaPesanan(o))}, kirim ${tanggalPanjang(o.deliveryDate)}`,
    };
    const nilai = hitungBagiHasil(o.quotas, o).totalNilai;
    if (o.status === "menunggu-konfirmasi-pembeli") {
      const ada = o.quotas.filter(aktif).reduce((n, q) => n + q.kg, 0);
      return [{
        ...dasar,
        jenis: "kurang",
        id: `kurang:${o.id}`,
        isi: JSON.stringify([ada, o.totalKg, nilai]),
        tanya: ada ? `Terima ${ada.toLocaleString("id-ID")} dari ${kgTeks(o.totalKg)}?` : "Stok tidak ada",
        ada,
        nilai,
      }];
    }
    if (o.status === "menunggu-kontrak") {
      const subs = Object.values(o.groupSubmissions ?? {});
      const catatan = gabungCatatan(subs.map((x) => x.note));
      return [{
        ...dasar,
        jenis: "kontrak",
        id: `kontrak:${o.id}`,
        isi: JSON.stringify([nilai, o.quotas.filter(aktif).map((q) => [q.commodity, q.kg, q.pricePerKg])]),
        tanya: `Sepakat ${formatRupiah(nilai)}?`,
        harga: hargaCatering(o),
        rincian: rincianHarga(o),
        catatan,
      }];
    }
    const menunggu = Object.values(o.groupSubmissions ?? {}).filter((x) => x.negotiationPendingBuyer);
    if ((o.status === "menunggu-kuota" || o.status === "menunggu-ketua") && menunggu.length) {
      const usulan = menunggu.flatMap((x) =>
        Object.entries(x.itemPrices).map(([c, p]): UsulanHarga => ({
          kelompok: s.groups.find((g) => g.id === x.groupId)?.name ?? x.groupId,
          commodity: c as Commodity,
          harga: Number(p),
          catatan: x.note,
        })),
      );
      return [{
        ...dasar,
        jenis: "nego",
        id: `nego:${o.id}`,
        isi: JSON.stringify(usulan),
        tanya: usulan.length === 1
          ? `${besar(PENDEK[usulan[0].commodity])} jadi ${formatRupiah(usulan[0].harga)}, setuju?`
          : "Harga berubah, setuju?",
        usulan,
        harga: hargaCatering(o),
      }];
    }
    if (o.status === "kontrak-terbit" && o.deliveryStatus === "dalam-perjalanan") {
      return [{ ...dasar, jenis: "sampai", id: `sampai:${o.id}`, isi: "sampai", tanya: "Barang sudah sampai?", rincian: daftarBahan(o) }];
    }
    return [];
  });
}

/** Kartu yang perlu dijawab: batas waktu terdekat dulu, lalu yang terlama. */
export function susunKartu(state: ScopedAppState, kini = new Date()): Kartu[] {
  const { role } = state.user;
  const kartu =
    role === "petani" ? kartuPetani(state, kini) : role === "ketua" ? kartuKetua(state) : role === "pembeli" ? kartuPembeli(state) : [];
  const batas = (k: Kartu) => (k.batas ? Date.parse(k.batas) : Infinity);
  return kartu.sort((a, b) => (batas(a) === batas(b) ? Date.parse(a.dibuat) - Date.parse(b.dibuat) : batas(a) - batas(b)));
}

export const kunciDraf = (k: Kartu) => `${k.id}|${k.isi}`;
/** Kartu yang sedang dibuka masih menanyakan hal yang sama. */
export const berlaku = (buka: Kartu, kartu: Kartu[]) => kartu.some((k) => kunciDraf(k) === kunciDraf(buka));

export const kgSah = (n: number, maks = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 1 && n <= maks;
export const hargaSah = (n: number) => Number.isSafeInteger(n) && n >= 500;
/** Ujung geseran harga; angka di luar ini tetap bisa diketik. */
export function jangkauanHarga(awal: number): [number, number] {
  return [Math.max(500, Math.floor((awal * 0.5) / 500) * 500), Math.max(1000, Math.ceil((awal * 1.5) / 500) * 500)];
}

const STATUS: Record<Order["status"], string> = {
  "menunggu-persetujuan-ketua": "Menunggu ketua",
  "menunggu-kuota": "Menunggu petani",
  "menunggu-konfirmasi-pembeli": "Stok kurang, menunggu catering",
  "menunggu-ketua": "Ketua menentukan harga",
  "menunggu-kontrak": "Menunggu catering sepakat",
  "kontrak-terbit": "Panen disiapkan",
  gagal: "Dibatalkan",
};
/** `kirim` dipakai petani dan ketua, yang mengikuti pengiriman kelompoknya sendiri. */
export function statusPesanan(order: Order, kirim = order.deliveryStatus): string {
  if (order.status !== "kontrak-terbit") return STATUS[order.status];
  if (order.deliveryStatus === "diterima") return "Sudah diterima";
  return kirim === "dijemput" ? "Sedang dijemput" : kirim === "dalam-perjalanan" ? "Dalam perjalanan" : STATUS["kontrak-terbit"];
}

/** Menyatukan catatan beberapa kelompok; yang isinya sama ditulis sekali. */
export function gabungCatatan(catatan: (string | undefined)[]): string | undefined {
  const isi = catatan.map((c) => c?.trim().replace(/\.+$/, "")).filter(Boolean);
  return isi.length ? [...new Set(isi)].join(". ") + "." : undefined;
}
