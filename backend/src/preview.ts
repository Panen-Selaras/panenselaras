import { randomUUID } from "node:crypto";
import { createOrder, jakartaDate } from "./agent";
import { cariKelompokTerdekat } from "./tools";
import { COMMODITIES, COMMODITY_KEYS, formatRupiah, type AppState, type Commodity } from "./types";

type Line = {commodity: Commodity; totalKg: number; pricePerKg: number};
type Draft = {
  action: "order" | "schedule" | "stock"; items: Line[]; deliveryDate: string;
  buyerId: string; expires: number; mode: string; trace: string[]; allocation: string[];
};
const drafts = new Map<string,Draft>();
export const clearDrafts = () => drafts.clear();
const labels = new Map(COMMODITY_KEYS.map(k=>[COMMODITIES[k].label.toLowerCase(),k]));
for (const key of COMMODITY_KEYS) labels.set(key,key);
labels.set("cabe","cabai-rawit").set("cabai","cabai-rawit").set("cabe rawit","cabai-rawit");
const help = "Tulis misalnya “Cek stok tomat”, “Pesan 50 kg tomat besok” atau “Susun jadwal tanam 80 kg tomat per minggu”.";

function parse(prompt: string, buyerId: string): Draft {
  if (typeof prompt !== "string" || prompt.length > 500) throw new Error(help);
  let text = prompt.toLowerCase().trim().replace(/\s+/g," ").replace(/[.!?]$/,"");
  const stock = text.match(/^(?:(?:cek|lihat|berapa|tampilkan)[ _])?stoc?k (.+)$/);
  const schedule = /^(?:susun |buat )?jadwal tanam /.test(text);
  let deliveryDate = jakartaDate(7);
  if (stock) text = stock[1];
  else if (schedule) text = text.replace(/^(?:susun |buat )?jadwal tanam /,"").replace(/ per minggu$/,"");
  else {
    if (!/^(?:tolong )?(?:pesan|buat pesanan|beli) /.test(text) || prompt.trim().endsWith("?")) throw new Error(help);
    text = text.replace(/^(?:tolong )?(?:pesan|buat pesanan|beli) /,"").replace(/ untuk usaha catering$/,"");
    text = text.replace(/ (?:untuk |kirim |tanggal )?(hari ini|besok|lusa|\d{4}-\d\d-\d\d)$/,(_,v:string)=>{
      deliveryDate = v.includes("-") ? v : jakartaDate(["hari ini","besok","lusa"].indexOf(v)); return "";
    });
  }
  if (!stock && !schedule && /(?:^|\s)(?:-\d+|0+|\d*[.,]\d+)\s*kg\b/.test(text)) {
    throw new Error("Pesanan minimal 1 kg per bahan. Gunakan kilogram bulat.");
  }
  const items:Line[] = [];
  for (let part of text.split(/\s*(?:,\s*(?:dan )?|;|&|\bdan\b)\s*/)) {
    const price = part.match(/ (?:harga |@ ?)?(?:rp\.?\s*)?(\d{1,3}(?:\.\d{3})+|\d{4,8})(?:\/kg| per kg)?$/);
    if (price && !schedule && !stock) part=part.slice(0,price.index);
    const amount = part.match(/^(\d+) ?kg (.+)$/) ?? part.match(/^(.+) (\d+) ?kg$/);
    if (!stock && !amount) throw new Error(help);
    const first = amount && /^\d+$/.test(amount[1]);
    const commodity = labels.get(amount ? amount[first?2:1] : part);
    const totalKg = amount ? Number(amount[first?1:2]) : 0;
    if (!commodity || items.some(i=>i.commodity===commodity) || (!stock && (!Number.isSafeInteger(totalKg) || totalKg < 1 || totalKg>1000000))) throw new Error(help);
    items.push({commodity,totalKg,pricePerKg:price ? Number(price[1].replace(/\./g,"")) : COMMODITIES[commodity].defaultPrice});
  }
  if (schedule && items.length !== 1) throw new Error(help);
  return {items, buyerId, deliveryDate, action:stock?"stock":schedule?"schedule":"order", mode:"Aturan lokal", trace:[], allocation:[], expires:Date.now()+300000};
}

function ranks(state: AppState, draft: Draft, item: Line) {
  const buyer = state.buyers.find(b=>b.id===draft.buyerId);
  if (!buyer) throw new Error("Pembeli tidak ditemukan.");
  return cariKelompokTerdekat(buyer,state.groups,state.farmers,item.commodity,[],state.orders);
}

export function allocation(state:AppState,draft:Draft) {
  return draft.items.flatMap(item=>{
    let remaining=item.totalKg;
    return ranks(state,draft,item).flatMap(k=>{
      const kg=Math.min(remaining,k.totalStokKg);
      remaining-=kg;
      return kg ? [COMMODITIES[item.commodity].label+" • "+k.group.name+" • "+kg+" kg"] : [];
    });
  });
}

// Stok bersih setelah reservasi. Hanya jumlah agregat yang dikirim ke perencana.
function checkStock(state: AppState, draft: Draft, includeBackup = false) {
  return draft.items.map(item => {
    const groups = ranks(state, draft, item);
    const available = includeBackup
      ? groups.reduce((sum, group) => sum + group.totalStokKg, 0)
      : groups[0]?.totalStokKg ?? 0;
    return {
      commodity: item.commodity,
      available,
      shortfall: Math.max(0, item.totalKg - available),
    };
  });
}

// Model hanya menerima kebutuhan yang sudah divalidasi dan jumlah agregat tanpa identitas.
async function plan(state: AppState, draft: Draft, key: string) {
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  if (!/^[a-z0-9.-]+$/.test(model)) throw new Error("Model");
  const contents:unknown[]=[{role:"user",parts:[{text:
    "Rencanakan pengadaan "+JSON.stringify(draft.items.map(i=>[i.commodity,i.totalKg]))+
    ". Panggil satu fungsi per langkah. Cek stok terdekat, cari cadangan hanya jika kurang, lalu ajukan draf. Jangan membuat angka sendiri."}]}];
  const functionDeclarations = [
    {name:"cek_stok",description:"Baca stok kelompok terdekat dan hitung kekurangan."},
    {name:"cari_cadangan",description:"Jika kurang, cari stok kelompok lain dari yang terdekat."},
    {name:"ajukan_draf",description:"Setelah stok cukup, hitung pembagian untuk ditinjau pembeli."}
  ];
  const signal = AbortSignal.timeout(15000);
  let expected = "cek_stok";
  for (let turn=0;turn<3;turn++) {
    const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent", {
      method:"POST",signal,headers:{"Content-Type":"application/json","x-goog-api-key":key},
      body:JSON.stringify({contents,tools:[{functionDeclarations}],toolConfig:{functionCallingConfig:{mode:"ANY"}}})
    });
    if (!response.ok) throw new Error("Layanan");
    const result=await response.json() as {candidates?:{content?:{parts?:{functionCall?:{name:string;id?:string}}[]}}[]};
    const content=result.candidates?.[0]?.content;
    const calls=content?.parts?.flatMap(p=>p.functionCall?[p.functionCall]:[]) ?? [];
    if (calls.length!==1 || calls[0].name!==expected) throw new Error("Urutan");
    const {name,id}=calls[0];
    if (name==="ajukan_draf") {
      draft.allocation=allocation(state,draft);
      draft.trace.push(name+" • "+draft.allocation.join(", "));
      draft.mode="Gemini / "+model;
      return;
    }
    const rows = checkStock(state, draft, name === "cari_cadangan");
    draft.trace.push(name+" • "+rows.map(r=>r.commodity+" tersedia "+r.available+" kg, kurang "+r.shortfall+" kg").join(", "));
    expected=rows.some(r=>r.shortfall>0)?"cari_cadangan":"ajukan_draf";
    contents.push(content,{role:"user",parts:[{functionResponse:{name,id,response:{rows}}}]});
  }
  throw new Error("Batas langkah");
}

export async function preview(state: AppState, prompt:string, buyerId:string, key=process.env.GEMINI_API_KEY) {
  const d=parse(prompt,buyerId);
  const lines=d.items.map(i=>COMMODITIES[i.commodity].label+" "+i.totalKg+" kg");
  if (d.action==="stock") {
    const stock=d.items.flatMap(i=>ranks(state,d,i).map(k=>
      COMMODITIES[i.commodity].label+" • "+k.group.name+" • "+k.totalStokKg+" kg"));
    return {mode:d.mode, summary:"Stok siap pesan",details:stock};
  }
  if (d.action==="order") {
    // Validasi dengan logika yang sama pada salinan, tanpa reservasi di penyimpanan.
    createOrder(structuredClone(state),d);
    if (key) {
      try { await plan(state,d,key); }
      catch {d.mode="Aturan lokal (Gemini tidak menuntaskan rencana)";d.trace.push("Perhitungan dilanjutkan dengan aturan lokal.");}
    }
    if (!d.allocation.length) d.allocation=allocation(state,d);
  }
  for (const [id,old] of drafts) if (old.expires<=Date.now() || old.buyerId===buyerId) drafts.delete(id);
  const token=randomUUID();
  drafts.set(token,d);
  const details=d.action==="order"?[
    ...d.items.map(i=>COMMODITIES[i.commodity].label+" • "+i.totalKg+" kg × "+formatRupiah(i.pricePerKg)),
    "Total "+formatRupiah(d.items.reduce((n,i)=>n+i.totalKg*i.pricePerKg,0))+" • kirim "+d.deliveryDate+" WIB",
    ...d.allocation
  ]:[lines[0]+" per minggu • "+state.groups[0].name,"Usulan akan dikirim untuk ditinjau petani dan ketua."];
  const stockChecks = d.action === "order" ? checkStock(state, d).map((row, index) => ({
    label: COMMODITIES[row.commodity].label,
    requestedKg: d.items[index].totalKg,
    availableKg: row.available,
    backupKg: row.shortfall,
  })) : undefined;
  return {token,mode:d.mode,stockChecks,summary:d.action==="order"?"Tinjau pesanan":"Tinjau jadwal tanam",details,trace:d.trace};
}

export function takeDraft(token:string,buyerId:string) {
  const draft=drafts.get(token);
  if (!draft || draft.buyerId!==buyerId || draft.expires<=Date.now()) throw new Error("Pratinjau sudah dipakai atau kedaluwarsa. Tinjau ulang.");
  drafts.delete(token);
  return draft;
}
