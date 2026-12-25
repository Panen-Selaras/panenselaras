"use client";

// Daftar pesanan dan rinciannya, dipakai semua peran. Keputusan yang menunggu tampil paling atas.

import { useState, type ReactNode } from "react";
import { buatKontrak, getPriceForCommodity, hitungBagiHasil } from "@/lib/client-tools";
import { besar, hargaCatering, hargaKetua, kgTeks, namaPesanan, statusPesanan, susunKartu, tanggalPanjang, type Kartu } from "@/lib/kartu";
import { batasJawab } from "@/lib/stok";
import { COMMODITIES, formatRupiah, getOrderItems, isOrderHistory, type Commodity, type Order, type ScopedAppState } from "@/lib/types";
import { PetaPesanan, desaPesanan } from "../../LokasiPanen";
import { TAHAP_KIRIM, teksBersih } from "../portal";
import { Fakta, Ikon, Info, Kepala, Sayur, tanggalLengkap, Tombol, type Portal } from "./Dasar";
import { Batalkan, IsiHarga, Jawab, perluPesanan } from "./Jawab";

const TAHAP: Record<Order["status"], number> = {
  "menunggu-persetujuan-ketua": 0,
  "menunggu-kuota": 1,
  "menunggu-konfirmasi-pembeli": 1,
  "menunggu-ketua": 2,
  "menunggu-kontrak": 2,
  "kontrak-terbit": 3,
  gagal: -1,
};
const JAWABAN = { menunggu: "Belum menjawab", disetujui: "Sanggup", keluar: "Tidak bisa" } as const;

/** Tahap kirim untuk akun ini: kelompoknya sendiri, atau keseluruhan pesanan. */
function tahapKirim(o: Order, s: ScopedAppState) {
  const { role, groupId } = s.user;
  if (role === "petani") return s.farmerOrderMeta?.[o.id]?.myGroupDeliveryStatus ?? o.deliveryStatus;
  if (role === "ketua" && groupId) return o.groupSubmissions?.[groupId]?.deliveryStatus ?? o.deliveryStatus;
  return o.deliveryStatus;
}
export const statusSaya = (o: Order, s: ScopedAppState) => statusPesanan(o, tahapKirim(o, s));

/** Petani hanya melihat bagiannya sendiri. */
export function bagianSaya(o: Order, s: ScopedAppState): { bahan: Commodity; nama: string } {
  if (s.user.role !== "petani") return { bahan: getOrderItems(o)[0].commodity, nama: besar(namaPesanan(o)) };
  const milik = o.quotas.filter((q) => q.status !== "keluar" && q.kg > 0);
  if (!milik.length) return { bahan: o.quotas[0]?.commodity ?? o.commodity, nama: "Anda tidak ikut memasok" };
  const bahan = milik[0].commodity ?? o.commodity;
  const total = kgTeks(milik.reduce((n, q) => n + q.kg, 0));
  return { bahan, nama: milik.length === 1 ? `${total} ${COMMODITIES[bahan].label.toLowerCase()}` : `${total}, ${milik.length} sayur` };
}

export function BarisPesanan({ order: o, state, perlu, aktif, onClick }: { order: Order; state: ScopedAppState; perlu?: boolean; aktif?: boolean; onClick: () => void }) {
  const { bahan, nama } = bagianSaya(o, state);
  return (
    <button type="button" className="md-baris" aria-current={aktif || undefined} onClick={onClick}>
      <Sayur bahan={bahan} />
      <span>
        <b>{nama}</b>
        <small>Kirim {tanggalPanjang(o.deliveryDate)}</small>
        <small className="md-status">
          <i className={perlu ? "perlu" : isOrderHistory(o) ? "usai" : ""} />
          {perlu ? "Menunggu jawaban Anda" : statusSaya(o, state)}
        </small>
      </span>
      <Ikon nama="kanan" />
    </button>
  );
}

function cetakKontrak(order: Order, ringkasan: string) {
  const lembar = document.createElement("section");
  lembar.className = "ps-contract";
  for (const [tag, teks] of [
    ["h1", `PanenSelaras, ${order.contractNo}`],
    ["p", ringkasan],
    ["p", `Simulasi pengadaan, ${order.id}, data contoh`],
  ]) {
    const el = document.createElement(tag);
    el.textContent = teks;
    lembar.append(el);
  }
  document.body.append(lembar);
  try {
    window.print();
  } finally {
    lembar.remove();
  }
}

/** Lima langkah pesanan; yang sedang ditunggu berwarna kuning. */
function Langkah({ order: o, state }: { order: Order; state: ScopedAppState }) {
  const kirim = tahapKirim(o, state);
  const kini = o.deliveryStatus === "diterima" ? 5 : o.status === "kontrak-terbit" && kirim === "dalam-perjalanan" ? 4 : TAHAP[o.status];
  if (kini < 0) return null;
  const aktif = o.quotas.filter((q) => q.kg > 0 && q.status !== "keluar");
  const jawab = aktif.filter((q) => q.status === "disetujui").length;
  const isi: [string, string | undefined][] = [
    ["Ketua kelompok setuju", kini === 0 && o.chairDeadlineAt ? `Paling lambat ${batasJawab(o.chairDeadlineAt)}` : undefined],
    ["Petani menjawab", state.user.role === "petani" ? undefined : kini === 1 ? `${jawab} dari ${aktif.length} jawaban masuk` : undefined],
    ["Sepakat harga", kini === 2 ? statusPesanan(o) : undefined],
    ["Dikirim ke dapur", kini === 3 ? TAHAP_KIRIM.find(([k]) => k === (kirim === "belum" ? "disiapkan" : kirim))?.[1] : undefined],
    ["Barang diterima", undefined],
  ];
  return (
    <ol className="md-langkah tetap" aria-label="Langkah pesanan">
      {isi.map(([judul, ket], i) => (
        <li key={judul} className={i < kini ? "" : i === kini ? "kini" : "nanti"} aria-current={i === kini ? "step" : undefined}>
          <span>{i < kini ? <Ikon nama="cek" s={20} tebal={3} /> : i === kini ? <Ikon nama="jam" s={20} /> : null}</span>
          <div>
            <b>{judul}</b>
            {ket && <small>{ket}</small>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Rincian({ order: o, state, portal, kembali, beres }: { order: Order; state: ScopedAppState; portal: Portal; kembali: () => void; beres?: (k: Kartu, body: Record<string, unknown>) => void }) {
  const [tawar, setTawar] = useState(false);
  const [peta, setPeta] = useState(false);
  const { role, groupId } = state.user;
  const petani = role === "petani";
  const { nama } = bagianSaya(o, state);
  const pembeli = state.buyers?.find((b) => b.id === o.buyerId) ?? state.buyer;
  const meta = state.farmerOrderMeta?.[o.id];
  const luar = state.ketuaOrderMeta?.[o.id];
  const subs = Object.values(o.groupSubmissions ?? {});
  const subSaya = groupId ? o.groupSubmissions?.[groupId] : undefined;
  const kartu = susunKartu(state).filter((k) => k.orderId === o.id);
  const baris = hitungBagiHasil(o.quotas, o);
  const nilai = petani
    ? o.quotas.filter((q) => q.status !== "keluar").reduce((n, q) => n + q.kg * getPriceForCommodity(o, q.commodity ?? o.commodity, q), 0)
    : baris.totalNilai;
  const desa = desaPesanan(state, o);
  const kontrak = buatKontrak(o, pembeli, state.farmers, state.groups);
  const nego = subs.some((s) => s.negotiationPendingBuyer);

  const harga = role === "ketua" ? hargaKetua(o, groupId) : hargaCatering(o);
  const bisaTawar =
    harga.length > 0 &&
    ((role === "ketua" && (o.status === "menunggu-kuota" || o.status === "menunggu-kontrak") && !subSaya?.negotiationPendingBuyer) ||
      (role === "pembeli" && o.status === "menunggu-kuota" && !nego));
  const bisaBatal = role === "pembeli" && (o.status === "menunggu-persetujuan-ketua" || (o.status === "menunggu-kuota" && !nego));

  if (tawar && bisaTawar) {
    return (
      <>
        <Kepala judul="Tawar harga" kembali={() => setTawar(false)} />
        <section className="md-kartu">
          <IsiHarga
            bahan={harga}
            portal={portal}
            catatanAwal={role === "ketua" ? subSaya?.note : ""}
            info={(b) => kgTeks(b.kg)}
            tombol={() => "Kirim tawaran"}
            batal={() => setTawar(false)}
            kirim={async (h, catatan) => {
              const ketua = role === "ketua";
              const body = ketua
                ? { type: "chairmanNegotiate", orderId: o.id, itemPrices: h, note: catatan }
                : { type: "buyerNegotiateDecision", orderId: o.id, decision: "counter", expectedPrices: h, feedback: catatan };
              if (await portal.act(body, ketua ? "Tawaran dikirim. Menunggu catering." : "Tawaran dikirim ke ketua dan petani.")) setTawar(false);
            }}
          />
        </section>
      </>
    );
  }

  return (
    <>
      <Kepala judul={nama} sub={statusSaya(o, state)} kembali={kembali} />
      <div className="md-tumpuk">
        {kartu.map((k) => (
          <Jawab key={k.id} kartu={k} portal={portal} state={state} beres={beres} />
        ))}
        {o.status === "gagal" && <Info ikon="tanya">{teksBersih(o.aiSummary ?? "") || "Pesanan ini dibatalkan."}</Info>}
        {TAHAP[o.status] >= 0 && (
          <section className="md-kartu">
            <Langkah order={o} state={state} />
          </section>
        )}
        {meta?.myPickupOrder && o.status === "kontrak-terbit" && o.deliveryStatus !== "diterima" && (
          <Info ikon="truk">Dijemput sekitar pukul {meta.myPickupTime}, urutan ke-{meta.myPickupOrder} dari {meta.totalPickupStops}. Siapkan panen di tepi jalan desa.</Info>
        )}
        <section className="md-kartu">
          <Fakta
            isi={[
              [petani ? "Hasil untuk Anda" : "Nilai", formatRupiah(nilai)],
              ["Dikirim", tanggalLengkap(o.deliveryDate.slice(0, 10))],
              ...(role === "pembeli" ? [] : [["Untuk", meta?.buyerName ?? pembeli.name] as [string, string]]),
              ...(!petani && o.originalTotalKg && o.originalTotalKg !== o.totalKg ? [["Diminta semula", kgTeks(o.originalTotalKg)] as [string, string]] : []),
            ]}
          />
        </section>
        <section className="md-kartu">
          <h2>{petani ? "Bagian Anda" : "Sayur"}</h2>
          {petani
            ? o.quotas.map((q, i) => {
                const c = q.commodity ?? o.commodity;
                return (
                  <div key={i} className="md-item md-jarak">
                    <Sayur bahan={c} s={42} />
                    <span>
                      <b>{COMMODITIES[c].label}</b>
                      <small>{q.kg > 0 ? `${kgTeks(q.kg)} x ${formatRupiah(getPriceForCommodity(o, c, q))}` : "Dialihkan ke petani lain"}</small>
                    </span>
                    <b>{JAWABAN[q.status]}</b>
                  </div>
                );
              })
            : getOrderItems(o).map((x) => {
                const milik = baris.perBaris.filter((b) => (b.commodity ?? o.commodity) === x.commodity);
                const kg = milik.reduce((n, b) => n + b.kg, 0);
                const jumlah = milik.reduce((n, b) => n + b.nilai, 0);
                return (
                  <div key={x.commodity} className="md-item md-jarak">
                    <Sayur bahan={x.commodity} s={42} />
                    <span>
                      <b>{COMMODITIES[x.commodity].label}</b>
                      <small>{kgTeks(kg || x.totalKg)} x {formatRupiah(kg ? Math.round(jumlah / kg) : x.proposedPricePerKg || x.pricePerKg)}</small>
                    </span>
                    <b>{formatRupiah(kg ? jumlah : x.totalKg * (x.proposedPricePerKg || x.pricePerKg))}</b>
                  </div>
                );
              })}
        </section>
        {(role === "ketua" || role === "juri") && o.quotas.length > 0 && (
          <section className="md-kartu">
            <h2>Petani</h2>
            {o.quotas.map((q, i) => (
              <div key={i} className="md-item md-jarak">
                <span>
                  <b>{state.farmers.find((f) => f.id === q.farmerId)?.name ?? "Petani mitra"}</b>
                  <small>{COMMODITIES[q.commodity ?? o.commodity].label}{q.kg > 0 ? `, ${kgTeks(q.kg)}` : ""}</small>
                </span>
                <b>{JAWABAN[q.status]}</b>
              </div>
            ))}
            {luar && luar.externalFarmersCount > 0 && <p className="md-ket">{luar.externalFarmersCount} petani dari kelompok lain ikut memasok {kgTeks(luar.externalKg)}.</p>}
          </section>
        )}
        {desa.length > 0 && (
          <section className="md-kartu">
            <h2>{petani ? "Lokasi" : `Dikirim dari ${desa.length} desa`}</h2>
            {desa.map((d) => (
              <div key={d.nama} className="md-item md-jarak">
                <i className="md-warna" style={{ background: d.warna }} />
                <span>
                  <b>{d.nama}</b>
                  <small>{d.jarakKm.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km dari dapur</small>
                </span>
                <b>{kgTeks(d.kg)}</b>
              </div>
            ))}
            <Tombol gaya="muda" aria-expanded={peta} onClick={() => setPeta(!peta)}>
              <Ikon nama="peta" tebal={2} /> {peta ? "Tutup peta" : "Lihat di peta"}
            </Tombol>
            {peta && <PetaPesanan state={state} order={o} />}
          </section>
        )}
        {o.buyerFeedback && !petani && <Info ikon="tanya">Pesan catering: {o.buyerFeedback}</Info>}
        {!petani && o.status !== "gagal" && baris.totalKg > 0 && (
          <details className="md-lipat">
            <summary>{o.contractNo ? "Baca isi kontrak" : "Baca rancangan kontrak"}</summary>
            <div className="md-tumpuk">
              <p>{kontrak.ringkasan}</p>
              {o.contractNo && <Tombol onClick={() => cetakKontrak(o, kontrak.ringkasan)}>Cetak kontrak {o.contractNo}</Tombol>}
            </div>
          </details>
        )}
        {bisaTawar && kartu.length === 0 && <Tombol disabled={portal.busy} onClick={() => setTawar(true)}>Tawar harga</Tombol>}
        {bisaBatal && kartu.length === 0 && (
          <Batalkan
            portal={portal}
            kirim={() =>
              void portal.act(
                o.status === "menunggu-persetujuan-ketua" ? { type: "cancelPending", orderId: o.id } : { type: "buyerNegotiateDecision", orderId: o.id, decision: "reject" },
                "Pesanan dibatalkan.",
              )
            }
          />
        )}
      </div>
    </>
  );
}

export function Pesanan({ state, portal, pilih, setPilih, judul = "Pesanan", kosong = "Belum ada pesanan.", beres, children }: {
  state: ScopedAppState; portal: Portal; pilih: string | null; setPilih: (id: string | null) => void; judul?: string; kosong?: string;
  beres?: (k: Kartu, body: Record<string, unknown>) => void; children?: ReactNode;
}) {
  const perlu = new Set(susunKartu(state).filter(perluPesanan).map((k) => k.orderId));
  const urut = [...state.orders].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const jalan = urut.filter((o) => !isOrderHistory(o)).sort((a, b) => Number(perlu.has(b.id)) - Number(perlu.has(a.id)));
  const usai = urut.filter(isOrderHistory);
  const order = state.orders.find((o) => o.id === pilih);
  // Di desktop kolom kanan tidak dibiarkan kosong.
  const tampil = order ?? jalan[0] ?? usai[0];
  const daftar = (isi: Order[]) => isi.map((o) => <BarisPesanan key={o.id} order={o} state={state} perlu={perlu.has(o.id)} aktif={o.id === tampil?.id} onClick={() => setPilih(o.id)} />);
  return (
    <div className={`md-dua-kolom${order ? " terbuka" : ""}`}>
      <div className="md-kolom-daftar">
        <Kepala judul={judul} />
        <div className="md-tumpuk">
          {children}
          {urut.length === 0 && <p className="md-ket">{kosong}</p>}
          {daftar(jalan)}
          {usai.length > 0 && <h2>Sudah selesai</h2>}
          {daftar(usai)}
        </div>
      </div>
      <div className="md-kolom-isi">{tampil && <Rincian key={tampil.id} order={tampil} state={state} portal={portal} kembali={() => setPilih(null)} beres={beres} />}</div>
    </div>
  );
}
