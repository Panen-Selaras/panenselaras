// Tipe data inti PanenSelaras — mendukung autentikasi terpisah per peran
// (Pembeli Usaha Catering, Ketua Kelompok, Petani, Juri), multi-pembeli, multi-kelompok desa,
// multi-komoditas per pesanan, lokasi peta usaha catering/petani, validasi bertingkat per kelompok,
// batas waktu respons petani, negosiasi harga, dan pelacakan kirim per kelompok.

export type Commodity =
  | "cabai-rawit"
  | "bawang-merah"
  | "tomat"
  | "wortel"
  | "kentang"
  | "kangkung"
  | "bayam"
  | "sawi-hijau"
  | "buncis"
  | "jagung-manis";

export const COMMODITIES: Record<
  Commodity,
  { label: string; growthWeeks: number; defaultPrice: number; category: string }
> = {
  "cabai-rawit": { label: "Cabai Rawit", growthWeeks: 10, defaultPrice: 38000, category: "Bumbu" },
  "bawang-merah": { label: "Bawang Merah", growthWeeks: 9, defaultPrice: 34000, category: "Bumbu" },
  tomat: { label: "Tomat", growthWeeks: 8, defaultPrice: 12000, category: "Sayur & Buah" },
  wortel: { label: "Wortel", growthWeeks: 10, defaultPrice: 14000, category: "Sayur Umbi" },
  kentang: { label: "Kentang", growthWeeks: 12, defaultPrice: 16000, category: "Umbi Pangan" },
  kangkung: { label: "Kangkung", growthWeeks: 4, defaultPrice: 6000, category: "Sayur Daun" },
  bayam: { label: "Bayam", growthWeeks: 4, defaultPrice: 7000, category: "Sayur Daun" },
  "sawi-hijau": { label: "Sawi Hijau", growthWeeks: 5, defaultPrice: 8000, category: "Sayur Daun" },
  buncis: { label: "Buncis", growthWeeks: 7, defaultPrice: 15000, category: "Sayur Polong" },
  "jagung-manis": { label: "Jagung Manis", growthWeeks: 10, defaultPrice: 9000, category: "Pangan Pokok" },
};

export const COMMODITY_KEYS = Object.keys(COMMODITIES) as Commodity[];

export function createEmptyStock(): Record<Commodity, number> {
  return {
    "cabai-rawit": 0,
    "bawang-merah": 0,
    tomat: 0,
    wortel: 0,
    kentang: 0,
    kangkung: 0,
    bayam: 0,
    "sawi-hijau": 0,
    buncis: 0,
    "jagung-manis": 0,
  };
}

export type Role = "pembeli" | "ketua" | "petani" | "juri";

export interface PublicUser {
  id: string;
  email: string;
  role: Role;
  name: string;
  farmerId?: string;
  groupId?: string;
  buyerId?: string;
  /** Keterangan nama kelompok tani (berbasis nama desa) atau cakupan akun. */
  groupLabel?: string;
}

/** Akun tersimpan di server (passwordHash tidak pernah dikirim ke client). */
export interface UserAccount extends PublicUser {
  passwordHash: string;
  createdAt: string;
}

export interface DemoCredentialHint {
  id: string;
  email: string;
  role: Role;
  name: string;
  groupLabel: string;
  subtitle: string;
}

/** Daftar akun uji coba bawaan untuk mempermudah pengujian di halaman masuk. */
export const DEMO_ACCOUNT_HINTS: DemoCredentialHint[] = [
  {
    id: "pembeli",
    email: "catering@panenselaras.id",
    role: "pembeli",
    name: "Usaha Catering Nusantara",
    groupLabel: "Pembeli Mitra · Terhubung ke Semua Kelompok Desa",
    subtitle: "Buat pesanan multi-bahan & tinjau kontrak",
  },
  {
    id: "ketua",
    email: "hendra@panenselaras.id",
    role: "ketua",
    name: "Pak Hendra (Ketua)",
    groupLabel: "Kelompok Tani Desa Sukamaju",
    subtitle: "Validasi anggota Desa Sukamaju & pengajuan harga",
  },
  {
    id: "ketua-subur",
    email: "yuni@panenselaras.id",
    role: "ketua",
    name: "Bu Yuni (Ketua)",
    groupLabel: "Kelompok Tani Desa Tamanagung",
    subtitle: "Validasi anggota Desa Tamanagung & pengajuan harga",
  },
  {
    id: "petani-slamet",
    email: "slamet@panenselaras.id",
    role: "petani",
    name: "Pak Slamet",
    groupLabel: "Kelompok Tani Desa Sukamaju",
    subtitle: "Petani Desa Sukamaju · kuota, stok & lahan",
  },
  {
    id: "petani-rina",
    email: "rina@panenselaras.id",
    role: "petani",
    name: "Bu Rina",
    groupLabel: "Kelompok Tani Desa Sukamaju",
    subtitle: "Petani Desa Sukamaju · kuota, stok & lahan",
  },
  {
    id: "petani-dedi",
    email: "dedi@panenselaras.id",
    role: "petani",
    name: "Pak Dedi",
    groupLabel: "Kelompok Tani Desa Sukamaju",
    subtitle: "Petani Desa Karangrejo · kuota, stok & lahan",
  },
  {
    id: "petani-sari",
    email: "sari@panenselaras.id",
    role: "petani",
    name: "Bu Sari",
    groupLabel: "Kelompok Tani Desa Sukamaju",
    subtitle: "Petani Desa Karangrejo · kuota, stok & lahan",
  },
  {
    id: "petani-budi",
    email: "budi@panenselaras.id",
    role: "petani",
    name: "Pak Budi",
    groupLabel: "Kelompok Tani Desa Tamanagung",
    subtitle: "Petani Desa Tamanagung · cadangan terdekat",
  },
  {
    id: "petani-wati",
    email: "wati@panenselaras.id",
    role: "petani",
    name: "Bu Wati",
    groupLabel: "Kelompok Tani Desa Tamanagung",
    subtitle: "Petani Desa Tamanagung · cadangan terdekat",
  },
  {
    id: "juri",
    email: "juri@panenselaras.id",
    role: "juri",
    name: "Juri Audit",
    groupLabel: "Auditor Sistem · Semua Kelompok Desa",
    subtitle: "Pantau penuh lintas kelompok & Log Agent",
  },
];

export interface BuyerLocation {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface FarmerGroup {
  id: string;
  name: string;
  village: string;
  leaderName: string;
  leaderAccountId: string;
  lat: number;
  lng: number;
}

export interface Farmer {
  id: string;
  groupId: string;
  name: string;
  village: string;
  landHa: number;
  /** Status kesiapan panen kebun petani setelah memperbarui stok. */
  readyForHarvest: boolean;
  stockUpdatedAt?: string;
  /** Tanaman yang ditampilkan di layar stok. Kosong berarti semua. */
  tanaman?: Commodity[];
  /** Stok siap panen per komoditas (kg). */
  stock: Record<Commodity, number>;
  /** Koordinat geografis untuk perhitungan jarak & peta Leaflet. */
  lat: number;
  lng: number;
  /** Posisi sisi label di peta agar tidak bertabrakan. */
  labelSide?: "left" | "right" | "top";
}

export type QuotaStatus = "menunggu" | "disetujui" | "keluar";

export function isActiveQuota(q: Quota): boolean {
  return q.status !== "keluar" && Number.isSafeInteger(q.kg) && q.kg >= 1;
}

export interface Quota {
  farmerId: string;
  commodity: Commodity;
  kg: number;
  /** Jumlah kg yang sebelumnya diambil/dialokasikan sebelum menerima tambahan pengalihan. */
  previousKg?: number;
  /** Tambahan kg akibat pengalihan dari petani lain (menolak, sebagian, atau batas waktu). */
  addedKg?: number;
  /** Penyebab pengalihan kuota untuk keterangan pada Portal Petani. */
  reallocationSource?: "tolak" | "sebagian" | "timeout";
  status: QuotaStatus;
  /** Batas maksimal yang disanggupi petani untuk pesanan ini jika memilih sanggup sebagian. */
  maxKg?: number;
  /** Batas waktu ISO bagi petani untuk menjawab kuota ini sebelum dialihkan otomatis. */
  deadlineAt?: string;
  /** Harga satuan per kg yang disepakati/diajukan pada kuota petani ini. */
  pricePerKg?: number;
}

export interface OrderItem {
  commodity: Commodity;
  totalKg: number;
  originalTotalKg?: number;
  shortfallKg?: number;
  pricePerKg: number;
  proposedPricePerKg: number;
  farmerApprovedPricePerKg?: number;
}

export type OrderStatus =
  | "menunggu-persetujuan-ketua" // Tahap awal: order masuk dari catering, menunggu Ketua menyetujui pesanan
  | "menunggu-kuota" // Gerbang 2: setelah Ketua setujui, menunggu persetujuan petani
  | "menunggu-konfirmasi-pembeli" // Stok kurang pasca-fallback: menunggu konfirmasi pembeli terima parsial / tolak
  | "menunggu-ketua" // Ketua kelompok cek data & ajukan harga ke pembeli (masing-masing kelompok)
  | "menunggu-kontrak" // Gerbang 3: pembeli tinjau harga & draf kontrak
  | "kontrak-terbit" // Kontrak aktif + pelacakan pengiriman per kelompok
  | "gagal"; // stok seluruh kelompok tidak mencukupi atau ditolak pembeli saat parsial

export type DeliveryStatus =
  | "belum"
  | "disiapkan"
  | "dijemput"
  | "dalam-perjalanan"
  | "diterima";

export interface GroupChairmanSubmission {
  groupId: string;
  orderAccepted?: boolean;
  orderAcceptedAt?: string;
  status: "menunggu" | "diajukan";
  itemPrices: Partial<Record<Commodity, number>>;
  note?: string;
  submittedAt?: string;
  negotiatedAt?: string;
  negotiationPendingBuyer?: boolean;
  buyerApprovedNegotiation?: boolean;
  deliveryStatus: DeliveryStatus;
  deliveryUpdatedAt?: string;
}

export interface Order {
  id: string;
  buyerId: string;
  /** Komoditas utama (kompatibilitas) + rincian multi-komoditas di `items`. */
  commodity: Commodity;
  items: OrderItem[];
  totalKg: number;
  originalTotalKg?: number;
  shortfallKg?: number;
  pricePerKg: number;
  proposedPricePerKg: number;
  farmerApprovedPricePerKg?: number;
  deliveryDate: string; // ISO date
  quotas: Quota[];
  primaryGroupId: string;
  usedBackupGroup?: boolean;
  status: OrderStatus;
  deliveryStatus: DeliveryStatus;
  deliveryUpdatedAt?: string;
  /** Pengajuan harga & progres penjemputan terpisah untuk masing-masing kelompok tani. */
  groupSubmissions?: Record<string, GroupChairmanSubmission>;
  /** Batas waktu respons petani dalam menit (standar 120 menit). */
  responseWindowMinutes?: number;
  /** Batas waktu ISO terdekat bagi petani yang masih berstatus menunggu. */
  quotaDeadlineAt?: string;
  chairDeadlineAt?: string;
  submittedVia?: string;
  acceptedAt?: string;
  receivedAt?: string;
  chairmanNote?: string;
  chairmanConfirmedAt?: string;
  buyerFeedback?: string;
  /** Harga harapan pembeli saat meminta revisi harga untuk bahan negosiasi petani & ketua. */
  buyerExpectedPricePerKg?: number;
  buyerExpectedPrices?: Partial<Record<Commodity, number>>;
  aiSummary?: string;
  revision: number;
  contractNo?: string;
  createdAt: string;
}

export interface WeatherWeek {
  week: number;
  condition: "cerah" | "berawan" | "hujan-ringan" | "hujan-lebat";
  rainMm: number;
  tempC: number;
  source?: "open-meteo" | "estimasi";
}

export interface ScheduleItem {
  slotId?: string;
  harvestedKg?: number;
  harvestedAt?: string;
  previousPlantDate?: string;
  farmerId: string;
  plantWeek: number; // minggu ke-berapa mulai tanam (berselang)
  plantDate: string;
  harvestDate: string;
  kg: number;
  status: QuotaStatus;
}

export interface Schedule {
  groupId?: string;
  chairApprovedAt?: string;
  weatherUpdatedAt?: string;
  coverageNote?: string;
  id: string;
  buyerId: string;
  commodity: Commodity;
  weeklyKg: number;
  yieldKgHa?: number;
  items: ScheduleItem[];
  weather: WeatherWeek[];
  status: "menunggu" | "disetujui";
  revision: number;
  createdAt: string;
}

export interface AppNotification {
  id: number;
  accountId: string;
  text: string;
  time: string;
}

export interface AgentLog {
  reference?: string;
  id: number;
  time: string;
  tool: string;
  input: string;
  output: string;
}

/** Takaran satu masakan. Tanpa buyerId berarti resep bawaan. */
export interface Recipe {
  id: string;
  buyerId?: string;
  name: string;
  /** Jumlah porsi untuk berat di `items`. */
  portions: number;
  items: { commodity: Commodity; kg: number }[];
  /** Asal takaran bawaan. Kosong berarti masih contoh. */
  source?: string;
}

export interface AppState {
  recipes: Recipe[];
  buyer: BuyerLocation;
  buyers: BuyerLocation[];
  users: UserAccount[];
  groups: FarmerGroup[];
  farmers: Farmer[];
  orders: Order[];
  schedules: Schedule[];
  notifications: AppNotification[];
  logs: AgentLog[];
  weatherSource: "open-meteo" | "estimasi";
  geminiActive: boolean;
  counters: { order: number; schedule: number; contract: number; log: number; notif: number };
}

export interface FarmerStockDetail {
  commodity: Commodity;
  label: string;
  category: string;
  totalStockKg: number;
  reservedKg: number;
  availableKg: number;
}

/** State yang sudah disaring server sesuai peran & kepemilikan user aktif. */
export interface ScopedAppState {
  user: PublicUser;
  buyer: BuyerLocation;
  buyers: BuyerLocation[];
  groups: FarmerGroup[];
  farmers: Farmer[];
  orders: Order[];
  schedules: Schedule[];
  notifications: AppNotification[];
  logs: AgentLog[];
  weatherSource: "open-meteo" | "estimasi";
  geminiActive: boolean;
  /** Resep milik katering ini dan resep bawaan. */
  recipes?: Recipe[];
  groupSupplySummary: {
    groupId: string;
    groupName: string;
    leaderName: string;
    village: string;
    jarakKm: number;
    farmerCount: number;
    stockByCommodity: Record<Commodity, number>;
  }[];
  /** Ringkasan pesanan yang aman ditampilkan ke petani tanpa membocorkan rincian petani lain. */
  farmerOrderMeta?: Record<
    string,
    {
      buyerName: string;
      buyerAddress: string;
      otherFarmersCount: number;
      myPickupOrder?: number;
      totalPickupStops?: number;
      myPickupTime?: string;
      myGroupDeliveryStatus?: DeliveryStatus;
      chairmanNegotiationNote?: string;
    }
  >;
  /** Rincian daftar stok kebun pribadi petani (input vs terkunci vs siap dipesan). */
  farmerStockDetails?: FarmerStockDetail[];
  /** Ringkasan kontribusi kelompok desa lain pada pesanan lintas kelompok tanpa membocorkan anggota lain ke Ketua. */
  ketuaOrderMeta?: Record<
    string,
    {
      externalFarmersCount: number;
      externalKg: number;
      otherGroupsPendingCount: number;
      otherGroupsSubmittedCount: number;
    }
  >;
}

export const TOOL_NAMES = [
  "ambil_prakiraan_cuaca",
  "baca_permintaan_pembeli",
  "cari_kelompok_terdekat",
  "cek_stok_petani",
  "susun_jadwal_tanam",
  "hitung_rute",
  "hitung_bagi_hasil",
  "buat_kontrak",
  "perbarui_status_pengiriman",
  "kirim_notifikasi",
] as const;

export function getOrderItems(
  order: Pick<
    Order,
    | "commodity"
    | "totalKg"
    | "originalTotalKg"
    | "shortfallKg"
    | "pricePerKg"
    | "proposedPricePerKg"
    | "farmerApprovedPricePerKg"
    | "items"
  >,
): OrderItem[] {
  if (Array.isArray(order.items) && order.items.length > 0) {
    return order.items;
  }
  return [
    {
      commodity: order.commodity,
      totalKg: order.totalKg,
      originalTotalKg: order.originalTotalKg,
      shortfallKg: order.shortfallKg,
      pricePerKg: order.pricePerKg,
      proposedPricePerKg: order.proposedPricePerKg,
      farmerApprovedPricePerKg: order.farmerApprovedPricePerKg,
    },
  ];
}

export function formatOrderSummaryLabel(order: Order): string {
  const items = getOrderItems(order);
  if (items.length === 1) {
    const it = items[0];
    return `${it.totalKg.toLocaleString("id-ID")} kg ${COMMODITIES[it.commodity].label}`;
  }
  return `${items.length} jenis bahan (${order.totalKg.toLocaleString("id-ID")} kg total): ${items
    .map((it) => `${it.totalKg.toLocaleString("id-ID")} kg ${COMMODITIES[it.commodity].label}`)
    .join(", ")}`;
}

export function isOrderHistory(order: Order): boolean {
  return (order.status === "kontrak-terbit" && order.deliveryStatus === "diterima") || order.status === "gagal";
}

export function formatRupiah(n: number): string {
  return "Rp" + n.toLocaleString("id-ID");
}

export function formatTanggal(iso: string): string {
  const d = new Date(iso + (iso.length === 10 ? "T00:00:00" : ""));
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}
