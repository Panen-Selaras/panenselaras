// Router REST API PanenSelaras (autentikasi, otorisasi peran, state tersaring, dan aksi agen).

import type { IncomingMessage } from "http";
import {
  buildClearSessionSetCookie,
  buildSessionSetCookie,
  roleHomePath,
  signSessionToken,
  toPublicUser,
  verifyPassword,
} from "./auth";
import {
  activeGroupIdsForOrder,
  advanceDelivery,
  buyerNegotiateDecision,
  buyerShortfallDecision,
  chairmanAcceptOrder,
  chairmanNegotiate,
  chairmanSubmit,
  contractDecision,
  createOrder,
  approveSchedule, buildScheduleSync, cancelPending, recordHarvest, refreshForecast, weatherForGroup,
  GEMINI_ENABLED,
  processExpiredOrderDeadlines,
  quotaDecision,
  registerLocation,

  scheduleDecision,

  updateFarmerStock,

  ubahStok,

  pilihTanaman,
} from "./agent";
import { allocation, clearDrafts, preview, takeDraft } from "./preview";
import { bersihkanAsisten, hentikanSesi, jawabSesi, kirimSesi, lihatSesi, mulaiSesi, SesiHilang } from "./asisten";
import { rapikanResep } from "./baca";
import { hapusResep, simpanResep } from "./resep";
import { scopeStateForUser } from "./scope";
import {
  findUserByEmail,
  getAuthenticatedUser,
  getState,
  registerBuyerAccount,
  registerFarmerAccount,
  resetState,
  saveState, StateConflict,
} from "./store";
import { COMMODITIES, COMMODITY_KEYS, type Commodity, type DeliveryStatus } from "./types";

export interface ApiResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

type ActionBody =
  | {
      type: "createOrder";
      commodity?: Commodity;
      totalKg?: number;
      pricePerKg?: number;
      items?: { commodity: Commodity; totalKg: number; pricePerKg?: number }[];
      deliveryDate: string;
      responseWindowMinutes?: number;
    }
  | {
      type: "quotaDecision";
      orderId: string;
      approve: boolean;
      acceptedKg?: number;
      commodity?: Commodity;
      counterPricePerKg?: number;
    }
  | { type: "shortfallDecision"; orderId: string; accept: boolean }
  | { type: "chairmanAcceptOrder"; orderId: string }
  | {
      type: "chairmanSubmit";
      orderId: string;
      proposedPricePerKg: number;
      note?: string;
      itemPrices?: Partial<Record<Commodity, number>>;
    }
  | {
      type: "chairmanNegotiate";
      orderId: string;
      itemPrices: Partial<Record<Commodity, number>>;
      note?: string;
    }
  | {
      type: "contractDecision";
      orderId: string;
      approve: boolean;
      reject?: boolean;
      feedback?: string;
      expectedPrices?: Partial<Record<Commodity, number>>;
    }
  | {
      type: "buyerNegotiateDecision";
      orderId: string;
      groupId?: string;
      decision: "accept" | "counter" | "reject";
      expectedPrices?: Partial<Record<Commodity, number>>;
      feedback?: string;
    }
  | { type: "advanceDelivery"; orderId: string; nextStatus?: DeliveryStatus }
  | { type: "registerLocation"; lat: number; lng: number; label?: string }
  | { type: "updateStock"; stock: Partial<Record<Commodity, number>>; landHa?: number; readyForHarvest?: boolean }
  | { type: "ubahStok"; commodity: Commodity; selisih: number }
  | { type: "pilihTanaman"; tanaman: Commodity[] }
  | { type: "createSchedule"; commodity: Commodity; weeklyKg: number; yieldKgHa?: number }
  | { type: "scheduleDecision"; scheduleId: string; approve: boolean; slotId: string; revision: number }
  | { type: "approveSchedule"; scheduleId: string; revision: number }
  | { type: "recordHarvest"; scheduleId: string; revision: number; slotId: string; kg: number }
  | { type: "cancelPending"; orderId: string }
  | { type: "confirmDraft"; token: string }
  | { type: "agentCommand"; prompt: string }
  | { type: "asistenMulai"; teks: string }
  | { type: "asistenLihat"; id: string }
  | { type: "asistenHentikan"; id: string }
  | { type: "asistenJawab"; id: string; versi: number; nomor?: number; isi?: string | number; items?: { commodity: Commodity; kg: number }[] }
  | { type: "asistenKirim"; id: string; versi: number }
  | { type: "resepSimpan"; id?: string; name: string; portions: number; items: { commodity: Commodity; kg: number }[] }
  | { type: "resepHapus"; id: string }
  | { type: "resepRapikan"; teks: string }
  | { type: "reset" };

type RegisterBody =
  | {
      role: "pembeli";
      name: string;
      email: string;
      password: string;
      address: string;
      lat?: number;
      lng?: number;
    }
  | {
      role: "petani";
      name: string;
      email: string;
      password: string;
      groupId: string;
      village: string;
      landHa?: number;
      lat?: number;
      lng?: number;
      stock?: Partial<Record<Commodity, number>>;
    };

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 1024 * 1024) {
      throw new Error("Ukuran payload terlalu besar.");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return JSON.parse(raw) as T;
}

// Maksimal satu permintaan cuaca di latar. Jangan menulis kembali snapshot sebelum await.
let syncing = false;
const nextCheck = new Map<string, number>();
async function syncWeather() {
  if (syncing) return;
  syncing = true;
  try {
    const state=getState();
    const target=state.schedules.find(s => (nextCheck.get(s.id) ?? 0) <= Date.now() &&
      (!s.weatherUpdatedAt || Date.now()-Date.parse(s.weatherUpdatedAt) >= 6*3600000) &&
      s.items.some(i=> i.status !== "keluar" && !i.harvestedAt && Date.parse(i.plantDate)+86400000>Date.now()));
    if (!target) return;
    nextCheck.set(target.id,Date.now()+15*60000);
    const weather=await weatherForGroup(state,target.commodity,target.groupId);
    const latest=getState();
    const current=latest.schedules.find(s=>s.id===target.id && s.createdAt===target.createdAt);
    const start=latest.logs.length;
    if (current && refreshForecast(latest,current,weather)) {
      for (const entry of latest.logs.slice(start)) entry.reference=current.id;
      saveState(latest);
    }
  } catch {
    console.warn("Sinkronisasi cuaca tertunda, data terakhir dipertahankan.");
  } finally { syncing=false; }
}

export async function handleApiRequest(
  method: string,
  pathname: string,
  req: IncomingMessage,
): Promise<ApiResult> {
  const cookieHeader = req.headers.cookie;

  if (method === "GET" && pathname === "/api/health") {
    const state = getState();
    return {
      status: 200,
      body: {
        ok: true,
        service: "panenselaras-backend",
        weatherSource: state.weatherSource,
        geminiActive: GEMINI_ENABLED,
        timestamp: new Date().toISOString(),
      },
    };
  }

  if (method === "GET" && pathname === "/api/groups") {
    const state = getState();
    return {
      status: 200,
      body: {
        groups: state.groups.map((g) => ({ id: g.id, name: g.name, village: g.village })),
      },
    };
  }

  if (method === "GET" && pathname === "/api/auth/me") {
    const user = getAuthenticatedUser(cookieHeader);
    const state = getState();
    const groups = state.groups.map((g) => ({ id: g.id, name: g.name, village: g.village }));
    if (!user) {
      return { status: 401, body: { user: null, groups } };
    }
    return { status: 200, body: { user, groups } };
  }

  if (method === "POST" && pathname === "/api/auth/login") {
    let body: { email?: string; password?: string };
    try {
      body = await readJsonBody<{ email?: string; password?: string }>(req);
    } catch {
      return { status: 400, body: { error: "Format JSON tidak valid." } };
    }

    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";
    if (!email || !password) {
      return { status: 400, body: { error: "Email dan kata sandi wajib diisi." } };
    }

    const state = getState();
    const found = findUserByEmail(state, email);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      return { status: 401, body: { error: "Email atau kata sandi salah." } };
    }

    const user = toPublicUser(found);
    const token = signSessionToken(user);
    return {
      status: 200,
      body: { user, redirectTo: roleHomePath(user.role) },
      headers: { "Set-Cookie": buildSessionSetCookie(token) },
    };
  }

  if (method === "POST" && pathname === "/api/auth/register") {
    let body: RegisterBody;
    try {
      body = await readJsonBody<RegisterBody>(req);
    } catch {
      return { status: 400, body: { error: "Format JSON tidak valid." } };
    }

    if (!body.name?.trim() || !body.email?.trim() || !body.password || body.password.length < 4) {
      return { status: 400, body: { error: "Nama, email, dan kata sandi (minimal 4 karakter) wajib diisi." } };
    }

    try {
      const state = getState();
      let user;
      if (body.role === "pembeli") {
        if (!body.address?.trim()) {
          return { status: 400, body: { error: "Alamat usaha catering/pembeli wajib diisi." } };
        }
        user = registerBuyerAccount(state, {
          name: body.name,
          email: body.email,
          password: body.password,
          address: body.address,
          lat: Number.isFinite(body.lat) ? Number(body.lat) : -7.562,
          lng: Number.isFinite(body.lng) ? Number(body.lng) : 110.274,
        });
      } else if (body.role === "petani") {
        if (!body.groupId || !body.village?.trim()) {
          return { status: 400, body: { error: "Kelompok tani dan desa wajib dipilih." } };
        }
        const stockInput: Partial<Record<Commodity, number>> = {};
        for (const key of COMMODITY_KEYS) {
          const val = Number(body.stock?.[key]);
          stockInput[key] = Number.isFinite(val) && val >= 0 ? val : 80;
        }
        user = registerFarmerAccount(state, {
          name: body.name,
          email: body.email,
          password: body.password,
          groupId: body.groupId,
          village: body.village,
          landHa: Number.isFinite(body.landHa) ? Number(body.landHa) : 0.6,
          lat: Number.isFinite(body.lat) ? Number(body.lat) : -7.548,
          lng: Number.isFinite(body.lng) ? Number(body.lng) : 110.265,
          stock: stockInput,
        });
      } else {
        return { status: 400, body: { error: "Pilih peran Pembeli atau Petani." } };
      }

      const token = signSessionToken(user);
      return {
        status: 201,
        body: { user, redirectTo: roleHomePath(user.role) },
        headers: { "Set-Cookie": buildSessionSetCookie(token) },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal mendaftar akun.";
      return { status: 400, body: { error: message } };
    }
  }

  if (method === "POST" && pathname === "/api/auth/logout") {
    return {
      status: 200,
      body: { ok: true },
      headers: { "Set-Cookie": buildClearSessionSetCookie() },
    };
  }

  if (method === "GET" && pathname === "/api/state") {
    const user = getAuthenticatedUser(cookieHeader);
    if (!user) {
      return { status: 401, body: { error: "Silakan masuk terlebih dahulu." } };
    }
    const state = getState();
    if (processExpiredOrderDeadlines(state)) saveState(state);
    void syncWeather();
    return { status: 200, body: scopeStateForUser(state, user) };
  }

  if (method === "POST" && pathname === "/api/action") {
    const user = getAuthenticatedUser(cookieHeader);
    if (!user) {
      return { status: 401, body: { error: "Sesi berakhir. Silakan masuk kembali." } };
    }

    let body: ActionBody;
    try {
      body = await readJsonBody<ActionBody>(req);
    } catch {
      return { status: 400, body: { error: "Body JSON tidak valid." } };
    }

    try {
      let state = getState();
      if (processExpiredOrderDeadlines(state)) {
        saveState(state);
      }
      let agentNote: string | undefined;
      let setelahSimpan = () => {};
      let reference = "orderId" in body ? body.orderId : "scheduleId" in body ? body.scheduleId : "";
      let startLog = state.logs.length;
      async function addSchedule(commodity: Commodity, weeklyKg:number, yieldKgHa?:number) {
        if (!Number.isSafeInteger(weeklyKg) || weeklyKg <= 0 || weeklyKg > 1000000)
          throw new Error("Kebutuhan mingguan harus bilangan bulat positif.");
        const groupId = user?.role === "ketua" ? user.groupId : state.groups[0].id;
        const weather = await weatherForGroup(state,commodity,groupId);
        state=getState();
        if (!state.users.some(u=>u.id===user?.id)) throw new StateConflict();
        startLog=state.logs.length;
        const schedule=buildScheduleSync(state,{commodity,weeklyKg,yieldKgHa,buyerId:user?.buyerId,groupId}, weather);
        reference=schedule.id;
      }
      if (["contractDecision","quotaDecision","scheduleDecision"].includes(body.type) &&
          (!("approve" in body) || typeof body.approve !== "boolean")) throw new Error("Perlu keputusan eksplisit.");
      if (body.type === "shortfallDecision" && typeof body.accept !== "boolean") throw new Error("Konfirmasi tidak valid.");

      switch (body.type) {
        case "createOrder": {
          if (user.role !== "pembeli") {
            return {
              status: 403,
              body: { error: "Hanya akun Pembeli (Usaha Catering) yang dapat membuat pesanan." },
            };
          }
          if (!body.deliveryDate) {
            throw new Error("Tanggal kirim wajib diisi dengan benar.");
          }
          const created = createOrder(state, {
            commodity: body.commodity,
            totalKg: body.totalKg,
            pricePerKg: body.pricePerKg ?? (body.commodity && COMMODITIES[body.commodity]?.defaultPrice),
            items: body.items,
            deliveryDate: body.deliveryDate,
            buyerId: user.buyerId,
            responseWindowMinutes: body.responseWindowMinutes,
          });
          reference=created.id;
          break;
        }
        case "quotaDecision": {
          if (user.role !== "petani" || !user.farmerId) {
            return { status: 403, body: { error: "Hanya akun Petani yang dapat menyetujui/menolak kuotanya." } };
          }
          quotaDecision(
            state,
            body.orderId,
            user.farmerId,
            body.approve,
            body.acceptedKg,
            body.commodity,
            body.counterPricePerKg,
          );
          break;
        }
        case "shortfallDecision": {
          if (user.role !== "pembeli") {
            return {
              status: 403,
              body: { error: "Hanya Pembeli (Usaha Catering) pemilik pesanan yang dapat mengonfirmasi kekurangan stok." },
            };
          }
          const order = state.orders.find((o) => o.id === body.orderId);
          if (!order) throw new Error("Pesanan tidak ditemukan.");
          if (user.buyerId && order.buyerId !== user.buyerId) {
            return { status: 403, body: { error: "Pesanan ini bukan milik akun pembeli Anda." } };
          }
          buyerShortfallDecision(state, body.orderId, body.accept);
          break;
        }
        case "chairmanAcceptOrder": {
          if (user.role !== "ketua" || !user.groupId) {
            return { status: 403, body: { error: "Hanya Ketua Kelompok yang dapat menyetujui pesanan masuk." } };
          }
          const order = state.orders.find((o) => o.id === body.orderId);
          if (!order) throw new Error("Pesanan tidak ditemukan.");
          if (!activeGroupIdsForOrder(state, order).includes(user.groupId)) {
            return { status: 403, body: { error: "Pesanan ini tidak melibatkan kelompok tani Anda." } };
          }
          chairmanAcceptOrder(state, body.orderId, user.groupId);
          break;
        }
        case "chairmanSubmit": {
          if (user.role !== "ketua" || !user.groupId) {
            return { status: 403, body: { error: "Hanya Ketua Kelompok yang dapat mengajukan harga." } };
          }
          const order = state.orders.find((o) => o.id === body.orderId);
          if (!order) throw new Error("Pesanan tidak ditemukan.");
          if (!activeGroupIdsForOrder(state, order).includes(user.groupId)) {
            return { status: 403, body: { error: "Pesanan ini tidak melibatkan kelompok tani Anda." } };
          }
          chairmanSubmit(state, body.orderId, user.groupId, body.proposedPricePerKg, body.note, body.itemPrices);
          break;
        }
        case "chairmanNegotiate": {
          if (user.role !== "ketua" || !user.groupId) {
            return { status: 403, body: { error: "Hanya Ketua Kelompok yang dapat menegosiasikan harga." } };
          }
          const order = state.orders.find((o) => o.id === body.orderId);
          if (!order) throw new Error("Pesanan tidak ditemukan.");
          if (!activeGroupIdsForOrder(state, order).includes(user.groupId)) {
            return { status: 403, body: { error: "Pesanan ini tidak melibatkan kelompok tani Anda." } };
          }
          chairmanNegotiate(state, body.orderId, user.groupId, body.itemPrices ?? {}, body.note);
          break;
        }
        case "contractDecision": {
          if (user.role !== "pembeli") {
            return {
              status: 403,
              body: { error: "Hanya Pembeli (Usaha Catering) pemilik pesanan yang dapat menyetujui kontrak." },
            };
          }
          const order = state.orders.find((o) => o.id === body.orderId);
          if (!order) throw new Error("Pesanan tidak ditemukan.");
          if (user.buyerId && order.buyerId !== user.buyerId) {
            return { status: 403, body: { error: "Pesanan ini bukan milik akun pembeli Anda." } };
          }
          contractDecision(state, body.orderId, body.approve, body.feedback, body.expectedPrices, body.reject);
          break;
        }
        case "buyerNegotiateDecision": {
          if (user.role !== "pembeli") {
            return {
              status: 403,
              body: { error: "Hanya Pembeli (Usaha Catering) pemilik pesanan yang dapat memproses negosiasi harga." },
            };
          }
          const order = state.orders.find((o) => o.id === body.orderId);
          if (!order) throw new Error("Pesanan tidak ditemukan.");
          if (user.buyerId && order.buyerId !== user.buyerId) {
            return { status: 403, body: { error: "Pesanan ini bukan milik akun pembeli Anda." } };
          }
          buyerNegotiateDecision(
            state,
            body.orderId,
            body.decision,
            body.expectedPrices,
            body.feedback,
            body.groupId,
          );
          break;
        }
        case "advanceDelivery": {
          const order = state.orders.find((o) => o.id === body.orderId);
          if (!order) throw new Error("Pesanan tidak ditemukan.");
          if (user.role === "pembeli") {
            if (user.buyerId && order.buyerId !== user.buyerId) {
              return { status: 403, body: { error: "Pesanan ini bukan milik akun pembeli Anda." } };
            }
            if (body.nextStatus !== "diterima") {
              return { status: 403, body: { error: "Pembeli hanya mengonfirmasi penerimaan barang." } };
            }
            advanceDelivery(state, body.orderId, "diterima");
          } else if (user.role === "ketua" && user.groupId) {
            if (!activeGroupIdsForOrder(state, order).includes(user.groupId)) {
              return { status: 403, body: { error: "Pengiriman ini bukan untuk kelompok Anda." } };
            }
            if (body.nextStatus === "diterima") {
              return { status: 403, body: { error: "Konfirmasi diterima dilakukan oleh Pembeli Usaha Catering." } };
            }
            advanceDelivery(state, body.orderId, body.nextStatus, user.groupId);
          } else {
            return { status: 403, body: { error: "Anda tidak memiliki izin mengubah status pengiriman." } };
          }
          break;
        }
        case "registerLocation": {
          if (user.role === "pembeli") {
            registerLocation(state, {
              target: "buyer",
              lat: body.lat,
              lng: body.lng,
              label: body.label,
              buyerId: user.buyerId,
            });
          } else if (user.role === "petani" && user.farmerId) {
            registerLocation(state, {
              target: user.farmerId,
              lat: body.lat,
              lng: body.lng,
              label: body.label,
            });
          } else {
            return { status: 403, body: { error: "Hanya Pembeli atau Petani yang dapat mengubah titik lokasinya." } };
          }
          break;
        }
        case "updateStock": {
          if (user.role !== "petani" || !user.farmerId) {
            return { status: 403, body: { error: "Hanya Petani yang dapat memperbarui stok lahannya." } };
          }
          updateFarmerStock(state, user.farmerId, body.stock ?? {}, body.landHa, body.readyForHarvest);
          break;
        }
        case "ubahStok":
        case "pilihTanaman": {
          if (user.role !== "petani" || !user.farmerId) {
            return { status: 403, body: { error: "Hanya Petani yang dapat mengubah stoknya." } };
          }
          if (body.type === "ubahStok") ubahStok(state, user.farmerId, body.commodity, body.selisih);
          else pilihTanaman(state, user.farmerId, body.tanaman);
          break;
        }
        case "createSchedule": {
          if (user.role !== "pembeli" && user.role !== "ketua") {
            return { status: 403, body: { error: "Hanya Pembeli atau Ketua Kelompok yang dapat menyusun jadwal." } };
          }
          await addSchedule(body.commodity,body.weeklyKg,user.role==="ketua"?body.yieldKgHa:undefined);
          break;
        }
        case "approveSchedule":
        case "recordHarvest": {
          const schedule=state.schedules.find(s=>s.id===body.scheduleId);
          if (!schedule || schedule.revision!==body.revision) throw new StateConflict();
          if (body.type==="approveSchedule" && user.role==="ketua" && user.groupId) {
            approveSchedule(state,schedule,user.groupId);
          } else if (body.type==="recordHarvest" && user.role==="petani" && user.farmerId) {
            recordHarvest(state,schedule,user.farmerId,body.slotId,body.kg);
          } else return {status:403,body:{error:"Aksi tidak diizinkan."}};
          break;
        }
        case "cancelPending": {
          const order=state.orders.find(o=>o.id===body.orderId);
          if (!order || user.role!=="pembeli" || user.buyerId!==order.buyerId)
            return {status:403,body:{error:"Pesanan tidak tersedia."}};
          cancelPending(state,order,"Dibatalkan oleh pembeli sebelum persetujuan ketua selesai.");
          break;
        }
        case "scheduleDecision": {
          if (user.role !== "petani" || !user.farmerId) {
            return { status: 403, body: { error: "Hanya Petani yang dapat merespons jadwal tanamnya." } };
          }
          scheduleDecision(state, body.scheduleId, user.farmerId, body.approve,body.slotId,body.revision);
          break;
        }
        case "agentCommand": {
          if (user.role !== "pembeli") {
            return {
              status: 403,
              body: { error: "Perintah pengadaan agen AI hanya untuk akun Pembeli (Usaha Catering)." },
            };
          }
          if (!user.buyerId) throw new Error("Pembeli tidak ditemukan.");
          const { mode, trace, ...result } = await preview(state, body.prompt, user.buyerId);
          return {status:200,body:{_preview:result}};
        }
        case "confirmDraft": {
          if (user.role!=="pembeli" || !user.buyerId) return {status:403,body:{error:"Khusus pembeli."}};
          const draft=takeDraft(body.token,user.buyerId);
          if (draft.action==="order") {
            if (allocation(state,draft).join("|")!==draft.allocation.join("|")) throw new StateConflict();
            const order=createOrder(state,draft);
            order.submittedVia=draft.mode;
            reference=order.id;
          } else {
            await addSchedule(draft.items[0].commodity,draft.items[0].totalKg);
          }
          for (const step of [...draft.trace,"Pembeli menyetujui pratinjau "+reference]) {
            state.logs.push({id:++state.counters.log,time:new Date().toISOString(),tool:"jejak_agen",input:draft.mode,output:step});
          }
          agentNote=reference+" dikirim setelah konfirmasi.";
          break;
        }
        case "asistenMulai":
        case "asistenLihat":
        case "asistenHentikan":
        case "asistenJawab":
        case "asistenKirim":
        case "resepSimpan":
        case "resepHapus":
        case "resepRapikan": {
          if (user.role !== "pembeli" || !user.buyerId) return { status: 403, body: { error: "Khusus pembeli." } };
          if (body.type === "asistenMulai") return { status: 200, body: { _asisten: mulaiSesi(body.teks, user.buyerId) } };
          if (body.type === "asistenLihat") return { status: 200, body: { _asisten: lihatSesi(body.id, user.buyerId) } };
          if (body.type === "asistenHentikan") {
            hentikanSesi(body.id, user.buyerId);
            return { status: 200, body: { ok: true } };
          }
          if (body.type === "asistenJawab") {
            const jawaban = jawabSesi(state, user.buyerId, body);
            if (jawaban.simpan) saveState(state);
            jawaban.lanjut();
            return { status: 200, body: { _asisten: lihatSesi(body.id, user.buyerId) } };
          }
          if (body.type === "resepRapikan") return { status: 200, body: { _resep: rapikanResep(body.teks) } };
          if (body.type === "asistenKirim") {
            const hasil = kirimSesi(state, user.buyerId, body.id, body.versi);
            reference = hasil.orderId;
            setelahSimpan = hasil.selesai;
            agentNote = "Pesanan terkirim.";
          } else if (body.type === "resepSimpan") simpanResep(state, user.buyerId, body);
          else hapusResep(state, user.buyerId, body.id);
          break;
        }
        case "reset": {
          if (user.role !== "juri") {
            return { status: 403, body: { error: "Hanya akun Juri Audit yang dapat mereset data demo." } };
          }
          const fresh = resetState();
          clearDrafts();
          bersihkanAsisten();
          nextCheck.clear();
          return {
            status: 200,
            body: {
              ...scopeStateForUser(fresh, user),
              _agentNote: "Data demo dikembalikan ke kondisi awal.",
            },
          };
        }
        default:
          return { status: 400, body: { error: "Aksi tidak dikenal." } };
      }

      if (reference) for (const log of state.logs.slice(startLog)) log.reference=reference;
      saveState(state);
      setelahSimpan();
      const scoped = scopeStateForUser(state, user);
      return {
        status: 200,
        body: agentNote ? { ...scoped, _agentNote: agentNote } : scoped,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan.";
      return { status: err instanceof StateConflict ? 409 : err instanceof SesiHilang ? 410 : 400, body: { error: message } };
    }
  }

  return { status: 404, body: { error: `Endpoint tidak ditemukan: ${method} ${pathname}` } };
}
