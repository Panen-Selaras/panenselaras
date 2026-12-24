const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{Readable}=require("node:stream");
const temp=fs.mkdtempSync(path.join(os.tmpdir(),"ps-test-"));
process.chdir(temp);
delete process.env.GEMINI_API_KEY;
delete process.env.SESSION_SECRET;
const offline=async()=>({ok:false});
global.fetch=offline;
const a=require("../dist/agent"), store=require("../dist/store"),t=require("../dist/tools");
const {handleApiRequest}=require("../dist/routes"),{signSessionToken,SESSION_COOKIE}=require("../dist/auth");
const seed=store.getState();
const fresh=()=>structuredClone(seed);
const kg=(s,c)=>s.farmers.reduce((n,f)=>n+t.availableFarmerStock(f,c,s.orders),0);
const act=async(body,role="pembeli")=>{
 const req=Readable.from([Buffer.from(JSON.stringify(body))]);
 req.headers={cookie:SESSION_COOKIE+"="+signSessionToken(seed.users.find(u=>u.role===role))};
 return handleApiRequest("POST","/api/action",req);
};
test("Cuaca lambat tidak menimpa order baru",async()=>{
 let resolve,start;
 const ready=new Promise(r=>start=r);
 global.fetch=()=>new Promise(r=>{resolve=r;start()});
 const pending=act({type:"createSchedule",commodity:"tomat",weeklyKg:40});
 await ready;
 const order=await act({type:"createOrder",commodity:"tomat",totalKg:10,deliveryDate:a.jakartaDate(4)});
 resolve({ok:false});
 const sched=await pending;
 global.fetch=offline;
 assert.deepEqual([order.status,sched.status],[200,200]);
 const s=store.getState();
 assert.deepEqual([s.orders.length,s.schedules.length],[2,2]);
 const stale=store.getState();
 store.saveState(s);
 assert.throws(()=>store.saveState(stale),store.StateConflict);
});
test("Pertanyaan dan instruksi ambigu tidak memesan",async()=>{
 const before=store.getState();
 for(const prompt of ["Halo","Pesan tomat","Pesan 10 kg durian","Pesan 1,5 kg tomat","jangan pesan 5 kg tomat","Pesan 10 kg tomat hari Selasa","Pesan 2 kg tomat?"]){
  assert.equal((await act({type:"agentCommand",prompt})).status,400,prompt);
 }
 const r=await act({type:"agentCommand",prompt:"Cek stok tomat"});
 for(const prompt of ["cek_stock tomat","cek_stok tomat","Cek stock tomat"]){
   const check=await act({type:"agentCommand",prompt});
   assert.deepEqual(check.body._preview, r.body._preview);
 }
 assert.equal(r.body._preview.token,undefined);
 assert.match(r.body._preview.details[0],/Tomat/);
 assert.deepEqual(store.getState(),before);
});
test("Pratinjau satu kali, tanggal WIB, harga dan bahan majemuk",async()=>{
 const req=await act({type:"agentCommand",prompt:"Pesan 15 kg tomat Rp14.000, 20 kg wortel dan 10 kg buncis besok"});
 assert.equal(req.status,200,JSON.stringify(req.body));
 const command={type:"confirmDraft",token:req.body._preview.token};
 assert.equal((await act(command,"petani")).status,403);
 const r=await act(command);assert.equal(r.status,200);
 assert.doesNotMatch(r.body._agentNote,/Gemini|lokal|gemini-/);
 const o=r.body.orders[0];
 assert.equal(o.deliveryDate,a.jakartaDate(1));assert.equal(o.items.length,3);assert.equal(o.items[0].pricePerKg,14000);
 assert.equal((await act(command)).status,400);
});
test("Penerimaan kelompok cadangan harus eksplisit",()=>{
 const s=fresh(),o=s.orders[0];
 a.chairmanAcceptOrder(s,o.id,o.primaryGroupId);
 for(const f of ["slamet","rina"])a.quotaDecision(s,o.id,f,false);
 assert.equal(o.status,"menunggu-persetujuan-ketua");
 const next=s.groups[1].id;
 assert.equal(o.groupSubmissions[next].orderAccepted,false);
 assert.throws(()=>a.quotaDecision(s,o.id,"budi",true));
 a.chairmanAcceptOrder(s,o.id,next);
 assert.equal(o.status,"menunggu-kuota");
 assert.ok(o.quotas.filter(q=>q.status==="menunggu").every(q=>q.deadlineAt));
});
test("Pembatalan dan kedaluwarsa melepaskan 100 kg satu kali",()=>{
 for (const cancel of [true,false]){
 const s=fresh(),before=kg(s,"tomat");
 const o=a.createOrder(s,{commodity:"tomat",totalKg:100,deliveryDate:a.jakartaDate(7)});
 assert.equal(kg(s,"tomat"),before-100);
 if(cancel)a.cancelPending(s,o,"Batal");else {o.chairDeadlineAt=new Date(0).toISOString();assert.ok(a.processExpiredOrderDeadlines(s));}
 assert.equal(kg(s,"tomat"),before);assert.equal(a.processExpiredOrderDeadlines(s),false);
 }
});
test("Slot ganda, revisi, validasi ketua dan panen satu kali",()=>{
 const s=fresh(),j=s.schedules[0],first=j.items[0];
 a.scheduleDecision(s,j.id,first.farmerId,false,first.slotId,j.revision);
 const moved=j.items.at(-1);
 assert.equal(moved.farmerId,"rina");
 assert.throws(()=>a.scheduleDecision(s,j.id,"rina",true,moved.slotId,1));
 for(const it of j.items.filter(i=>i.status==="menunggu").reverse())a.scheduleDecision(s,j.id,it.farmerId,true,it.slotId,j.revision);
 assert.equal(j.status,"menunggu");assert.throws(()=>a.approveSchedule(s,j,s.groups[1].id));
 a.approveSchedule(s,j,j.groupId);assert.equal(j.status,"disetujui");
 const before=kg(s,j.commodity);
 assert.throws(()=>a.recordHarvest(s,j,"rina",moved.slotId,30));
 moved.harvestDate=a.jakartaDate();
 a.recordHarvest(s,j,"rina",moved.slotId,30);assert.equal(kg(s,j.commodity),before+30);
 assert.throws(()=>a.recordHarvest(s,j,"rina",moved.slotId,30));
});
test("Cuaca baru membatalkan persetujuan hanya untuk slot terdampak",()=>{
 const s=fresh(),j=s.schedules[0];
 for(const i of j.items)i.status="disetujui";
 a.approveSchedule(s,j,j.groupId);
 const it=j.items[0];it.plantDate=a.jakartaDate(1);
 const forecast=t.ambilPrakiraanCuaca(12,"tomat");
 forecast[0]={...forecast[0],source:"open-meteo",condition:"hujan-lebat"};
 a.refreshForecast(s,j,{source:"open-meteo",items:forecast});
 assert.equal(it.status,"menunggu");assert.equal(j.items[1].status,"disetujui");
 assert.equal(j.chairApprovedAt,undefined);assert.ok(it.previousPlantDate);
});
test("500 kg kentang lintas desa sampai diterima, tanpa potong stok ganda",()=>{
 const s=fresh(),c="kentang",before=kg(s,c);
 const o=a.createOrder(s,{commodity:c,totalKg:500,deliveryDate:a.jakartaDate(2)});
 const groups=Object.keys(o.groupSubmissions);assert.equal(groups.length,2);
 for(const g of groups)a.chairmanAcceptOrder(s,o.id,g);
 for(const q of o.quotas)a.quotaDecision(s,o.id,q.farmerId,true,undefined,c);
 for(const g of groups)a.chairmanSubmit(s,o.id,g,o.pricePerKg);
 a.contractDecision(s,o.id,true);assert.throws(()=>a.advanceDelivery(s,o.id,"diterima"));
 for(const g of groups){a.advanceDelivery(s,o.id,"dijemput",g);a.advanceDelivery(s,o.id,"dalam-perjalanan",g)}
 a.advanceDelivery(s,o.id,"diterima");assert.throws(()=>a.advanceDelivery(s,o.id,"diterima"));
 assert.equal(kg(s,c),before-500);
});
test("Cek stok memakai stok bersih per bahan dan menyembunyikan jejak teknis",async()=>{
 const state=store.getState();
 const prompt="Pesan 80 kg cabai rawit, 120 kg tomat, dan 90 kg wortel";
 const response=await act({type:"agentCommand",prompt});
 assert.equal(response.status,200);
 const d=response.body._preview;
 assert.equal(d.stockChecks.length,3);
 const keys=["cabai-rawit","tomat","wortel"];
 const labels=["Cabai Rawit","Tomat","Wortel"];
 for(const [i,key] of keys.entries()){
   const first=t.cariKelompokTerdekat(state.buyer,state.groups,state.farmers,key,[],state.orders)[0];
   const requestedKg=[80,120,90][i];
   assert.deepEqual(d.stockChecks[i],{label:labels[i],availableKg:first.totalStokKg,requestedKg,
     backupKg:Math.max(0,requestedKg-first.totalStokKg)});
 }
 assert.doesNotMatch(JSON.stringify(d),/cek_stok|ajukan_draf|Gemini|Aturan lokal|"(mode|trace)"/);
 assert.deepEqual(store.getState(),state);
});
test("Simulasi model bertahap meminta cadangan lalu draf; kegagalan ditandai",async()=>{
 const {preview}=require("../dist/preview");
 const calls=["cek_stok","cari_cadangan","ajukan_draf"];
 const contents=[];
 global.fetch=async(url,opts)=>{contents.push(JSON.parse(opts.body).contents);return {ok:true,json:async()=>({candidates:[{content:{role:"model",parts:[{functionCall:{name:calls.shift()}}]}}]})}};
 const s=fresh();
 const draft=await preview(s,"Pesan 500 kg kentang",s.buyer.id,"simulasi");
 assert.equal(draft.trace.length,3);
 assert.deepEqual(draft.stockChecks,[{label:"Kentang",requestedKg:500,availableKg:470,backupKg:30}]);
 assert.equal(contents[1].at(-1).parts[0].functionResponse.response.rows[0].shortfall,30);
 global.fetch=offline;
 const fallback=await preview(s,"Pesan 500 kg kentang",s.buyer.id,"simulasi");
 assert.match(fallback.mode,/lokal/);
 assert.deepEqual(fallback.stockChecks,draft.stockChecks);
});
test.after(()=>{process.chdir(os.tmpdir());fs.rmSync(temp,{recursive:true,force:true})});
test("Luas lahan membatasi proyeksi dan penolakan satu kelompok menghalangi validasi",()=>{
 const s=fresh(), j=a.buildScheduleSync(s,{commodity:"tomat",weeklyKg:200,yieldKgHa:100},{source:"estimasi",items:t.ambilPrakiraanCuaca(12,"tomat")});
 assert.equal(j.items[0].kg,80);
 const week=j.items[0].plantWeek;
 for(let i=0;i<4;i++){
   const item=j.items.find(x=>x.status==="menunggu"&&x.plantWeek===week);
   assert.equal(item.kg,Math.floor(100*s.farmers.find(f=>f.id===item.farmerId).landHa));
   a.scheduleDecision(s,j.id,item.farmerId,false,item.slotId,j.revision);
 }
 assert.ok(j.coverageNote);
 for(const i of j.items.filter(i=>i.status==="menunggu")) a.scheduleDecision(s,j.id,i.farmerId,true,i.slotId,j.revision);
 assert.throws(()=>a.approveSchedule(s,j,j.groupId));
});
test("Empat contoh portal dan konfirmasi via API, tanpa efek ganda",async()=>{
 for(const prompt of ["Cek stok tomat","Pesan 80 kg cabai rawit, 120 kg tomat, dan 90 kg wortel","Susun jadwal tanam bawang merah 90 kg per minggu","Pesan 500 kg kentang"]){
 const before=store.getState().orders.length;
 const response=await act({type:"agentCommand",prompt});
 assert.equal(response.status,200,response.body.error);
 const token=response.body._preview.token;
 assert.equal(store.getState().orders.length,before);
 if(prompt.includes("kentang")){
 assert.equal((await act({type:"confirmDraft",token},"juri")).status,403);
 const result=await act({type:"confirmDraft",token});
 assert.equal(result.status,200,result.body.error);
 assert.equal(store.getState().orders.length,before+1);
 assert.notEqual((await act({type:"confirmDraft",token})).status,200);
 assert.equal(store.getState().orders.length,before+1);
 }
 }
});
test("Penolakan negosiasi tetap masuk riwayat dan melepas stok",()=>{
 const s=fresh(),before=kg(s,"tomat");
 const o=a.createOrder(s,{commodity:"tomat",totalKg:100,deliveryDate:a.jakartaDate(2)});
 for(const g of Object.keys(o.groupSubmissions))a.chairmanAcceptOrder(s,o.id,g);
 for(const q of o.quotas)a.quotaDecision(s,o.id,q.farmerId,true,undefined,"tomat");
 for(const g of Object.keys(o.groupSubmissions))a.chairmanSubmit(s,o.id,g,o.pricePerKg);
 a.contractDecision(s,o.id,false,undefined,undefined,true);
 assert.equal(s.orders.find(x=>x.id===o.id)?.status,"gagal");
 assert.equal(kg(s,"tomat"),before);
});
test("Kedaluwarsa bersamaan tidak menghilangkan keputusan pembeli untuk pasokan parsial",()=>{
 const s=fresh(),o=a.createOrder(s,{items:[{commodity:"kentang",totalKg:470},{commodity:"tomat",totalKg:10}],deliveryDate:a.jakartaDate(2)});
 for(const g of Object.keys(o.groupSubmissions))a.chairmanAcceptOrder(s,o.id,g);
 for(const q of o.quotas)q.deadlineAt=new Date(0).toISOString();
 assert.ok(a.processExpiredOrderDeadlines(s));
 assert.equal(o.status,"menunggu-konfirmasi-pembeli");
 assert.equal(o.shortfallKg,200);
 a.buyerShortfallDecision(s,o.id,true);
 assert.equal(o.status,"menunggu-persetujuan-ketua");assert.equal(o.totalKg,280);
});
test("Cuaca sebagian tidak melabeli pekan tidak lengkap sebagai prakiraan",async()=>{
 const row=Array(14).fill(1);
 global.fetch=async()=>({ok:true,json:async()=>({daily:{weather_code:row,temperature_2m_max:row,precipitation_sum:row.slice(0,10)}})});
 const forecast=await t.ambilPrakiraanCuacaLive(0,0,12,"tomat");
 assert.equal(forecast.items[0].source,"open-meteo");
 assert.equal(forecast.items[1].source,"estimasi");global.fetch=offline;
});

test("Minimal 1 kg per bahan melalui formulir dan asisten, tanpa pembulatan",async()=>{
 const state=store.getState(), deliveryDate=a.jakartaDate(5);
 const base={type:"createOrder",deliveryDate};
 for(const totalKg of [0,-1,0.1,0.99,1.5]){
   const item={commodity:"tomat",totalKg};
   for(const req of [{...base,...item},{...base,items:[{commodity:"wortel",totalKg:2},item]}]){
     const r=await act(req);
     assert.equal(r.status,400);
     assert.match(r.body.error,/minimal 1 kg/i);
   }
 }
 for(const prompt of ["Pesan 0 kg tomat","Pesan 0,5 kg tomat","Pesan 5 kg wortel dan tomat 0.9 kg"]){
   const r=await act({type:"agentCommand",prompt});
   assert.equal(r.status,400);
   assert.match(r.body.error,/minimal 1 kg/i);
 }
 assert.deepEqual(store.getState(),state);
 const draft=await act({type:"agentCommand",prompt:"Pesan 1 kg tomat"});
 assert.equal(draft.status,200);
 const o=a.createOrder(fresh(),{commodity:"tomat",totalKg:1,deliveryDate});
 assert.equal(o.totalKg,1);
 assert.equal(o.quotas.length,1);
 assert.equal(o.quotas[0].kg,1);
});

test("Pengalihan penuh memindahkan tugas persetujuan ke ketua cadangan",()=>{
 const {scopeStateForUser}=require("../dist/scope");
 const s=fresh(),o=s.orders[0],primary=o.primaryGroupId,backup=s.groups[1].id;
 const visible=gid=>scopeStateForUser(s,s.users.find(u=>u.role==="ketua"&&u.groupId===gid)).orders.find(it=>it.id===o.id);
 a.chairmanAcceptOrder(s,o.id,primary);
 for(const q of o.quotas) q.deadlineAt=new Date(0).toISOString();
 assert.ok(a.processExpiredOrderDeadlines(s));
 assert.equal(visible(primary),undefined);
 assert.equal(visible(backup).totalKg,200);
 assert.equal(o.totalKg,200);
 assert.throws(()=>a.chairmanAcceptOrder(s,o.id,primary));
 a.chairmanAcceptOrder(s,o.id,backup);
 assert.equal(o.status,"menunggu-kuota");
});
test("Ketua tidak mendapat bahan 0 kg meski masih menangani bahan lain",()=>{
 const {scopeStateForUser}=require("../dist/scope");
 const s=fresh(),o=a.createOrder(s,{items:[{commodity:"tomat",totalKg:20},{commodity:"wortel",totalKg:1}],deliveryDate:a.jakartaDate(2)});
 const chair=s.users.find(u=>u.role==="ketua"&&u.groupId===o.primaryGroupId);
 for(const q of o.quotas.filter(q=>q.commodity==="tomat")){q.kg=0;q.status="keluar"}
 const visible=()=>scopeStateForUser(s,chair).orders.find(it=>it.id===o.id);
 assert.deepEqual(visible().items.map(i=>i.commodity),["wortel"]);
 assert.equal(visible().totalKg,1);
 for(const q of o.quotas) q.kg=0;
 assert.equal(visible(),undefined);
 assert.throws(()=>a.chairmanAcceptOrder(s,o.id,chair.groupId));
 o.quotas=[];
 assert.equal(visible(),undefined);
});
