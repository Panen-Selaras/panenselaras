"use client";

// Satu keputusan, satu kartu. Angka hanya terkirim saat tombol utama ditekan.

import { useState, type ReactNode } from "react";
import { gabungCatatan, hargaSah, jangkauanHarga, kgSah, kgTeks, PENDEK, tanggalPanjang, type Kartu } from "@/lib/kartu";
import { COMMODITIES, formatRupiah } from "@/lib/types";
import { Geser, Rangka, Tombol, type Act } from "./Dasar";
import { TanyaHarga, type Harga } from "./TanyaHarga";

export interface PropsJawab {
  kartu: Kartu;
  posisi: [number, number];
  busy: boolean;
  /** Mengirim jawaban; kartu ditutup hanya bila server menerimanya. */
  kirim: (...isi: Parameters<Act>) => void;
  nanti?: () => void;
  rincian?: () => void;
}

const Baris = ({ isi }: { isi: string[] }) => (
  <ul className="hp-baris">
    {isi.map((x) => (
      <li key={x}>{x}</li>
    ))}
  </ul>
);

export function KartuJawab({ kartu: k, posisi, busy, kirim, nanti, rincian }: PropsJawab) {
  const [langkah, setLangkah] = useState<"awal" | "harga" | "tawar" | "batal" | "yakin">("awal");
  const [kg, setKg] = useState("kg" in k && k.jenis !== "panen" ? k.kg : NaN);
  const [harga, setHarga] = useState(k.jenis === "kuota" ? (k.hargaCatering ?? k.harga) : 0);

  const [alasan, setAlasan] = useState("");

  const kecil = (
    <>
      {rincian && <button type="button" onClick={rincian}>Lihat rincian</button>}
      {nanti && <button type="button" disabled={busy} onClick={nanti}>Nanti saja</button>}
    </>
  );
  const dasar = { konteks: k.konteks, bahan: k.bahan, posisi, batas: k.batas, tanya: k.tanya, kecil };
  const awal = () => setLangkah("awal");
  /** Dua tombol: jawaban kedua di kiri, jawaban utama di kanan. */
  const duaTombol = (kiri: ReactNode, aksiKiri: (() => void) | undefined, kanan: ReactNode, aksiKanan: () => void, bisa = true) => (
    <>
      {aksiKiri && (
        <Tombol disabled={busy} onClick={aksiKiri}>
          {kiri}
        </Tombol>
      )}
      <Tombol utama disabled={busy || !bisa} onClick={aksiKanan}>
        {busy ? "Mengirim…" : kanan}
      </Tombol>
    </>
  );
  const batalkan = (aksi: () => void, tanyaAlasan = false) => (
    <Rangka {...dasar} batas={undefined} tanya="Batalkan pesanan ini?" kecil={null} tombol={duaTombol("Tidak jadi", awal, "Ya, batalkan", aksi)}>
      <p>Stok petani dilepas dan pesanan pindah ke daftar selesai. Ini tidak bisa diurungkan.</p>
      {tanyaAlasan && (
        <label className="hp-isian">
          Alasan (boleh kosong)
          <textarea rows={2} maxLength={500} value={alasan} disabled={busy} onChange={(e) => setAlasan(e.target.value)} />
        </label>
      )}
    </Rangka>
  );

  if (k.jenis === "kuota") {
    const { orderId, commodity } = k;
    const nama = COMMODITIES[commodity].label;
    const setuju = (hargaPilih?: number) => {
      const pas = kg === k.kg;
      kirim(
        { type: "quotaDecision", orderId, commodity, approve: true, acceptedKg: pas ? undefined : kg, counterPricePerKg: hargaPilih },
        pas
          ? `${kgTeks(kg)} ${nama} disetujui. Terima kasih!`
          : `${kgTeks(kg)} ${nama} disetujui, sisanya dicarikan petani lain.`,
        { confetti: true },
      );
    };
    if (langkah === "harga") {
      const [min, maks] = jangkauanHarga(k.harga);
      return (
        <Rangka
          {...dasar}
          tanya="Harga berapa?"
          kecil={
            harga !== k.hargaCatering && (
              <button type="button" disabled={busy} onClick={() => setHarga(k.hargaCatering!)}>
                Ikuti harga catering, {formatRupiah(k.hargaCatering!)}
              </button>
            )
          }
          tombol={duaTombol("Kembali", awal, `Setuju ${hargaSah(harga) ? formatRupiah(harga) : ""}`, () => setuju(harga), hargaSah(harga))}
        >
          <p>
            Catering minta {formatRupiah(k.hargaCatering!)}. Harga sebelumnya {formatRupiah(k.harga)}.
          </p>
          <Geser
            label="Harga per kg"
            rp
            satuan="/kg"
            nilai={harga}
            ubah={setHarga}
            min={min}
            maks={maks}
            langkah={500}
            kunci={busy}
            kanan={hargaSah(harga) ? formatRupiah(harga * kg) : "Minimal Rp500"}
          />
        </Rangka>
      );
    }
    const sah = kgSah(kg, k.kg);
    return (
      <Rangka
        {...dasar}
        tombol={duaTombol(
          "Tolak",
          () => kirim({ type: "quotaDecision", orderId, commodity, approve: false }, `Kuota ${nama} ditolak dan dialihkan ke petani lain.`),
          k.hargaCatering ? "Lanjut ke harga" : sah ? `Sanggup ${kgTeks(kg)}` : "Sanggup",
          () => (k.hargaCatering ? setLangkah("harga") : setuju()),
          sah,
        )}
      >
        {k.catatan.map((c) => (
          <p key={c} className="hp-catatan">
            {c}
          </p>
        ))}
        <Geser
          label={`Jumlah ${PENDEK[commodity]} dalam kg`}
          satuan="kg"
          nilai={kg}
          ubah={setKg}
          min={1}
          maks={k.kg}
          kunci={busy}
          kanan={sah ? formatRupiah(kg * k.harga) : `Isi 1 sampai ${k.kg}`}
        />
      </Rangka>
    );
  }

  if (k.jenis === "giliran") {
    const isi = { type: "scheduleDecision", scheduleId: k.scheduleId, slotId: k.slotId, revision: k.revision };
    return (
      <Rangka
        {...dasar}
        tombol={duaTombol(
          "Tolak",
          () => kirim({ ...isi, approve: false }, "Jadwal ditolak. Giliran dialihkan ke petani lain."),
          "Setuju tanam",
          () => kirim({ ...isi, approve: true }, "Jadwal tanam Anda disetujui.", { confetti: true }),
        )}
      >
        <p>
          Panen {kgTeks(k.kg)} sekitar {tanggalPanjang(k.panen)}.
        </p>
      </Rangka>
    );
  }

  if (k.jenis === "panen") {
    const sah = kg === 0 || kgSah(kg, 1_000_000);
    if (langkah === "yakin") {
      return (
        <Rangka
          {...dasar}
          tanya={kg ? `Catat ${kgTeks(kg)}?` : "Catat gagal panen?"}
          kecil={null}
          tombol={duaTombol("Kembali", awal, "Ya, catat", () =>
            kirim({ type: "recordHarvest", scheduleId: k.scheduleId, slotId: k.slotId, revision: k.revision, kg }, "Hasil panen tersimpan."),
          )}
        >
          <p>{kg ? "Berat ini ditambahkan satu kali ke stok kebun Anda." : "Stok kebun Anda tidak berubah."}</p>
        </Rangka>
      );
    }
    return (
      <Rangka {...dasar} tombol={duaTombol("", undefined, sah ? `Catat ${kgTeks(kg)}` : "Catat", () => setLangkah("yakin"), sah)}>
        <p>Isi hasil yang belum tercatat di stok. Isi 0 kalau gagal panen.</p>
        <Geser label="Hasil panen dalam kg" satuan="kg" nilai={kg} ubah={setKg} min={0} maks={Math.max(10, k.kg * 2)} kunci={busy} />
      </Rangka>
    );
  }

  if (k.jenis === "terima") {
    return (
      <Rangka
        {...dasar}
        tombol={duaTombol("", undefined, "Terima pesanan", () =>
          kirim({ type: "chairmanAcceptOrder", orderId: k.orderId }, "Pesanan diterima dan diteruskan ke petani.", { confetti: true }),
        )}
      >
        <Baris isi={k.rincian} />
        <p>Setelah diterima, petani langsung ditanya kesanggupannya.</p>
      </Rangka>
    );
  }

  if (k.jenis === "harga") {
    const beda = (h: Harga) => k.harga.some((b) => b.petani.some((p) => p !== h[b.commodity]));
    return (
      <TanyaHarga
        bahan={k.harga}
        konteks={k.konteks}
        posisi={posisi}
        kecil={kecil}
        busy={busy}
        catatanAwal={k.catatanKetua}
        info={(b) => (
          <>
            <p>
              Petani setuju {b.petani.map((p) => formatRupiah(p)).join(" dan ")}
              {b.harapan ? `. Catering berharap ${formatRupiah(b.harapan)}.` : "."}
            </p>
            {k.catatanCatering && <p className="hp-catatan">Pesan catering: {k.catatanCatering}</p>}
          </>
        )}
        tanyaAkhir="Kirim harga ini?"
        peringatan={(h) => (beda(h) ? "Harga ini berbeda dari yang disetujui petani, jadi petani dan catering diminta setuju dulu." : undefined)}
        tombolKirim={(h) => (beda(h) ? "Minta persetujuan" : "Kirim ke catering")}
        kirim={(h, note) =>
          kirim(
            { type: "chairmanSubmit", orderId: k.orderId, proposedPricePerKg: h[k.harga[0].commodity], itemPrices: h, note },
            beda(h) ? "Harga baru dikirim. Menunggu persetujuan catering." : "Harga dikirim ke catering.",
            { confetti: !beda(h) },
          )
        }
      />
    );
  }

  if (k.jenis === "sahkan") {
    return (
      <Rangka
        {...dasar}
        tombol={duaTombol("", undefined, "Sahkan jadwal", () =>
          kirim({ type: "approveSchedule", scheduleId: k.scheduleId, revision: k.revision }, "Jadwal disahkan."),
        )}
      >
        <p>Semua petani sudah menjawab.</p>
        <Baris isi={k.rincian} />
      </Rangka>
    );
  }

  if (k.jenis === "jemput" || k.jenis === "berangkat") {
    const jemput = k.jenis === "jemput";
    return (
      <Rangka
        {...dasar}
        kecil={rincian && <button type="button" onClick={rincian}>Lihat rincian</button>}
        tombol={duaTombol("Nanti", nanti, jemput ? "Ya, mulai jemput" : "Ya, berangkat", () =>
          kirim({ type: "advanceDelivery", orderId: k.orderId }, jemput ? "Penjemputan dimulai." : "Panen berangkat ke catering."),
        )}
      >
        <Baris isi={k.rincian} />
      </Rangka>
    );
  }

  if (k.jenis === "sampai") {
    return (
      <Rangka
        {...dasar}
        kecil={rincian && <button type="button" onClick={rincian}>Lihat rincian</button>}
        tombol={duaTombol("Nanti", nanti, "Sudah diterima", () =>
          kirim({ type: "advanceDelivery", orderId: k.orderId, nextStatus: "diterima" }, "Barang diterima. Pesanan selesai.", { confetti: true }),
        )}
      >
        <Baris isi={k.rincian} />
      </Rangka>
    );
  }

  if (k.jenis === "kurang") {
    const tolak = () => kirim({ type: "shortfallDecision", orderId: k.orderId, accept: false }, "Pesanan dibatalkan.");
    if (langkah === "batal") return batalkan(tolak);
    return (
      <Rangka
        {...dasar}
        tombol={
          k.ada
            ? duaTombol("Batalkan", () => setLangkah("batal"), `Terima ${kgTeks(k.ada)}`, () =>
                kirim({ type: "shortfallDecision", orderId: k.orderId, accept: true }, `${kgTeks(k.ada)} diterima. Pesanan berlanjut.`, { confetti: true }),
              )
            : duaTombol("", undefined, "Batalkan pesanan", () => setLangkah("batal"))
        }
      >
        <p>{k.ada ? `Stok semua kelompok hanya cukup ${kgTeks(k.ada)}, senilai ${formatRupiah(k.nilai)}.` : "Tidak ada kelompok yang punya stok untuk pesanan ini."}</p>
      </Rangka>
    );
  }

  // Nego dan kontrak: setuju, tawar harga lain, atau batal.
  const nego = k.jenis === "nego";
  const kontrak = (isi: Record<string, unknown>) =>
    nego ? { type: "buyerNegotiateDecision", orderId: k.orderId, ...isi } : { type: "contractDecision", orderId: k.orderId, ...isi };
  if (langkah === "batal") {
    const feedback = alasan.trim() || undefined;
    return batalkan(
      () => kirim(kontrak(nego ? { decision: "reject", feedback } : { approve: false, reject: true, feedback }), "Pesanan dibatalkan."),
      true,
    );
  }
  if (langkah === "tawar") {
    return (
      <TanyaHarga
        bahan={k.harga}
        konteks="Harga yang Anda harapkan"
        posisi={posisi}
        busy={busy}
        kembali={awal}
        tanyaAkhir="Kirim tawaran ini?"
        tombolKirim={() => "Kirim tawaran"}
        kirim={(h, feedback) =>
          kirim(kontrak({ ...(nego ? { decision: "counter" } : { approve: false }), expectedPrices: h, feedback }), "Tawaran dikirim ke ketua dan petani.")
        }
      />
    );
  }
  const catatan = k.jenis === "nego" ? gabungCatatan(k.usulan.map((u) => u.catatan)) : k.catatan;
  return (
    <Rangka
      {...dasar}
      tombol={duaTombol("Tawar", () => setLangkah("tawar"), nego ? "Setuju" : "Terbitkan kontrak", () =>
        kirim(
          kontrak(nego ? { decision: "accept" } : { approve: true }),
          nego ? "Harga baru disetujui." : "Kontrak terbit. Ketua mulai menyiapkan penjemputan.",
          { confetti: true },
        ),
      )}
      kecil={
        <>
          {kecil}
          <button type="button" disabled={busy} onClick={() => setLangkah("batal")}>
            Batalkan
          </button>
        </>
      }
    >
      <ul className="hp-baris">
        {k.jenis === "nego"
          ? k.usulan.map((u) => (
              <li key={u.kelompok + u.commodity}>
                <span>
                  {COMMODITIES[u.commodity].label}, {u.kelompok.replace("Kelompok Tani ", "")}
                </span>
                <b>{formatRupiah(u.harga)}/kg</b>
              </li>
            ))
          : k.rincian.map((x) => (
              <li key={x.nama}>
                <span>{x.nama}</span>
                <b>{x.harga}</b>
              </li>
            ))}
      </ul>
      {catatan && <p className="hp-catatan">Pesan ketua: {catatan}</p>}
    </Rangka>
  );
}
