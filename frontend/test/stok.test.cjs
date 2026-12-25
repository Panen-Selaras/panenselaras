const test = require("node:test");
const assert = require("node:assert/strict");
const { dipesan, stokGabungan, jumlah, kapanDiisi, batasJawab } = require("../.uji/stok.js");

const petani = (id, stock) => ({ id, stock });
const pesanan = (quotas, lain = {}) => ({ commodity: "tomat", status: "menunggu-kuota", deliveryStatus: "belum", quotas, ...lain });
const q = (farmerId, commodity, kg, status = "disetujui") => ({ farmerId, commodity, kg, status });

test("yang dipesan tidak menghitung pesanan batal, selesai, dan kuota keluar", () => {
  const orders = [
    pesanan([q("a", "tomat", 10), q("a", "wortel", 5, "menunggu"), q("a", "tomat", 7, "keluar"), q("b", "tomat", 3)]),
    pesanan([q("a", "tomat", 100)], { status: "gagal" }),
    pesanan([q("a", "tomat", 100)], { status: "kontrak-terbit", deliveryStatus: "diterima" }),
    pesanan([{ farmerId: "a", kg: 2, status: "disetujui" }]),
  ];
  assert.equal(dipesan(orders, "a", "tomat"), 12);
  assert.equal(dipesan(orders, "a"), 17);
});

test("stok habis pindah ke belakang dan jumlahnya cocok", () => {
  const baris = stokGabungan([petani("a", { "cabai-rawit": 0, tomat: 10 }), petani("b", { tomat: 5, bayam: 1 })], [pesanan([q("b", "tomat", 4)])]);
  assert.deepEqual(baris.slice(0, 2), [{ commodity: "tomat", kg: 15, dipesan: 4 }, { commodity: "bayam", kg: 1, dipesan: 0 }]);
  assert.equal(baris[2].commodity, "cabai-rawit");
  assert.deepEqual(jumlah(baris), { kg: 16, dipesan: 4 });
});

test("waktu isi dan batas jawab mengikuti hari WIB", () => {
  const kini = new Date("2026-12-24T01:00:00Z"); // 08.00 WIB
  assert.deepEqual(kapanDiisi("2026-12-23T17:30:00Z", kini), { teks: "Diisi hari ini, 00.30", hariIni: true });
  assert.equal(kapanDiisi("2026-12-23T16:59:00Z", kini).teks, "Diisi kemarin");
  assert.equal(kapanDiisi("2026-12-21T05:00:00Z", kini).teks, "Diisi 3 hari lalu");
  assert.deepEqual(kapanDiisi(undefined, kini), { teks: "Belum pernah diisi", hariIni: false });
  assert.equal(batasJawab("2026-12-24T08:00:00Z", kini), "15.00 hari ini");
  assert.equal(batasJawab("2026-12-24T17:00:00Z", kini), "00.00 besok");
  assert.equal(batasJawab("2027-01-03T02:00:00Z", kini), "09.00, 3 Januari");
});
