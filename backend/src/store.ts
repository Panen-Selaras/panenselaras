// Satu snapshot berversi. SQLite menolak penulisan dari pembaca yang sudah tertinggal.
import { DatabaseSync } from "node:sqlite";
import fs from "fs";
import path from "path";
import { hashPassword, parseCookieValue, SESSION_COOKIE, toPublicUser, verifySessionToken } from "./auth";
import {
  COMMODITY_KEYS,
  createEmptyStock,
  type AppState,
  type BuyerLocation,
  type Commodity,
  type Farmer,
  type FarmerGroup,
  type PublicUser,
  type UserAccount,
} from "./types";
import { resepBawaan } from "./resep";
import { computeDeadlineIso, DEFAULT_RESPONSE_MINUTES, ensureGroupSubmissions, GEMINI_ENABLED, seedInitialFlows } from "./agent";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");

export const SEED_BUYER: BuyerLocation = {
  id: "catering-magelang",
  name: "Usaha Catering Nusantara",
  address: "Jl. Pemuda No. 45, Magelang Tengah",
  lat: -7.562,
  lng: 110.274,
};

export const SEED_GROUPS: FarmerGroup[] = [
  {
    id: "harapan-makmur",
    name: "Kelompok Tani Desa Sukamaju",
    village: "Desa Sukamaju & Karangrejo",
    leaderName: "Pak Hendra",
    leaderAccountId: "ketua",
    lat: -7.547,
    lng: 110.271,
  },
  {
    id: "subur-lestari",
    name: "Kelompok Tani Desa Tamanagung",
    village: "Desa Tamanagung, Muntilan",
    leaderName: "Bu Yuni",
    leaderAccountId: "ketua-subur",
    lat: -7.596,
    lng: 110.282,
  },
];

export const SEED_FARMERS: Farmer[] = [
  {
    id: "slamet",
    groupId: "harapan-makmur",
    name: "Pak Slamet",
    village: "Desa Sukamaju",
    landHa: 0.8,
    readyForHarvest: true,
    stock: {
      "cabai-rawit": 100,
      "bawang-merah": 90,
      tomat: 120,
      wortel: 110,
      kentang: 140,
      kangkung: 200,
      bayam: 150,
      "sawi-hijau": 130,
      buncis: 85,
      "jagung-manis": 160,
    },
    lat: -7.542,
    lng: 110.244,
    labelSide: "top",
  },
  {
    id: "rina",
    groupId: "harapan-makmur",
    name: "Bu Rina",
    village: "Desa Sukamaju",
    landHa: 0.6,
    readyForHarvest: true,
    stock: {
      "cabai-rawit": 90,
      "bawang-merah": 80,
      tomat: 100,
      wortel: 95,
      kentang: 110,
      kangkung: 180,
      bayam: 140,
      "sawi-hijau": 120,
      buncis: 75,
      "jagung-manis": 130,
    },
    lat: -7.557,
    lng: 110.258,
    labelSide: "left",
  },
  {
    id: "dedi",
    groupId: "harapan-makmur",
    name: "Pak Dedi",
    village: "Desa Karangrejo",
    landHa: 0.7,
    readyForHarvest: true,
    stock: {
      "cabai-rawit": 85,
      "bawang-merah": 75,
      tomat: 90,
      wortel: 100,
      kentang: 125,
      kangkung: 160,
      bayam: 120,
      "sawi-hijau": 115,
      buncis: 70,
      "jagung-manis": 140,
    },
    lat: -7.534,
    lng: 110.281,
    labelSide: "top",
  },
  {
    id: "sari",
    groupId: "harapan-makmur",
    name: "Bu Sari",
    village: "Desa Karangrejo",
    landHa: 0.5,
    readyForHarvest: true,
    stock: {
      "cabai-rawit": 75,
      "bawang-merah": 65,
      tomat: 80,
      wortel: 85,
      kentang: 95,
      kangkung: 140,
      bayam: 110,
      "sawi-hijau": 100,
      buncis: 65,
      "jagung-manis": 110,
    },
    lat: -7.553,
    lng: 110.303,
    labelSide: "right",
  },
  {
    id: "budi",
    groupId: "subur-lestari",
    name: "Pak Budi",
    village: "Desa Tamanagung",
    landHa: 0.9,
    readyForHarvest: true,
    stock: {
      "cabai-rawit": 120,
      "bawang-merah": 110,
      tomat: 140,
      wortel: 130,
      kentang: 150,
      kangkung: 180,
      bayam: 150,
      "sawi-hijau": 140,
      buncis: 95,
      "jagung-manis": 170,
    },
    lat: -7.594,
    lng: 110.292,
    labelSide: "right",
  },
  {
    id: "wati",
    groupId: "subur-lestari",
    name: "Bu Wati",
    village: "Desa Tamanagung",
    landHa: 0.65,
    readyForHarvest: true,
    stock: {
      "cabai-rawit": 95,
      "bawang-merah": 85,
      tomat: 110,
      wortel: 105,
      kentang: 120,
      kangkung: 160,
      bayam: 130,
      "sawi-hijau": 125,
      buncis: 80,
      "jagung-manis": 145,
    },
    lat: -7.601,
    lng: 110.268,
    labelSide: "left",
  },
];

function createSeedUsers(): UserAccount[] {
  const createdAt = new Date().toISOString();
  const demoPass = hashPassword("demo123");
  return [
    {
      id: "pembeli",
      email: "catering@panenselaras.id",
      role: "pembeli",
      name: "Usaha Catering Nusantara",
      buyerId: "catering-magelang",
      groupLabel: "Pembeli Mitra · Usaha Catering Nusantara",
      passwordHash: demoPass,
      createdAt,
    },
    {
      id: "ketua",
      email: "hendra@panenselaras.id",
      role: "ketua",
      name: "Pak Hendra (Ketua)",
      groupId: "harapan-makmur",
      groupLabel: "Kelompok Tani Desa Sukamaju",
      passwordHash: demoPass,
      createdAt,
    },
    {
      id: "ketua-subur",
      email: "yuni@panenselaras.id",
      role: "ketua",
      name: "Bu Yuni (Ketua)",
      groupId: "subur-lestari",
      groupLabel: "Kelompok Tani Desa Tamanagung",
      passwordHash: demoPass,
      createdAt,
    },
    {
      id: "petani-slamet",
      email: "slamet@panenselaras.id",
      role: "petani",
      name: "Pak Slamet",
      farmerId: "slamet",
      groupId: "harapan-makmur",
      groupLabel: "Kelompok Tani Desa Sukamaju",
      passwordHash: demoPass,
      createdAt,
    },
    {
      id: "petani-rina",
      email: "rina@panenselaras.id",
      role: "petani",
      name: "Bu Rina",
      farmerId: "rina",
      groupId: "harapan-makmur",
      groupLabel: "Kelompok Tani Desa Sukamaju",
      passwordHash: demoPass,
      createdAt,
    },
    {
      id: "petani-dedi",
      email: "dedi@panenselaras.id",
      role: "petani",
      name: "Pak Dedi",
      farmerId: "dedi",
      groupId: "harapan-makmur",
      groupLabel: "Kelompok Tani Desa Sukamaju",
      passwordHash: demoPass,
      createdAt,
    },
    {
      id: "petani-sari",
      email: "sari@panenselaras.id",
      role: "petani",
      name: "Bu Sari",
      farmerId: "sari",
      groupId: "harapan-makmur",
      groupLabel: "Kelompok Tani Desa Sukamaju",
      passwordHash: demoPass,
      createdAt,
    },
    {
      id: "petani-budi",
      email: "budi@panenselaras.id",
      role: "petani",
      name: "Pak Budi",
      farmerId: "budi",
      groupId: "subur-lestari",
      groupLabel: "Kelompok Tani Desa Tamanagung",
      passwordHash: demoPass,
      createdAt,
    },
    {
      id: "petani-wati",
      email: "wati@panenselaras.id",
      role: "petani",
      name: "Bu Wati",
      farmerId: "wati",
      groupId: "subur-lestari",
      groupLabel: "Kelompok Tani Desa Tamanagung",
      passwordHash: demoPass,
      createdAt,
    },
    {
      id: "juri",
      email: "juri@panenselaras.id",
      role: "juri",
      name: "Juri Audit",
      groupLabel: "Auditor Sistem · Semua Kelompok Desa",
      passwordHash: demoPass,
      createdAt,
    },
  ];
}

function emptyState(): AppState {
  const seedBuyer = structuredClone(SEED_BUYER);
  return {
    buyer: seedBuyer,
    buyers: [seedBuyer],
    users: createSeedUsers(),
    groups: structuredClone(SEED_GROUPS),
    farmers: structuredClone(SEED_FARMERS),
    recipes: resepBawaan(),
    orders: [],
    schedules: [],
    notifications: [],
    logs: [],
    weatherSource: "estimasi",
    geminiActive: GEMINI_ENABLED,
    counters: { order: 0, schedule: 0, contract: 0, log: 0, notif: 0 },
  };
}

function createSeededState(): AppState {
  const state = emptyState();
  seedInitialFlows(state);
  return state;
}

const versions = new WeakMap<AppState, number>();
let connection: DatabaseSync | undefined;

function database() {
  if (connection) return connection;
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(DATA_DIR, "panenselaras.sqlite"));
  db.exec("PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS snapshots (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, payload TEXT NOT NULL)");
  if (!db.prepare("SELECT 1 FROM snapshots").get()) {
    // Impor hanya pada inisialisasi pertama. Berkas rusak tidak boleh diganti dengan data demo.
    const initial = fs.existsSync(DB_PATH)
      ? normalizeState(JSON.parse(fs.readFileSync(DB_PATH, "utf8")) as AppState) : createSeededState();
    db.prepare("INSERT OR IGNORE INTO snapshots VALUES(1,1,?)").run(JSON.stringify(initial));
  }
  connection = db;
  return db;
}

function replaceLegacyBuyerTerm(text: string): string {
  return text
    .replace(/Dapur MBG Nusantara/gi, "Usaha Catering Nusantara")
    .replace(/Dapur MBG/gi, "Usaha Catering")
    .replace(/Pembeli MBG/gi, "Pembeli Usaha Catering")
    .replace(/Pembeli \(MBG\)/gi, "Pembeli (Usaha Catering)")
    .replace(/\bMBG\b/gi, "Usaha Catering");
}

function normalizeState(parsed: AppState): AppState {
  parsed.geminiActive = GEMINI_ENABLED;
  // Resep bawaan selalu mengikuti versi aplikasi, resep katering dipertahankan.
  parsed.recipes = [...(parsed.recipes ?? []).filter((r) => r.buyerId), ...resepBawaan()];
  if (parsed.buyer.id === "mbg-magelang" || /mbg/i.test(parsed.buyer.name)) {
    parsed.buyer.id = "catering-magelang";
    parsed.buyer.name = "Usaha Catering Nusantara";
  }
  if (!Array.isArray(parsed.buyers) || parsed.buyers.length === 0) {
    parsed.buyers = [parsed.buyer];
  }
  for (const b of parsed.buyers) {
    if (b.id === "mbg-magelang") b.id = "catering-magelang";
    if (/mbg/i.test(b.name)) b.name = replaceLegacyBuyerTerm(b.name);
  }
  for (const g of parsed.groups) {
    const seedG = SEED_GROUPS.find((x) => x.id === g.id);
    if (seedG && (g.name === "Kelompok Tani Harapan Makmur" || g.name === "Kelompok Tani Subur Lestari")) {
      g.name = seedG.name;
      g.village = seedG.village;
    }
  }
  for (const f of parsed.farmers) {
    const seedF = SEED_FARMERS.find((x) => x.id === f.id);
    if (typeof f.readyForHarvest !== "boolean") {
      f.readyForHarvest = true;
    }
    const merged = createEmptyStock();
    for (const key of COMMODITY_KEYS) {
      const existing = f.stock?.[key];
      merged[key] = typeof existing === "number" ? existing : seedF?.stock[key] ?? 0;
    }
    f.stock = merged;
  }
  for (const u of parsed.users) {
    u.name = u.name.replace(/\s*\(Ketua Kel\. 2\)/g, " (Ketua)").replace(/\s*\(Kel\. 2\)/g, "");
    if (u.email === "mbg@panenselaras.id") {
      u.email = "catering@panenselaras.id";
    }
    if (u.buyerId === "mbg-magelang") {
      u.buyerId = "catering-magelang";
    }
    if (/mbg/i.test(u.name)) {
      u.name = replaceLegacyBuyerTerm(u.name);
    }
    if (!u.groupLabel || /mbg/i.test(u.groupLabel)) {
      const g = u.groupId ? parsed.groups.find((x) => x.id === u.groupId) : undefined;
      u.groupLabel = g
        ? g.name
        : u.role === "pembeli"
          ? `Pembeli Mitra · ${parsed.buyer.name}`
          : u.role === "juri"
            ? "Auditor Sistem · Semua Kelompok Desa"
            : "PanenSelaras";
    }
  }
  for (const o of parsed.orders) {
    if (o.buyerId === "mbg-magelang") o.buyerId = "catering-magelang";
    if ((o.status as string) === "menunggu-konfirmasi-mbg") {
      o.status = "menunggu-konfirmasi-pembeli";
    }
    if (!Array.isArray(o.items) || o.items.length === 0) {
      o.items = [
        {
          commodity: o.commodity,
          totalKg: o.totalKg,
          originalTotalKg: o.originalTotalKg,
          shortfallKg: o.shortfallKg,
          pricePerKg: o.pricePerKg,
          proposedPricePerKg: o.proposedPricePerKg,
          farmerApprovedPricePerKg: o.farmerApprovedPricePerKg,
        },
      ];
    }
    if (!o.responseWindowMinutes) o.responseWindowMinutes = DEFAULT_RESPONSE_MINUTES;
    const fallbackDeadline = o.quotaDeadlineAt ?? computeDeadlineIso(o.responseWindowMinutes);
    for (const q of o.quotas) {
      if (!q.commodity) q.commodity = o.commodity;
      if (!q.pricePerKg) {
        const it = o.items.find((x) => x.commodity === q.commodity);
        q.pricePerKg = it?.proposedPricePerKg || it?.pricePerKg || o.proposedPricePerKg || o.pricePerKg;
      }
      if (o.status === "menunggu-kuota" && q.status === "menunggu" && !q.deadlineAt) {
        q.deadlineAt = fallbackDeadline;
      }
    }
    if (o.status === "menunggu-kuota" && !o.quotaDeadlineAt) {
      o.quotaDeadlineAt = fallbackDeadline;
    }
    if (o.aiSummary) o.aiSummary = o.aiSummary.replace(/^Saran AI:/,"Rencana pasokan:");
    if (o.aiSummary && /mbg/i.test(o.aiSummary)) {
      o.aiSummary = replaceLegacyBuyerTerm(o.aiSummary);
    }
    if (o.status === "menunggu-persetujuan-ketua" && !o.chairDeadlineAt) {
      o.chairDeadlineAt = computeDeadlineIso(o.responseWindowMinutes);
    }
    ensureGroupSubmissions(parsed, o);
  }
  for (const s of parsed.schedules) {
    if (s.status === "disetujui" && !s.chairApprovedAt) s.status = "menunggu";
    s.groupId ??= parsed.farmers.find(f => f.id === s.items[0]?.farmerId)?.groupId;
    s.items.forEach((item,i) => { item.slotId ??= s.id + "-" + (i+1); });
    if (s.buyerId === "mbg-magelang") s.buyerId = "catering-magelang";
  }
  for (const n of parsed.notifications) {
    if (/mbg/i.test(n.text)) n.text = replaceLegacyBuyerTerm(n.text);
  }
  for (const l of parsed.logs) {
    if (/mbg/i.test(l.input)) l.input = replaceLegacyBuyerTerm(l.input);
    if (/mbg/i.test(l.output)) l.output = replaceLegacyBuyerTerm(l.output);
  }
  return parsed;
}

export class StateConflict extends Error {
  constructor(pesan = "Data sudah berubah. Muat ulang dan periksa lagi sebelum menyetujui.") { super(pesan); }
}

export function saveState(state: AppState): void {
  const version = versions.get(state);
  if (version === undefined) throw new StateConflict();
  const result = database().prepare(
    "UPDATE snapshots SET payload=?, version=version+1 WHERE id=1 AND version=?"
  ).run(JSON.stringify(state), version);
  if (result.changes !== 1) throw new StateConflict();
  versions.set(state, version + 1);
}

export function getState(): AppState {
  const row = database().prepare("SELECT payload, version FROM snapshots WHERE id=1").get();
  if (!row) throw new Error("Penyimpanan belum siap.");
  const state = normalizeState(JSON.parse(String(row.payload)) as AppState);
  versions.set(state, Number(row.version));
  return state;
}

export function resetState(): AppState {
  const state = getState();
  Object.assign(state, createSeededState());
  saveState(state);
  return state;
}

export function findUserByEmail(state: AppState, email: string): UserAccount | undefined {
  const normalized = email.trim().toLowerCase();
  return state.users.find((u) => u.email.toLowerCase() === normalized);
}

export function findUserById(state: AppState, id: string): UserAccount | undefined {
  return state.users.find((u) => u.id === id);
}

export function getAuthenticatedUser(cookieHeader: string | undefined): PublicUser | null {
  const raw = parseCookieValue(cookieHeader, SESSION_COOKIE);
  const payload = verifySessionToken(raw);
  if (!payload) return null;
  const state = getState();
  const found = findUserById(state, payload.uid);
  return found ? toPublicUser(found) : null;
}

function slugifyId(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

export function registerBuyerAccount(
  state: AppState,
  input: {
    name: string;
    email: string;
    password: string;
    address: string;
    lat: number;
    lng: number;
  },
): PublicUser {
  const email = input.email.trim().toLowerCase();
  if (findUserByEmail(state, email)) {
    throw new Error("Email sudah terdaftar. Silakan masuk dengan akun tersebut.");
  }
  const baseSlug = slugifyId(input.name) || "catering";
  const suffix = Math.random().toString(36).slice(2, 6);
  const buyerId = `buyer-${baseSlug}-${suffix}`;
  const userId = `pembeli-${baseSlug}-${suffix}`;

  const buyer: BuyerLocation = {
    id: buyerId,
    name: input.name.trim(),
    address: input.address.trim(),
    lat: input.lat,
    lng: input.lng,
  };
  state.buyers.push(buyer);

  const user: UserAccount = {
    id: userId,
    email,
    role: "pembeli",
    name: input.name.trim(),
    buyerId,
    groupLabel: `Pembeli Mitra · ${input.name.trim()}`,
    passwordHash: hashPassword(input.password),
    createdAt: new Date().toISOString(),
  };
  state.users.push(user);
  saveState(state);
  return toPublicUser(user);
}

export function registerFarmerAccount(
  state: AppState,
  input: {
    name: string;
    email: string;
    password: string;
    groupId: string;
    village: string;
    landHa: number;
    lat: number;
    lng: number;
    stock: Partial<Record<Commodity, number>>;
  },
): PublicUser {
  const email = input.email.trim().toLowerCase();
  if (findUserByEmail(state, email)) {
    throw new Error("Email sudah terdaftar. Silakan masuk dengan akun tersebut.");
  }
  const group = state.groups.find((g) => g.id === input.groupId);
  if (!group) throw new Error("Kelompok tani tidak ditemukan.");

  const baseSlug = slugifyId(input.name) || "petani";
  const suffix = Math.random().toString(36).slice(2, 6);
  const farmerId = `${baseSlug}-${suffix}`;
  const userId = `petani-${farmerId}`;

  const stock = createEmptyStock();
  for (const c of COMMODITY_KEYS) {
    stock[c] = Math.max(0, Math.round(Number(input.stock?.[c]) || 0));
  }

  const farmer: Farmer = {
    id: farmerId,
    groupId: group.id,
    name: input.name.trim(),
    village: input.village.trim(),
    landHa: Math.max(0.1, Number(input.landHa) || 0.5),
    readyForHarvest: true,
    stockUpdatedAt: new Date().toISOString(),
    stock,
    tanaman: COMMODITY_KEYS.some((c) => stock[c] > 0) ? COMMODITY_KEYS.filter((c) => stock[c] > 0) : undefined,
    lat: input.lat,
    lng: input.lng,
    labelSide: "top",
  };
  state.farmers.push(farmer);

  const user: UserAccount = {
    id: userId,
    email,
    role: "petani",
    name: input.name.trim(),
    farmerId,
    groupId: group.id,
    groupLabel: group.name,
    passwordHash: hashPassword(input.password),
    createdAt: new Date().toISOString(),
  };
  state.users.push(user);
  saveState(state);
  return toPublicUser(user);
}
