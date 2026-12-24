"use client";

// Resep katering: daftar, isi sendiri, tempel tulisan, ubah, dan hapus.

import { useState } from "react";
import type { Commodity, Recipe } from "@/lib/types";
import {
  angkaTeks, AturBerat, beratSah, dariBerat, Galat, Ikon, Info, jumlahBerat, keBerat, Kepala, Baris, minta, namaBahan, pesanGagal,
  PilihSayur, satuDesimal, Sayur, Selesai, Tombol, type IsiBerat, type Portal,
} from "./Dasar";

type Layar = "daftar" | "lihat" | "nama" | "pilih" | "berat" | "tempel" | "selesai";
interface Draf { id?: string; name: string; portions: string; items: IsiBerat[]; lain: string[]; tempelan?: boolean }
const KOSONG: Draf = { name: "", portions: "100", items: [], lain: [] };

export function Resep({ portal, resep, awalNama, kembali, pesan }: {
  portal: Portal;
  resep: Recipe[];
  /** Nama masakan dari asisten yang resepnya belum ada. */
  awalNama?: string;
  kembali: () => void;
  pesan: (teks: string) => void;
}) {
  const [layar, setLayar] = useState<Layar>(awalNama ? "nama" : "daftar");
  const [draf, setDraf] = useState<Draf>({ ...KOSONG, name: awalNama ?? "" });
  const [pilihan, setPilihan] = useState("");
  const [tulisan, setTulisan] = useState("");
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [yakin, setYakin] = useState(false);
  const milik = resep.filter((r) => r.buyerId);
  const bawaan = resep.filter((r) => !r.buyerId);
  const terbuka = resep.find((r) => r.id === pilihan);

  const ke = (l: Layar) => {
    setLayar(l);
    setGalat("");
    setYakin(false);
    window.scrollTo({ top: 0 });
  };
  const kerjakan = async (aksi: () => Promise<void>) => {
    setSibuk(true);
    setGalat("");
    try {
      await aksi();
    } catch (e) {
      setGalat(pesanGagal(e));
    } finally {
      setSibuk(false);
    }
  };
  const simpan = () =>
    kerjakan(async () => {
      await minta({ type: "resepSimpan", id: draf.id, name: draf.name, portions: Number(draf.portions), items: keBerat(draf.items) });
      await portal.reload();
      ke("selesai");
    });
  const porsiSah = Number(draf.portions) >= 1 && Number(draf.portions) <= 10000;
  const namaSah = draf.name.trim().length > 0;

  const isianNama = (
    <label className="md-isian">
      <b>Nama masakan</b>
      <input type="text" maxLength={60} value={draf.name} placeholder="Sup sayur" onChange={(e) => setDraf({ ...draf, name: e.target.value })} />
    </label>
  );
  const isianPorsi = (
    <>
      <label className="md-isian">
        <b>Biasanya masak berapa porsi?</b>
        <input type="text" inputMode="numeric" value={draf.portions} onChange={(e) => setDraf({ ...draf, portions: e.target.value.replace(/\D/g, "").slice(0, 5) })} />
      </label>
      <div className="md-cepat">
        {["50", "100", "200", "500"].map((n) => (
          <Tombol key={n} gaya="muda" aria-pressed={draf.portions === n} onClick={() => setDraf({ ...draf, portions: n })}>{n}</Tombol>
        ))}
      </div>
    </>
  );

  let isi = null;
  if (layar === "lihat" && terbuka) {
    isi = (
      <>
        <Kepala judul={terbuka.name} kembali={() => ke("daftar")} />
        <div className="md-tumpuk">
          {!terbuka.buyerId && <Info ikon="tanya">{terbuka.source ? `Takaran dari ${terbuka.source}.` : <><b>Contoh.</b> Cek dulu dengan takaran dapur Anda.</>}</Info>}
          <section className="md-kartu">
            <h2>Untuk {angkaTeks(terbuka.portions)} porsi</h2>
            <ul className="md-daftar">
              {terbuka.items.map((b) => (
                <li key={b.commodity} className="md-item">
                  <Sayur bahan={b.commodity} />
                  <span>
                    <b>{namaBahan(b.commodity)}</b>
                    <small>{angkaTeks(satuDesimal((b.kg * 1000) / terbuka.portions))} gram per porsi</small>
                  </span>
                  <b>{angkaTeks(b.kg)} kg</b>
                </li>
              ))}
            </ul>
          </section>
          <Tombol gaya="kuning" onClick={() => pesan(`${terbuka.name} untuk ${terbuka.portions} porsi`)}>Pesan masakan ini</Tombol>
          <Tombol
            onClick={() => {
              setDraf({ id: terbuka.id, name: terbuka.name, portions: String(terbuka.portions), items: dariBerat(terbuka.items), lain: [] });
              ke("nama");
            }}
          >
            <Ikon nama="ubah" /> Ubah resep
          </Tombol>
          {terbuka.buyerId && !yakin && <Tombol gaya="merah" onClick={() => setYakin(true)}>Hapus resep</Tombol>}
          {yakin && (
            <section className="md-kartu tengah">
              <h2>Hapus resep {terbuka.name.toLowerCase()}?</h2>
              <div className="md-dua">
                <Tombol onClick={() => setYakin(false)}>Tidak jadi</Tombol>
                <Tombol
                  gaya="merah"
                  disabled={sibuk}
                  onClick={() =>
                    void kerjakan(async () => {
                      await minta({ type: "resepHapus", id: terbuka.id });
                      await portal.reload();
                      ke("daftar");
                    })
                  }
                >
                  Ya, hapus
                </Tombol>
              </div>
            </section>
          )}
          <Galat>{galat}</Galat>
          <p className="md-ket tengah">{terbuka.buyerId ? "Pesanan lama tidak ikut berubah" : "Kalau diubah, hasilnya tersimpan sebagai resep Anda"}</p>
        </div>
      </>
    );
  } else if (layar === "nama") {
    isi = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ke("pilih");
        }}
      >
        <Kepala judul={draf.id ? "Ubah resep" : "Tambah resep"} kembali={() => ke(draf.id ? "lihat" : "daftar")} />
        <div className="md-tumpuk longgar">
          {isianNama}
          {isianPorsi}
        </div>
        <div className="md-bawah">
          <Tombol gaya="hijau" type="submit" disabled={!porsiSah || !namaSah}>Lanjut, pilih sayur</Tombol>
        </div>
      </form>
    );
  } else if (layar === "pilih") {
    isi = (
      <>
        <Kepala judul="Pakai sayur apa?" kembali={() => ke("nama")} />
        <PilihSayur
          dipilih={draf.items.map((x) => x.commodity)}
          ubah={(c: Commodity) =>
            setDraf({ ...draf, items: draf.items.some((x) => x.commodity === c) ? draf.items.filter((x) => x.commodity !== c) : [...draf.items, { commodity: c, teks: "1" }] })
          }
        />
        <p className="md-ket">Bahan lain seperti ayam dan bumbu belum tersedia di sini.</p>
        <div className="md-bawah">
          <Tombol gaya="hijau" disabled={!draf.items.length} onClick={() => ke("berat")}>
            {draf.items.length ? `Lanjut, ${draf.items.length} sayur dipilih` : "Pilih minimal satu sayur"}
          </Tombol>
        </div>
      </>
    );
  } else if (layar === "berat") {
    isi = (
      <>
        <Kepala judul={draf.tempelan ? "Sudah benar?" : "Butuh berapa kilo?"} kembali={() => ke(draf.tempelan ? "tempel" : "pilih")} />
        <div className="md-tumpuk">
          {draf.tempelan && isianNama}
          {draf.tempelan && isianPorsi}
          <section className="md-kartu">
            <div className="md-jumlah">
              <b>Untuk {angkaTeks(Number(draf.portions))} porsi</b>
              <b>{jumlahBerat(draf.items)} kg</b>
            </div>
            <AturBerat isi={draf.items} ubah={(items) => setDraf({ ...draf, items })} porsi={Number(draf.portions)} />
          </section>
          <p className="md-ket">Angka gram adalah takaran untuk satu porsi.</p>
          {draf.lain.length > 0 ? (
            <Info ikon="tanya"><b>{draf.lain.join(", ")}</b> tidak tersedia di sini, jadi tidak ikut disimpan.</Info>
          ) : (
            <Info ikon="tanya">Isi berat yang biasa Anda pakai. Aplikasi yang membagi per porsi.</Info>
          )}
        </div>
        <div className="md-bawah">
          <Galat>{galat}</Galat>
          <Tombol gaya="hijau" disabled={sibuk || !beratSah(draf.items) || !porsiSah || !namaSah} onClick={() => void simpan()}>
            {draf.tempelan ? "Ya, simpan resep" : "Simpan resep"}
          </Tombol>
        </div>
      </>
    );
  } else if (layar === "tempel") {
    isi = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void kerjakan(async () => {
            const { _resep } = await minta<{ _resep: { name: string; portions?: number; items: { commodity: Commodity; kg: number }[]; lain: string[] } }>({ type: "resepRapikan", teks: tulisan });
            setDraf({ name: _resep.name, portions: String(_resep.portions ?? 100), items: dariBerat(_resep.items), lain: _resep.lain, tempelan: true });
            ke("berat");
          });
        }}
      >
        <Kepala judul="Tempel tulisan" kembali={() => ke("daftar")} />
        <textarea aria-label="Tulisan resep" rows={5} maxLength={1000} required value={tulisan} onChange={(e) => setTulisan(e.target.value)} placeholder="Sop 100 porsi: kentang 6 kilo, wortel 4 kilo, tomat 2 kilo" />
        <p className="md-ket">Salin dari WhatsApp atau catatan Anda, lalu tempel di sini.</p>
        <div className="md-bawah">
          <Galat>{galat}</Galat>
          <p className="md-aman"><Ikon nama="cek" tebal={2.6} /> Aplikasi hanya merapikan. Anda yang memeriksa dan menyimpan.</p>
          <Tombol gaya="kuning" type="submit" disabled={sibuk || tulisan.trim().length < 3}>Rapikan jadi resep</Tombol>
        </div>
      </form>
    );
  } else if (layar === "selesai") {
    isi = (
      <Selesai judul="Resep tersimpan" ket={`${draf.name.trim()}, ${draf.items.length} bahan`} lanjut={[`Tulis “${draf.name.trim().toLowerCase()}” dan jumlah porsinya ke asisten`, "Asisten memakai takaran Anda", "Resep bisa diubah kapan saja"]}>
        <Tombol gaya="kuning" onClick={() => pesan(`${draf.name.trim()} untuk ${draf.portions} porsi`)}>Coba pesan {draf.name.trim().toLowerCase()}</Tombol>
        <Tombol onClick={() => ke("daftar")}>Kembali ke resep</Tombol>
      </Selesai>
    );
  }

  const barisResep = (r: Recipe) => (
    <Baris
      key={r.id}
      gambar={<Sayur bahan={r.items[0].commodity} />}
      judul={r.name}
      ket={`${r.items.length} bahan${!r.buyerId && !r.source ? ", contoh" : ""}`}
      aktif={layar === "lihat" && r.id === pilihan}
      onClick={() => {
        setPilihan(r.id);
        ke("lihat");
      }}
    />
  );
  return (
    <div className={`md-resep${isi ? " terbuka" : ""}`}>
      <div className="md-resep-daftar">
        <Kepala judul="Resep saya" kembali={kembali} />
        <div className="md-dua">
          <Tombol gaya="hijau" onClick={() => { setDraf(KOSONG); ke("nama"); }}>
            <Ikon nama="tambah" tebal={2.6} /> Isi sendiri
          </Tombol>
          <Tombol onClick={() => ke("tempel")}>
            <Ikon nama="nota" /> Tempel tulisan
          </Tombol>
        </div>
        <h2>Resep Anda</h2>
        {milik.length ? <div className="md-tumpuk">{milik.map(barisResep)}</div> : <p className="md-ket">Belum ada. Isi masakan yang sering Anda buat supaya asisten memakai takaran Anda.</p>}
        <h2>Resep bawaan</h2>
        <div className="md-tumpuk">{bawaan.map(barisResep)}</div>
      </div>
      <div className="md-resep-isi">{isi ?? <p className="md-ket tengah md-hanya-lebar">Pilih resep untuk melihat takarannya.</p>}</div>
    </div>
  );
}
