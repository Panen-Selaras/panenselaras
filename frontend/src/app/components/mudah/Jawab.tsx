"use client";

// Satu keputusan yang menunggu jawaban. Angka hanya terkirim saat tombolnya ditekan.

import { useRef, useState, type ReactNode } from "react";
import { gabungCatatan, hargaSah, kgSah, kgTeks, kunciDraf, tanggalPanjang, type HargaBahan, type Kartu, type KartuKuota } from "@/lib/kartu";
import { batasJawab } from "@/lib/stok";
import { COMMODITIES, formatRupiah, type Commodity, type ScopedAppState } from "@/lib/types";
import { Lembar } from "./Bingkai";
import { AturAngka, Fakta, Ikon, Info, namaBahan, Sayur, Tombol, type Portal } from "./Dasar";

export type Harga = Partial<Record<Commodity, number>>;
type Kirim = (body: Record<string, unknown>, sukses: string) => Promise<void>;

/** Harga tiap bahan, lalu diperiksa sekali lagi sebelum dikirim. */
export function IsiHarga({ bahan, portal, info, peringatan, tombol, catatanAwal = "", kirim, batal }: {
  bahan: HargaBahan[]; portal: Portal; info?: (h: HargaBahan) => ReactNode; peringatan?: (h: Harga) => string | undefined;
  tombol: (h: Harga) => string; catatanAwal?: string; kirim: (h: Harga, catatan: string | undefined) => void; batal?: () => void;
}) {
  const [harga, setHarga] = useState<Harga>(() => Object.fromEntries(bahan.map((h) => [h.commodity, h.awal])));
  const [catatan, setCatatan] = useState(catatanAwal);
  const [periksa, setPeriksa] = useState(false);
  const nilai = (c: Commodity) => harga[c] ?? NaN;
  const sah = bahan.every((h) => hargaSah(nilai(h.commodity)));
  const total = bahan.reduce((n, h) => n + nilai(h.commodity) * h.kg, 0);
  const awas = sah ? peringatan?.(harga) : undefined;
  return (
    <div className="md-tumpuk longgar">
      {bahan.map((h) => (
        <div key={h.commodity} className="md-tumpuk">
          <p>
            <b>Harga {namaBahan(h.commodity).toLowerCase()} per kg</b>
            {info && <small>{info(h)}</small>}
          </p>
          <AturAngka label={`harga ${namaBahan(h.commodity).toLowerCase()}`} rp langkah={500} min={500} nilai={nilai(h.commodity)} ubah={(n) => setHarga({ ...harga, [h.commodity]: n })} />
          {!hargaSah(nilai(h.commodity)) && <small>Harga paling sedikit Rp500.</small>}
        </div>
      ))}
      <label className="md-isian">
        <b>Catatan, boleh kosong</b>
        <input type="text" maxLength={300} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
      </label>
      <div className="md-tumpuk">
        <Tombol gaya="hijau" disabled={portal.busy || !sah} onClick={() => setPeriksa(true)}>Lanjut, periksa harga</Tombol>
        {batal && <Tombol disabled={portal.busy} onClick={batal}>Batal</Tombol>}
      </div>
      {periksa && (
        <Lembar judul="Kirim harga ini?" tutup={() => setPeriksa(false)} portal={portal}>
          <Fakta isi={[...bahan.map((h): [string, string] => [`${namaBahan(h.commodity)}, ${kgTeks(h.kg)}`, `${formatRupiah(nilai(h.commodity))} per kg`]), ["Total", formatRupiah(total)]]} />
          {awas && <Info ikon="tanya">{awas}</Info>}
          <Tombol gaya="hijau" disabled={portal.busy} onClick={() => kirim(harga, catatan.trim() || undefined)}>{portal.busy ? "Mengirim…" : tombol(harga)}</Tombol>
          <Tombol disabled={portal.busy} onClick={() => setPeriksa(false)}>Kembali</Tombol>
        </Lembar>
      )}
    </div>
  );
}

function Kuota({ k, state, portal, kirim }: { k: KartuKuota; state: ScopedAppState; portal: Portal; kirim: Kirim }) {
  const [buka, setBuka] = useState<"" | "ya" | "sebagian" | "tidak">("");
  const [kg, setKg] = useState(k.kg);
  const [harga, setHarga] = useState(k.hargaCatering ?? k.harga);
  const nama = namaBahan(k.commodity).toLowerCase();
  const stok = state.farmerStockDetails?.find((s) => s.commodity === k.commodity)?.totalStockKg;
  const tutup = () => setBuka("");
  const setuju = () =>
    void kirim(
      { type: "quotaDecision", orderId: k.orderId, commodity: k.commodity, approve: true, acceptedKg: kg === k.kg ? undefined : kg, counterPricePerKg: k.hargaCatering ? harga : undefined },
      `Jawaban terkirim: sanggup ${kgTeks(kg)} ${nama}.`,
    );
  const isiHarga = k.hargaCatering !== undefined && (
    <>
      <p>
        <b>Harga per kg</b>
        <small>Catering minta {formatRupiah(k.hargaCatering)}. Harga sebelumnya {formatRupiah(k.harga)}.</small>
      </p>
      <AturAngka label="harga per kg" rp langkah={500} min={500} nilai={harga} ubah={setHarga} />
    </>
  );
  const tetap = <Info ikon="jam">Setelah dikirim, jawaban tidak bisa diubah.</Info>;
  const bisa = !portal.busy && (k.hargaCatering === undefined || hargaSah(harga));
  return (
    <section className="md-kartu md-tumpuk">
      <div className="md-item">
        <Sayur bahan={k.commodity} s={56} />
        <span>
          {k.konteks.split(", kirim")[0]} butuh
          <strong>{kgTeks(k.kg)} {nama}</strong>
        </span>
      </div>
      <Fakta
        isi={[
          [<><Ikon nama="uang" tebal={2} />{k.hargaCatering ? "Harga diminta" : "Perkiraan harga"}</>, `${formatRupiah(k.hargaCatering ?? k.harga)} per kg`],
          ...(stok === undefined ? [] : [[<><Ikon nama="kotak" tebal={2} />Stok Anda</>, kgTeks(stok)] as [ReactNode, ReactNode]]),
          [<><Ikon nama="truk" tebal={2} />Dikirim</>, tanggalPanjang(state.orders.find((o) => o.id === k.orderId)?.deliveryDate ?? k.dibuat)],
          ...(k.batas ? [[<><Ikon nama="jam" tebal={2} />Jawab sebelum</>, batasJawab(k.batas)] as [ReactNode, ReactNode]] : []),
        ]}
      />
      {k.catatan.map((c) => (
        <Info key={c} ikon="tanya">{c}</Info>
      ))}
      <Tombol gaya="hijau" onClick={() => { setKg(k.kg); setBuka("ya"); }}>
        <Ikon nama="cek" tebal={2.8} /> Ya, sanggup {kgTeks(k.kg)}
      </Tombol>
      <div className="md-dua">
        <Tombol gaya="muda" disabled={k.kg < 2} onClick={() => { setKg(Math.max(1, Math.floor(k.kg / 2))); setBuka("sebagian"); }}>Sebagian saja</Tombol>
        <Tombol gaya="merah" onClick={() => setBuka("tidak")}>Tidak bisa</Tombol>
      </div>
      {buka === "ya" && (
        <Lembar judul={`Yakin sanggup ${kgTeks(k.kg)} ${nama}?`} tutup={tutup} portal={portal}>
          {isiHarga}
          {tetap}
          <Tombol gaya="hijau" disabled={!bisa} onClick={setuju}>{portal.busy ? "Mengirim…" : "Ya, kirim jawaban"}</Tombol>
          <Tombol disabled={portal.busy} onClick={tutup}>Kembali</Tombol>
        </Lembar>
      )}
      {buka === "sebagian" && (
        <Lembar judul="Sanggup berapa?" tutup={tutup} portal={portal}>
          <p>Diminta {kgTeks(k.kg)} {nama}</p>
          <AturAngka label="jumlah kg" satuan="kg" maks={k.kg} nilai={kg} ubah={setKg} />
          {k.kg >= 20 && (
            <div className="md-cepat">
              <Tombol gaya="muda" onClick={() => setKg(Math.max(1, (kg || 0) - 10))}>−10</Tombol>
              <Tombol gaya="muda" onClick={() => setKg(Math.min(k.kg, (kg || 0) + 10))}>+10</Tombol>
              <Tombol gaya="muda" onClick={() => setKg(Math.floor(k.kg / 2))}>Setengah</Tombol>
            </div>
          )}
          {kgSah(kg, k.kg) ? (
            kg < k.kg && <Info ikon="kelompok">Sisanya <b>{kgTeks(k.kg - kg)}</b> ditawarkan ke petani lain.</Info>
          ) : (
            <Info ikon="tanya">Isi antara 1 dan {kgTeks(k.kg)}.</Info>
          )}
          {isiHarga}
          {tetap}
          <Tombol gaya="hijau" disabled={!bisa || !kgSah(kg, k.kg)} onClick={setuju}>{portal.busy ? "Mengirim…" : kgSah(kg, k.kg) ? `Kirim, sanggup ${kgTeks(kg)}` : "Kirim"}</Tombol>
          <Tombol disabled={portal.busy} onClick={tutup}>Kembali</Tombol>
        </Lembar>
      )}
      {buka === "tidak" && (
        <Lembar judul="Yakin tidak bisa?" tutup={tutup} portal={portal}>
          <p>{kgTeks(k.kg)} {nama} akan ditawarkan ke petani lain.</p>
          {tetap}
          {k.kg > 1 && <Tombol gaya="hijau" disabled={portal.busy} onClick={() => setBuka("sebagian")}>Sanggup sebagian saja</Tombol>}
          <Tombol gaya="merah" disabled={portal.busy} onClick={() => void kirim({ type: "quotaDecision", orderId: k.orderId, commodity: k.commodity, approve: false }, "Jawaban terkirim: tidak bisa.")}>Ya, saya tidak bisa</Tombol>
          <Tombol disabled={portal.busy} onClick={tutup}>Kembali</Tombol>
        </Lembar>
      )}
    </section>
  );
}

function Batalkan({ portal, kirim, alasan }: { portal: Portal; kirim: (alasan?: string) => void; alasan?: boolean }) {
  const [buka, setBuka] = useState(false);
  const [teks, setTeks] = useState("");
  return (
    <>
      <Tombol gaya="merah" disabled={portal.busy} onClick={() => setBuka(true)}>Batalkan pesanan</Tombol>
      {buka && (
        <Lembar judul="Batalkan pesanan ini?" tutup={() => setBuka(false)} portal={portal}>
          <Info ikon="tanya">Stok petani dilepas. Pembatalan tidak bisa ditarik kembali.</Info>
          {alasan && (
            <label className="md-isian">
              <b>Alasan, boleh kosong</b>
              <input type="text" maxLength={300} value={teks} onChange={(e) => setTeks(e.target.value)} />
            </label>
          )}
          <Tombol gaya="merah" disabled={portal.busy} onClick={() => kirim(teks.trim() || undefined)}>{portal.busy ? "Mengirim…" : "Ya, batalkan"}</Tombol>
          <Tombol disabled={portal.busy} onClick={() => setBuka(false)}>Tidak jadi</Tombol>
        </Lembar>
      )}
    </>
  );
}
export { Batalkan };

function Isi({ k, portal, state, kirim }: { k: Kartu; portal: Portal; state: ScopedAppState; kirim: Kirim }) {
  const [tawar, setTawar] = useState(false);
  const { busy } = portal;
  if (k.jenis === "kuota") return <Kuota k={k} state={state} portal={portal} kirim={kirim} />;

  const kartu = (judul: string, isi: ReactNode) => (
    <section className="md-kartu md-tumpuk md-putus">
      <h2>{judul}</h2>
      {isi}
    </section>
  );
  const tombol = (nama: ReactNode, body: Record<string, unknown>, sukses: string, gaya: "hijau" | "kuning" = "hijau") => (
    <Tombol gaya={gaya} disabled={busy} onClick={() => void kirim(body, sukses)}>{busy ? "Mengirim…" : nama}</Tombol>
  );

  if (k.jenis === "terima") {
    return kartu("Terima pesanan ini?", (
      <>
        <Fakta isi={[...k.rincian.map((r): [string, string] => { const [a, b] = r.split(", "); return [a, b.replace("/kg", " per kg")]; }), ["Perkiraan nilai", formatRupiah(k.nilai)], ...(k.batas ? [["Jawab sebelum", batasJawab(k.batas)] as [string, string]] : [])]} />
        <p>Setelah diterima, anggota langsung ditanya sanggup atau tidak.</p>
        {tombol("Terima pesanan", { type: "chairmanAcceptOrder", orderId: k.orderId }, "Pesanan diterima. Anggota sedang ditanya.")}
      </>
    ));
  }
  if (k.jenis === "harga") {
    const beda = (h: Harga) => k.harga.some((b) => b.petani.some((p) => p !== h[b.commodity]));
    return kartu("Isi harga untuk catering", (
      <>
        {k.catatanCatering && <Info ikon="tanya">Pesan catering: {k.catatanCatering}</Info>}
        <IsiHarga
          bahan={k.harga}
          portal={portal}
          catatanAwal={k.catatanKetua}
          info={(b) => `${kgTeks(b.kg)}. Petani setuju ${b.petani.map(formatRupiah).join(" dan ")}.${b.harapan ? ` Catering berharap ${formatRupiah(b.harapan)}.` : ""}`}
          peringatan={(h) => (beda(h) ? "Harga ini berbeda dari yang disetujui petani, jadi petani dan catering diminta setuju dulu." : undefined)}
          tombol={(h) => (beda(h) ? "Minta persetujuan" : "Kirim ke catering")}
          kirim={(h, note) => void kirim({ type: "chairmanSubmit", orderId: k.orderId, proposedPricePerKg: h[k.harga[0].commodity], itemPrices: h, note }, beda(h) ? "Harga baru dikirim. Menunggu persetujuan catering." : "Harga dikirim ke catering.")}
        />
      </>
    ));
  }
  if (k.jenis === "jemput" || k.jenis === "berangkat") {
    const jemput = k.jenis === "jemput";
    return kartu(jemput ? "Mulai menjemput panen?" : "Berangkat ke catering?", (
      <>
        <ul className="md-takaran">{k.rincian.map((r) => <li key={r}>{r}</li>)}</ul>
        {tombol(jemput ? "Ya, mulai jemput" : "Ya, berangkat", { type: "advanceDelivery", orderId: k.orderId }, jemput ? "Penjemputan dimulai." : "Panen berangkat ke catering.")}
      </>
    ));
  }
  if (k.jenis === "sampai") {
    return kartu("Barang sudah sampai?", (
      <>
        <ul className="md-takaran">{k.rincian.map((r) => <li key={r}>{r}</li>)}</ul>
        <Info ikon="kotak">Hitung dan periksa barangnya dulu sebelum menekan tombol di bawah.</Info>
        {tombol(<><Ikon nama="cek" tebal={2.8} /> Sudah saya terima</>, { type: "advanceDelivery", orderId: k.orderId, nextStatus: "diterima" }, "Barang diterima. Pesanan selesai.")}
      </>
    ));
  }
  if (k.jenis === "kurang") {
    return kartu(k.ada ? `Stok hanya cukup ${kgTeks(k.ada)}` : "Stok semua desa sedang habis", (
      <>
        <p>{k.ada ? `Nilainya ${formatRupiah(k.nilai)}. Anda bisa menerima sebagian atau membatalkan.` : "Pesanan ini belum bisa dipenuhi."}</p>
        {k.ada > 0 && tombol(`Terima ${kgTeks(k.ada)}`, { type: "shortfallDecision", orderId: k.orderId, accept: true }, `${kgTeks(k.ada)} diterima. Pesanan berlanjut.`, "kuning")}
        <Batalkan portal={portal} kirim={() => void kirim({ type: "shortfallDecision", orderId: k.orderId, accept: false }, "Pesanan dibatalkan.")} />
      </>
    ));
  }
  if (k.jenis !== "nego" && k.jenis !== "kontrak") return null;

  const nego = k.jenis === "nego";
  const jawab = (isi: Record<string, unknown>) => ({ type: nego ? "buyerNegotiateDecision" : "contractDecision", orderId: k.orderId, ...isi });
  if (tawar) {
    return kartu("Harga yang Anda harapkan", (
      <IsiHarga
        bahan={k.harga}
        portal={portal}
        info={(b) => kgTeks(b.kg)}
        batal={() => setTawar(false)}
        tombol={() => "Kirim tawaran"}
        kirim={(h, feedback) => void kirim(jawab({ ...(nego ? { decision: "counter" } : { approve: false }), expectedPrices: h, feedback }), "Tawaran dikirim ke ketua dan petani.")}
      />
    ));
  }
  const catatan = k.jenis === "nego" ? gabungCatatan(k.usulan.map((u) => u.catatan)) : k.catatan;
  const baris: [string, string][] = k.jenis === "nego"
    ? k.usulan.map((u) => [`${COMMODITIES[u.commodity].label}, ${u.kelompok.replace("Kelompok Tani ", "")}`, `${formatRupiah(u.harga)} per kg`])
    : k.rincian.map((r) => [r.nama, r.harga.replace("/kg", " per kg")]);
  return kartu(nego ? "Setuju harga barunya?" : "Setuju harganya?", (
    <>
      <div className="md-kutip">
        Harga dari ketua
        <Fakta isi={baris} />
      </div>
      {catatan && <Info ikon="tanya">Pesan ketua: {catatan}</Info>}
      {!nego && <p>Setelah disetujui, kontrak langsung terbit.</p>}
      {tombol(k.jenis === "kontrak" ? k.tanya.replace("Sepakat", "Ya, setuju").replace("?", "") : "Ya, setuju", jawab(nego ? { decision: "accept" } : { approve: true }), nego ? "Harga baru disetujui." : "Kontrak terbit. Ketua menyiapkan penjemputan.", "kuning")}
      <div className="md-dua">
        <Tombol gaya="muda" disabled={busy} onClick={() => setTawar(true)}>Minta harga lain</Tombol>
        <Batalkan portal={portal} alasan kirim={(feedback) => void kirim(jawab(nego ? { decision: "reject", feedback } : { approve: false, reject: true, feedback }), "Pesanan dibatalkan.")} />
      </div>
    </>
  ));
}

export function Jawab({ kartu, portal, state, beres }: { kartu: Kartu; portal: Portal; state: ScopedAppState; beres?: (k: Kartu, body: Record<string, unknown>) => void }) {
  const awal = useRef(kunciDraf(kartu));
  const kini = kunciDraf(kartu);
  return (
    <>
      {awal.current !== kini && <Info ikon="tanya">Jumlah atau harganya baru saja berubah. Periksa lagi sebelum menjawab.</Info>}
      <Isi
        key={kini}
        k={kartu}
        portal={portal}
        state={state}
        kirim={async (body, sukses) => {
          if (!(await portal.act(body, sukses))) return;
          window.scrollTo({ top: 0 });
          beres?.(kartu, body);
        }}
      />
    </>
  );
}
/** Jadwal tanam tidak lagi punya layar, jadi keputusannya tidak ditanyakan. */
export const perluPesanan = (k: Kartu) => Boolean(k.orderId);
