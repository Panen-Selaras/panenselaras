const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{Readable}=require("node:stream");
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(),"ps-stok-")));
delete process.env.GEMINI_API_KEY;
delete process.env.SESSION_SECRET;
global.fetch=async()=>({ok:false});
const store=require("../dist/store"),t=require("../dist/tools"),{COMMODITY_KEYS}=require("../dist/types");
const {handleApiRequest}=require("../dist/routes"),{signSessionToken,SESSION_COOKIE}=require("../dist/auth");
const akun=store.getState().users.find(u=>u.role==="petani");
const act=(body,user=akun)=>{
 const req=Readable.from([Buffer.from(JSON.stringify(body))]);
 req.headers={cookie:SESSION_COOKIE+"="+signSessionToken(user)};
 return handleApiRequest("POST","/api/action",req);
};
const saya=()=>store.getState().farmers.find(f=>f.id===akun.farmerId);
const siapkan=(ubah)=>{const s=store.getState();ubah(s.farmers.find(f=>f.id===akun.farmerId),s);store.saveState(s)};

test("Tambah dan kurangi dihitung dari stok terbaru",async()=>{
 siapkan(f=>{f.stock.bayam=100;f.stockUpdatedAt="2026-01-01T00:00:00Z"});
 assert.equal((await act({type:"ubahStok",commodity:"bayam",selisih:20})).status,200);
 siapkan(f=>{f.stock.bayam+=5});
 assert.equal((await act({type:"ubahStok",commodity:"bayam",selisih:-15})).status,200);
 assert.equal(saya().stock.bayam,110);
 assert.ok(saya().stockUpdatedAt>"2026-01-02");
});
test("Tidak bisa mengurangi yang sudah dipesan atau mengisi angka aneh",async()=>{
 const s=store.getState();
 const c=COMMODITY_KEYS.find(k=>t.reservedFarmerStock(akun.farmerId,k,s.orders)>0);
 assert.ok(c,"data awal punya pesanan");
 const dipesan=t.reservedFarmerStock(akun.farmerId,c,s.orders);
 siapkan(f=>{f.stock[c]=dipesan+3});
 const r=await act({type:"ubahStok",commodity:c,selisih:-4});
 assert.equal(r.status,400);assert.match(r.body.error,/paling banyak dikurangi 3 kg/);
 for(const selisih of [0,1.5,"5",null,2e6]) assert.equal((await act({type:"ubahStok",commodity:c,selisih})).status,400,String(selisih));
 assert.equal((await act({type:"ubahStok",commodity:"durian",selisih:5})).status,400);
 assert.equal(saya().stock[c],dipesan+3);
 assert.equal((await act({type:"ubahStok",commodity:c,selisih:-3})).status,200);
});
test("Mengubah stok tidak mengubah kesiapan panen",async()=>{
 siapkan(f=>{f.readyForHarvest=false});
 await act({type:"ubahStok",commodity:"bayam",selisih:1});
 assert.equal(saya().readyForHarvest,false);
 siapkan(f=>{f.readyForHarvest=true});
});
test("Pilih tanaman: yang masih berstok tetap tampil",async()=>{
 siapkan(f=>{for(const k of COMMODITY_KEYS)f.stock[k]=0;f.stock.tomat=10});
 const s=store.getState();
 const wajib=COMMODITY_KEYS.filter(k=>k==="tomat"||t.reservedFarmerStock(akun.farmerId,k,s.orders)>0);
 assert.equal((await act({type:"pilihTanaman",tanaman:wajib.filter(k=>k!=="tomat").concat("bayam")})).status,400);
 assert.equal((await act({type:"pilihTanaman",tanaman:["durian",...wajib]})).status,400);
 assert.equal((await act({type:"pilihTanaman",tanaman:"tomat"})).status,400);
 const r=await act({type:"pilihTanaman",tanaman:["kangkung",...wajib,"kangkung"]});
 assert.equal(r.status,200);
 assert.deepEqual(saya().tanaman,COMMODITY_KEYS.filter(k=>k==="kangkung"||wajib.includes(k)));
 assert.equal((await act({type:"ubahStok",commodity:"buncis",selisih:4})).status,200);
 assert.ok(saya().tanaman.includes("buncis"));
});
test("Peran lain tidak bisa mengubah stok, dan pilihan tanaman tidak terlihat pembeli",async()=>{
 const users=store.getState().users;
 for(const role of ["pembeli","ketua","juri"]){
  const u=users.find(x=>x.role===role);
  assert.equal((await act({type:"ubahStok",commodity:"tomat",selisih:5},u)).status,403);
  assert.equal((await act({type:"pilihTanaman",tanaman:["tomat"]},u)).status,403);
 }
 const {scopeStateForUser}=require("../dist/scope");
 assert.ok(scopeStateForUser(store.getState(),users.find(u=>u.role==="pembeli")).farmers.every(f=>f.tanaman===undefined));
});
