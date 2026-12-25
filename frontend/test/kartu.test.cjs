const test = require("node:test");
const assert = require("node:assert/strict");
const { susunKartu, berlaku, kunciDraf, kgSah, hargaSah, jangkauanHarga, statusPesanan, gabungCatatan } = require("../.uji/kartu.js");
const { WARNA } = require("../.uji/warna.js");

const KINI = new Date("2026-12-24T03:00:00Z");
const item = (commodity, totalKg, pricePerKg) => ({ commodity, totalKg, pricePerKg, proposedPricePerKg: pricePerKg });
const kuota = (commodity, kg, lain = {}) => ({ farmerId: "f1", commodity, kg, status: "menunggu", ...lain });
const pesanan = (lain = {}) => ({
  id: "ORD-1", buyerId: "b1", commodity: "bayam", items: [item("bayam", 60, 6000)], totalKg: 60, pricePerKg: 6000,
  proposedPricePerKg: 6000, deliveryDate: "2026-12-31", quotas: [], primaryGroupId: "g1", status: "menunggu-kuota",
  deliveryStatus: "belum", revision: 1, createdAt: "2026-12-24T01:00:00Z", ...lain,
});
const jadwal = (lain = {}, giliran = [{}]) => ({
  id: "JDW-1", buyerId: "b1", commodity: "bawang-merah", weeklyKg: 90, weather: [], status: "menunggu", revision: 2,
  createdAt: "2026-12-24T01:00:00Z",
  items: giliran.map((g, i) => ({ slotId: "s" + i, farmerId: "f" + (i + 1), plantWeek: i + 1, plantDate: "2026-12-31",
    harvestDate: "2027-03-04", kg: 90, status: "menunggu", ...g })), ...lain,
});
const data = (role, orders = [], schedules = [], lain = {}) => ({
  user: { id: "u", role, name: "Uji", groupId: "g1" }, buyer: { id: "b1", name: "Catering Uji" },
  buyers: [{ id: "b1", name: "Catering Uji" }], groups: [{ id: "g1", name: "Tani Satu" }, { id: "g2", name: "Tani Dua" }],
  farmers: [], orders, schedules, notifications: [], logs: [], groupSupplySummary: [], ...lain,
});
const jenis = (s) => susunKartu(s, KINI).map((k) => k.jenis);
const sub = (lain = {}) => ({ g1: { groupId: "g1", status: "menunggu", itemPrices: {}, deliveryStatus: "belum", ...lain } });

test("petani: kuota menunggu menjadi kartu, yang sudah dijawab tidak", () => {
  const [k] = susunKartu(data("petani", [pesanan({ quotas: [kuota("cabai-rawit", 22, { pricePerKg: 45000, deadlineAt: "2026-12-24T05:00:00Z" })] })]), KINI);
  assert.equal(k.jenis, "kuota");
  assert.equal(k.tanya, "Sanggup berapa cabai?");
  assert.deepEqual([k.kg, k.harga, k.hargaCatering, k.batas], [22, 45000, undefined, "2026-12-24T05:00:00Z"]);
  assert.deepEqual(jenis(data("petani", [pesanan({ quotas: [kuota("bayam", 5, { status: "disetujui" })] })])), []);
  assert.deepEqual(jenis(data("petani", [pesanan({ status: "menunggu-ketua", quotas: [kuota("bayam", 5)] })])), []);
});

test("petani: harga harapan catering ikut di kartu kuota", () => {
  const [k] = susunKartu(data("petani", [pesanan({ buyerExpectedPrices: { bayam: 5000 }, quotas: [kuota("bayam", 5)] })]), KINI);
  assert.equal(k.hargaCatering, 5000);
});

test("petani: dua kuota dalam satu pesanan menjadi dua kartu dengan draf terpisah", () => {
  const k = susunKartu(data("petani", [pesanan({ quotas: [kuota("bayam", 5), kuota("tomat", 9)] })]), KINI);
  assert.equal(k.length, 2);
  assert.notEqual(kunciDraf(k[0]), kunciDraf(k[1]));
});

test("petani: giliran tanam menunggu, dan panen setelah tanggalnya tiba pada jadwal sah", () => {
  const [g] = susunKartu(data("petani", [], [jadwal()]), KINI);
  assert.equal(g.jenis, "giliran");
  assert.equal(g.tanya, "Tanam bawang 31 Desember?");
  assert.deepEqual([g.scheduleId, g.slotId, g.revision], ["JDW-1", "s0", 2]);
  const siap = { status: "disetujui", harvestDate: "2026-12-24" };
  assert.deepEqual(jenis(data("petani", [], [jadwal({ chairApprovedAt: "x" }, [siap])])), ["panen"]);
  assert.deepEqual(jenis(data("petani", [], [jadwal({}, [siap])])), []);
  assert.deepEqual(jenis(data("petani", [], [jadwal({ chairApprovedAt: "x" }, [{ ...siap, harvestedAt: "x" }])])), []);
  assert.deepEqual(jenis(data("petani", [], [jadwal({ chairApprovedAt: "x" }, [{ ...siap, harvestDate: "2026-12-25" }])])), []);
});

test("ketua: pesanan masuk sampai disetujui kelompoknya", () => {
  const o = (s) => pesanan({ status: "menunggu-persetujuan-ketua", chairDeadlineAt: "2026-12-24T04:00:00Z", groupSubmissions: s });
  const [k] = susunKartu(data("ketua", [o(sub())]), KINI);
  assert.equal(k.jenis, "terima");
  assert.equal(k.tanya, "Terima 60 kg bayam?");
  assert.equal(k.batas, "2026-12-24T04:00:00Z");
  assert.deepEqual(jenis(data("ketua", [o(sub({ orderAccepted: true }))])), []);
});

test("ketua: harga dimulai dari kesepakatan petani dan terkunci saat menunggu catering", () => {
  const q = [kuota("bayam", 40, { status: "disetujui", pricePerKg: 6500 }), kuota("tomat", 9, { status: "keluar" })];
  const o = (s) => pesanan({ status: "menunggu-ketua", quotas: q, groupSubmissions: s });
  const [k] = susunKartu(data("ketua", [o(sub())]), KINI);
  assert.equal(k.jenis, "harga");
  assert.deepEqual(k.harga, [{ commodity: "bayam", kg: 40, awal: 6500, petani: [6500], harapan: undefined }]);
  assert.deepEqual(jenis(data("ketua", [o(sub({ status: "diajukan" }))])), []);
  assert.deepEqual(jenis(data("ketua", [o(sub({ negotiationPendingBuyer: true }))])), []);
});

test("ketua: jadwal disahkan setelah semua petani menjawab", () => {
  const ya = { status: "disetujui" };
  assert.deepEqual(jenis(data("ketua", [], [jadwal({}, [ya, ya])])), ["sahkan"]);
  assert.deepEqual(jenis(data("ketua", [], [jadwal({}, [ya, {}])])), []);
  assert.deepEqual(jenis(data("ketua", [], [jadwal({ coverageNote: "kurang" }, [ya])])), []);
  assert.deepEqual(jenis(data("ketua", [], [jadwal({ chairApprovedAt: "x" }, [ya])])), []);
});

test("ketua: jemput lalu berangkat, kemudian selesai", () => {
  const o = (deliveryStatus) => pesanan({ status: "kontrak-terbit", deliveryStatus: "disiapkan", groupSubmissions: sub({ deliveryStatus }) });
  const tanya = (d) => susunKartu(data("ketua", [o(d)]), KINI).map((k) => k.tanya);
  assert.deepEqual(tanya("disiapkan"), ["Mulai jemput?"]);
  assert.deepEqual(tanya("belum"), ["Mulai jemput?"]);
  assert.deepEqual(tanya("dijemput"), ["Berangkat ke catering?"]);
  assert.deepEqual(tanya("dalam-perjalanan"), []);
});

test("catering: stok kurang", () => {
  const [k] = susunKartu(data("pembeli", [pesanan({ status: "menunggu-konfirmasi-pembeli",
    quotas: [kuota("bayam", 40, { status: "disetujui" }), kuota("bayam", 20, { status: "keluar" })] })]), KINI);
  assert.equal(k.jenis, "kurang");
  assert.equal(k.tanya, "Terima 40 dari 60 kg?");
  assert.equal(k.nilai, 240000);
});

test("catering: nego ketua, tetapi tidak dobel saat kontrak sudah siap", () => {
  const s = sub({ negotiationPendingBuyer: true, itemPrices: { bayam: 7000 }, note: "Hujan" });
  const [k] = susunKartu(data("pembeli", [pesanan({ groupSubmissions: s })]), KINI);
  assert.equal(k.jenis, "nego");
  assert.equal(k.tanya, "Bayam jadi Rp7.000, setuju?");
  assert.deepEqual(k.usulan, [{ kelompok: "Tani Satu", commodity: "bayam", harga: 7000, catatan: "Hujan" }]);
  assert.deepEqual(jenis(data("pembeli", [pesanan({ status: "menunggu-kontrak", groupSubmissions: s })])), ["kontrak"]);
  assert.deepEqual(jenis(data("pembeli", [pesanan({ status: "gagal", groupSubmissions: s })])), []);
});

test("catering: kontrak dan barang sampai", () => {
  const q = [kuota("bayam", 60, { status: "disetujui", pricePerKg: 7000 })];
  const [k] = susunKartu(data("pembeli", [pesanan({ status: "menunggu-kontrak", quotas: q })]), KINI);
  assert.equal(k.tanya, "Sepakat Rp420.000?");
  assert.deepEqual(k.rincian, [{ nama: "Bayam 60 kg", harga: "Rp7.000/kg" }]);
  assert.deepEqual(jenis(data("pembeli", [pesanan({ status: "kontrak-terbit", deliveryStatus: "dalam-perjalanan" })])), ["sampai"]);
  assert.deepEqual(jenis(data("pembeli", [pesanan({ status: "kontrak-terbit", deliveryStatus: "dijemput" })])), []);
  assert.deepEqual(jenis(data("pembeli", [pesanan({ status: "kontrak-terbit", deliveryStatus: "diterima" })])), []);
});

test("urutan: batas terdekat dulu, lalu yang terlama", () => {
  const o = (id, createdAt, deadlineAt) => pesanan({ id, createdAt, quotas: [kuota("bayam", 5, { deadlineAt })] });
  const s = data("petani", [
    o("C", "2026-12-24T02:00:00Z"), o("B", "2026-12-24T01:00:00Z"),
    o("A2", "2026-12-24T00:00:00Z", "2026-12-24T09:00:00Z"), o("A1", "2026-12-24T02:30:00Z", "2026-12-24T04:00:00Z"),
  ]);
  assert.deepEqual(susunKartu(s, KINI).map((k) => k.orderId), ["A1", "A2", "B", "C"]);
});

test("juri dan data kosong tidak punya kartu", () => {
  assert.deepEqual(jenis(data("juri", [pesanan({ quotas: [kuota("bayam", 5)] })], [jadwal()])), []);
  for (const r of ["petani", "ketua", "pembeli"]) assert.deepEqual(jenis(data(r)), []);
});

test("kartu tetap berlaku saat data lain berubah, dan tidak lagi saat isinya berubah", () => {
  const s = (q, lain) => susunKartu(data("petani", [pesanan({ quotas: [kuota("bayam", 5, q)], ...lain })]), KINI);
  const [buka] = s({});
  assert.ok(berlaku(buka, s({}, { aiSummary: "baru", revision: 9 })));
  assert.equal(kunciDraf(buka), kunciDraf(s({}, { revision: 9 })[0]));
  assert.ok(!berlaku(buka, s({ kg: 8 })));
  assert.ok(!berlaku(buka, s({ pricePerKg: 9000 })));
  assert.ok(!berlaku(buka, []));
});

test("angka yang boleh dikirim", () => {
  for (const [n, maks, sah] of [[1, 1, true], [0, 5, false], [6, 5, false], [2.5, 5, false], [NaN, 5, false], [900, undefined, true]])
    assert.equal(kgSah(n, maks), sah, `${n}/${maks}`);
  for (const [n, sah] of [[500, true], [6000, true], [6250, true], [499, false], [NaN, false], [600.5, false]]) assert.equal(hargaSah(n), sah, String(n));
  for (const awal of [500, 6000, 45000, 6250]) {
    const [a, b] = jangkauanHarga(awal);
    assert.ok(a >= 500 && a % 500 === 0 && b % 500 === 0 && a <= awal && b >= awal && b > a, String(awal));
  }
});

test("status pesanan menyebut siapa yang ditunggu", () => {
  assert.equal(statusPesanan(pesanan()), "Menunggu petani");
  assert.equal(statusPesanan(pesanan({ status: "gagal" })), "Dibatalkan");
  assert.equal(statusPesanan(pesanan({ status: "kontrak-terbit", deliveryStatus: "diterima" })), "Sudah diterima");
});

test("warna bahan terbaca, juga di atas tombol kedua", () => {
  const kanal = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const terang = (r) => r.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const kontras = (a, b) => { const [x, y] = [terang(a), terang(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  assert.equal(Object.keys(WARNA).length, 10);
  for (const [bahan, [latar, teks]] of Object.entries(WARNA)) {
    assert.ok(kontras(kanal(latar), kanal(teks)) >= 4.5, bahan);
    assert.ok(kontras(kanal(latar).map((v) => v * 0.6 + 102), kanal(teks)) >= 4.5, bahan + " tombol");
  }
});

test("catatan yang sama dari beberapa kelompok hanya ditulis sekali", () => {
  assert.equal(gabungCatatan(["Siap jemput.", "Siap jemput.", undefined, "Panen pagi"]), "Siap jemput. Panen pagi.");
  assert.equal(gabungCatatan([undefined, " "]), undefined);
});
