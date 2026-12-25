"use client";

// Menulis kebutuhan, melihat asisten bekerja, memutuskan, lalu mengirim pesanan.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Commodity } from "@/lib/types";
import {
  angkaTeks, AturBerat, beratSah, dariBerat, formatRupiah, Galat, GagalMinta, Ikon, Info, jumlahBerat, keBerat, Kepala, minta,
  namaBahan, pesanGagal, PilihSayur, Sayur, Selesai, tanggalLengkap, Tombol, wib, type IsiBerat, type Portal,
} from "./Dasar";

interface Sesi {
  id: string;
  versi: number;
  status: "bekerja" | "takaran" | "pilihan" | "tanya" | "rencana" | "gagal" | "terkirim";
  teks: string;
  ai: boolean;
  menu: string;
  porsi?: number;
  batas?: number;
  langkah: { judul: string; rincian: string; anda?: true }[];
  takaran?: { nama: string; porsi: number; items: { commodity: Commodity; kg: number }[] };
  pilihan?: { alasan: string; isi: { judul: string; rincian: string; tombol: string; commodity: Commodity; total: number; lewat: number }[] };
  perlu?: "menu" | "porsi" | "tanggal";
  rencana?: {
    judul: string; tanggal: string; total: number; batas?: number; catatan: string[];
    baris: { commodity: Commodity; kg: number; harga: number; dari: { desa: string; kg: number }[] }[];
  };
  resep?: { nama: string; bahan: { commodity: Commodity; gram: number }[] };
  gagal?: { kode: "gangguan" | "resep" | "stok" | "paham"; pesan: string };
  orderId?: string;
  catatan: string[];
}

const CONTOH = ["Sup sayur untuk 500 porsi, Jumat depan", "Tumis kangkung untuk 200 porsi besok", "50 kg tomat, cari yang paling dekat"];
const JUDUL: Record<Sesi["status"], string> = {
  bekerja: "Asisten bekerja", takaran: "Cek takaran", pilihan: "Pilih salah satu", tanya: "Satu hal lagi",
  rencana: "Rencana belanja", gagal: "Asisten", terkirim: "Pesanan terkirim",
};

/** Tulisan dan nomor permintaan disimpan di perangkat supaya tidak hilang saat halaman dimuat ulang. */
function useIngatan(akun: string) {
  const kunci = `ps-asisten-${akun}`;
  const baca = useCallback((): { teks: string; id?: string } => {
    try {
      return { teks: "", ...JSON.parse(sessionStorage.getItem(kunci) ?? "{}") };
    } catch {
      return { teks: "" };
    }
  }, [kunci]);
  const simpan = useCallback((isi: { teks: string; id?: string }) => {
    try {
      sessionStorage.setItem(kunci, JSON.stringify(isi));
    } catch {
      // Penyimpanan perangkat penuh atau dimatikan. Asisten tetap bisa dipakai.
    }
  }, [kunci]);
  return { baca, simpan };
}

export function Asisten({
  portal, akun, awal, kembali, bukaBelanja, bukaPesanan, isiResep,
}: {
  portal: Portal;
  akun: string;
  /** Tulisan yang dibawa dari layar resep. */
  awal?: string;
  kembali: () => void;
  bukaBelanja: () => void;
  bukaPesanan: () => void;
  isiResep: (nama: string) => void;
}) {
  const ingatan = useIngatan(akun);
  const [teks, setTeks] = useState(() => awal ?? ingatan.baca().teks);
  const [sesi, setSesi] = useState<Sesi | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const [rincian, setRincian] = useState(false);
  const [memuat, setMemuat] = useState(() => awal === undefined && Boolean(ingatan.baca().id));
  const mengirim = useRef(false);

  const terima = useCallback((s: Sesi) => {
    setSesi(s);
    setGalat("");
    window.scrollTo({ top: 0 });
  }, []);
  const hilang = useCallback((e: unknown, s: Pick<Sesi, "id" | "teks">) => {
    setSesi({ ...s, versi: 0, status: "gagal", ai: false, menu: "", langkah: [], catatan: [], gagal: { kode: "gangguan", pesan: pesanGagal(e) } });
  }, []);

  // Lanjutkan permintaan yang belum selesai setelah halaman dimuat ulang.
  useEffect(() => {
    const { id, teks: lama } = ingatan.baca();
    if (awal !== undefined || !id) return;
    let batal = false;
    minta<{ _asisten: Sesi }>({ type: "asistenLihat", id })
      .then(({ _asisten: s }) => {
        if (batal) return;
        // Yang sudah gagal atau terkirim tidak dibuka lagi, tulisannya saja yang dipakai ulang.
        if (s.status === "gagal" || s.status === "terkirim") ingatan.simpan({ teks: s.status === "gagal" ? lama : "" });
        else setSesi(s);
      })
      .catch((e) => {
        if (!batal && e instanceof GagalMinta && e.status === 410) ingatan.simpan({ teks: lama });
      })
      .finally(() => !batal && setMemuat(false));
    return () => {
      batal = true;
    };
  }, [awal, ingatan]);

  useEffect(() => {
    if (sesi?.status !== "bekerja") return;
    let batal = false;
    const id = setTimeout(async () => {
      try {
        const r = await minta<{ _asisten: Sesi }>({ type: "asistenLihat", id: sesi.id });
        if (!batal) (r._asisten.status === "bekerja" ? setSesi : terima)(r._asisten);
      } catch (e) {
        if (batal) return;
        if (e instanceof GagalMinta && e.status !== 0) hilang(e, sesi);
        else setSesi({ ...sesi });
      }
    }, 1000);
    return () => {
      batal = true;
      clearTimeout(id);
    };
  }, [sesi, terima, hilang]);

  async function kerjakan(aksi: () => Promise<void>) {
    if (mengirim.current) return;
    mengirim.current = true;
    setSibuk(true);
    setGalat("");
    try {
      await aksi();
    } catch (e) {
      setGalat(pesanGagal(e));
    } finally {
      mengirim.current = false;
      setSibuk(false);
    }
  }
  const mulai = (isi: string) =>
    kerjakan(async () => {
      setTeks(isi);
      ingatan.simpan({ teks: isi });
      const { _asisten } = await minta<{ _asisten: Sesi }>({ type: "asistenMulai", teks: isi });
      ingatan.simpan({ teks: isi, id: _asisten.id });
      terima(_asisten);
    });
  const jawab = (isi: Record<string, unknown>) =>
    kerjakan(async () => {
      try {
        terima((await minta<{ _asisten: Sesi }>({ type: "asistenJawab", id: sesi!.id, versi: sesi!.versi, ...isi }))._asisten);
        if (isi.items) void portal.reload();
      } catch (e) {
        if (e instanceof GagalMinta && e.status === 410) hilang(e, sesi!);
        else throw e;
      }
    });
  const kirim = () =>
    kerjakan(async () => {
      try {
        await minta({ type: "asistenKirim", id: sesi!.id, versi: sesi!.versi });
      } catch (e) {
        if (e instanceof GagalMinta && e.status === 410) return hilang(e, sesi!);
        if (e instanceof GagalMinta && e.status === 409) {
          setSesi((await minta<{ _asisten: Sesi }>({ type: "asistenLihat", id: sesi!.id }))._asisten);
        }
        throw e;
      }
      ingatan.simpan({ teks: "" });
      setSesi({ ...sesi!, status: "terkirim" });
      window.scrollTo({ top: 0 });
      void portal.reload();
    });
  const ulang = () => {
    if (sesi && sesi.status !== "terkirim") void minta({ type: "asistenHentikan", id: sesi.id }).catch(() => {});
    ingatan.simpan({ teks });
    setSesi(null);
    setGalat("");
    setRincian(false);
  };

  if (!sesi) {
    return (
      <>
        <Kepala judul="Mau masak apa?" kembali={kembali} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void mulai(teks);
          }}
        >
          <textarea aria-label="Tulis kebutuhan Anda" rows={4} maxLength={500} required minLength={3} value={teks} disabled={sibuk || memuat} onChange={(e) => setTeks(e.target.value)} placeholder="Sup sayur untuk 500 porsi, Jumat depan. Maksimal 1 juta." />
          <p className="md-ket">Sebutkan masakan, jumlah porsi, tanggal, dan batas biaya kalau ada. Jangan tulis data pribadi.</p>
          <h2>Contoh</h2>
          <div className="md-tumpuk">
            {CONTOH.map((c) => (
              <button key={c} type="button" className="md-contoh" disabled={sibuk} onClick={() => setTeks(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="md-bawah">
            <Galat>{galat}</Galat>
            <p className="md-aman">
              <Ikon nama="cek" tebal={2.6} /> Asisten hanya menyiapkan. Pesanan baru terkirim setelah Anda setuju.
            </p>
            <Tombol gaya="kuning" type="submit" disabled={sibuk || memuat || teks.trim().length < 3}>
              {sibuk ? "Mengirim…" : "Buat rencana belanja"}
            </Tombol>
          </div>
        </form>
      </>
    );
  }

  if (sesi.status === "terkirim") {
    return (
      <Selesai
        judul="Pesanan terkirim"
        ket={sesi.rencana ? `${angkaTeks(sesi.rencana.baris.reduce((n, b) => n + b.kg, 0))} kg untuk ${tanggalLengkap(sesi.rencana.tanggal)}` : ""}
        lanjut={["Ketua kelompok memeriksa", "Petani menjawab sanggup atau tidak", "Anda menyetujui harganya"]}
      >
        <Tombol gaya="kuning" onClick={bukaPesanan}>Lihat pesanan</Tombol>
        <Tombol onClick={kembali}>Kembali ke beranda</Tombol>
        <p className="md-ket tengah">Bisa dibatalkan selama ketua belum setuju</p>
      </Selesai>
    );
  }

  const permintaan = (
    <div className="md-kutip">
      <small>Permintaan Anda</small>
      <b>“{sesi.teks}”</b>
    </div>
  );
  const langkah = sesi.langkah.length > 0 && (
    <section className="md-kartu">
      <ol className="md-langkah" aria-live="polite">
        {sesi.langkah.map((l, n) => (
          <li key={n} className={l.anda ? "anda" : ""}>
            <span>
              <Ikon nama={l.anda ? "orang" : "cek"} s={20} tebal={2.8} />
            </span>
            <div>
              <b>{l.judul}</b>
              <small>{l.rincian}</small>
            </div>
          </li>
        ))}
        {sesi.status === "bekerja" && (
          <li className="kini">
            <span />
            <div>
              <b>Menentukan langkah berikutnya</b>
              <small>Sedang dikerjakan</small>
            </div>
          </li>
        )}
      </ol>
      {!sesi.ai && sesi.status !== "bekerja" && <p className="md-ket">Dihitung tanpa AI</p>}
    </section>
  );
  const ubahPermintaan = <Tombol disabled={sibuk} onClick={ulang}>Ubah permintaan</Tombol>;

  let utama: ReactNode = null;
  if (sesi.status === "bekerja") {
    utama = (
      <div className="md-bawah">
        <p className="tengah">Belum ada yang dipesan</p>
        <Tombol onClick={ulang}>Hentikan</Tombol>
      </div>
    );
  } else if (sesi.status === "pilihan" && sesi.pilihan) {
    utama = (
      <div className="md-tumpuk">
        <Info ikon="uang">{sesi.pilihan.alasan}</Info>
        {sesi.pilihan.isi.map((p, n) => (
          <section key={p.judul} className="md-kartu">
            <div className="md-item">
              <Sayur bahan={p.commodity} s={52} />
              <span>
                <b>{p.judul}</b>
                <small>{p.rincian}</small>
              </span>
            </div>
            <div className="md-harga">
              <b>{formatRupiah(p.total)}</b>
              <span>{sesi.batas === undefined ? "Perkiraan" : p.lewat ? `Lewat ${formatRupiah(p.lewat)}` : "Masuk batas"}</span>
            </div>
            <Tombol gaya={n === 0 ? "hijau" : "muda"} disabled={sibuk} onClick={() => void jawab({ nomor: n })}>
              {p.tombol}
            </Tombol>
          </section>
        ))}
        <Galat>{galat}</Galat>
        {ubahPermintaan}
      </div>
    );
  } else if (sesi.status === "takaran" && sesi.takaran) {
    utama = <CekTakaran key={sesi.versi} takaran={sesi.takaran} catatan={sesi.catatan} sibuk={sibuk} galat={galat} kirim={(items) => void jawab({ items })} />;
  } else if (sesi.status === "tanya" && sesi.perlu) {
    utama = <Tanya key={sesi.versi} perlu={sesi.perlu} menu={sesi.menu} sibuk={sibuk} galat={galat} kirim={(isi) => void jawab({ isi })} />;
  } else if (sesi.status === "rencana" && sesi.rencana) {
    utama = (
      <LihatRencana key={sesi.versi} sesi={sesi} rencana={sesi.rencana} sibuk={sibuk} galat={galat} rincian={rincian} bukaRincian={() => {
          setRincian(!rincian);
          // Di HP langkahnya tampil di atas rencana, jadi mulai dibaca dari atas.
          if (window.innerWidth < 860) window.scrollTo({ top: 0 });
        }} kirim={() => void kirim()} ubah={(items) => void jawab({ items })} />
    );
  } else if (sesi.status === "gagal") {
    const kode = sesi.gagal?.kode ?? "gangguan";
    utama = (
      <div className="md-tumpuk">
        <section className="md-kartu tengah">
          <span className="md-jam">
            <Ikon nama={kode === "gangguan" ? "jam" : "tanya"} s={38} tebal={2} />
          </span>
          <h2>{{ gangguan: "Asisten belum bisa menjawab", resep: "Resepnya belum ada", stok: "Stoknya sedang kurang", paham: "Asisten belum paham" }[kode]}</h2>
          <p>{sesi.gagal?.pesan}</p>
          <p className="md-ket">Tulisan Anda tersimpan dan belum ada yang dipesan.</p>
        </section>
        <Galat>{galat}</Galat>
        {kode === "resep" ? (
          <Tombol gaya="kuning" onClick={() => isiResep(sesi.menu)}>Isi resep {sesi.menu.toLowerCase()}</Tombol>
        ) : kode === "gangguan" ? (
          <Tombol gaya="kuning" disabled={sibuk} onClick={() => void mulai(sesi.teks)}>Coba lagi</Tombol>
        ) : null}
        {ubahPermintaan}
        <Tombol onClick={bukaBelanja}>Pilih bahan sendiri</Tombol>
      </div>
    );
  }

  return (
    <>
      <Kepala judul={sesi.takaran && sesi.status === "takaran" ? `Cek takaran ${sesi.takaran.nama.toLowerCase()}` : JUDUL[sesi.status]} kembali={ulang} />
      <div className={`md-alur ${sesi.status}${rincian ? " rinci" : ""}`}>
        <div className="md-alur-langkah md-tumpuk">
          {permintaan}
          {langkah}
        </div>
        <div className="md-alur-utama">{utama}</div>
      </div>
    </>
  );
}

function CekTakaran({ takaran, catatan, sibuk, galat, kirim }: { takaran: NonNullable<Sesi["takaran"]>; catatan: string[]; sibuk: boolean; galat: string; kirim: (items: { commodity: Commodity; kg: number }[]) => void }) {
  const [isi, setIsi] = useState<IsiBerat[]>(() => dariBerat(takaran.items));
  const [pilih, setPilih] = useState(false);
  return (
    <div className="md-tumpuk">
      <Info ikon="tanya">
        <b>Perkiraan asisten, tolong dicek.</b> {takaran.nama} belum ada di resep Anda.
      </Info>
      <section className="md-kartu">
        <div className="md-jumlah">
          <b>Untuk {angkaTeks(takaran.porsi)} porsi</b>
          <b>{jumlahBerat(isi)} kg</b>
        </div>
        <AturBerat isi={isi} ubah={setIsi} porsi={takaran.porsi} />
      </section>
      <p className="md-ket">Angka gram adalah takaran untuk satu porsi.</p>
      {catatan.map((c) => (
        <Info key={c} ikon="tanya">{c}</Info>
      ))}
      <Tombol aria-expanded={pilih} onClick={() => setPilih(!pilih)}>
        {pilih ? "Selesai memilih" : "Tambah atau hapus sayur"}
      </Tombol>
      {pilih && (
        <PilihSayur
          dipilih={isi.map((x) => x.commodity)}
          ubah={(c) => setIsi(isi.some((x) => x.commodity === c) ? isi.filter((x) => x.commodity !== c) : [...isi, { commodity: c, teks: "1" }])}
        />
      )}
      <div className="md-bawah">
        <Galat>{galat}</Galat>
        <p className="tengah">Resep ini ikut tersimpan di Resep saya</p>
        <Tombol gaya="hijau" disabled={sibuk || !beratSah(isi)} onClick={() => kirim(keBerat(isi))}>Takaran sudah benar</Tombol>
      </div>
    </div>
  );
}

function Tanya({ perlu, menu, sibuk, galat, kirim }: { perlu: "menu" | "porsi" | "tanggal"; menu: string; sibuk: boolean; galat: string; kirim: (isi: string | number) => void }) {
  const [isi, setIsi] = useState(perlu === "tanggal" ? wib(1) : perlu === "porsi" ? "100" : "");
  const sah = perlu === "porsi" ? Number(isi) >= 1 && Number(isi) <= 100000 : perlu === "tanggal" ? isi >= wib() : isi.trim().length >= 3;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        kirim(perlu === "porsi" ? Number(isi) : isi.trim());
      }}
    >
      <section className="md-kartu">
        <label className="md-isian">
          <b>{perlu === "porsi" ? `${menu || "Masakannya"} untuk berapa porsi?` : perlu === "tanggal" ? "Dikirim tanggal berapa?" : "Masakan atau bahan apa yang Anda butuhkan?"}</b>
          {perlu === "porsi" ? (
            <input type="text" inputMode="numeric" value={isi} onChange={(e) => setIsi(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          ) : perlu === "tanggal" ? (
            <input type="date" min={wib()} value={isi} onChange={(e) => setIsi(e.target.value)} />
          ) : (
            <input type="text" maxLength={200} value={isi} placeholder="Sup sayur" onChange={(e) => setIsi(e.target.value)} />
          )}
        </label>
        {perlu !== "menu" && (
          <div className="md-cepat">
            {(perlu === "porsi" ? [["50", "50"], ["100", "100"], ["200", "200"], ["500", "500"]] : [["Besok", wib(1)], ["Lusa", wib(2)], ["7 hari lagi", wib(7)]]).map(([t, v]) => (
              <Tombol key={t} gaya="muda" aria-pressed={isi === v} onClick={() => setIsi(v)}>{t}</Tombol>
            ))}
          </div>
        )}
      </section>
      <div className="md-bawah">
        <Galat>{galat}</Galat>
        <Tombol gaya="kuning" type="submit" disabled={sibuk || !sah}>Lanjut</Tombol>
      </div>
    </form>
  );
}

function LihatRencana({ sesi, rencana, sibuk, galat, rincian, bukaRincian, kirim, ubah }: {
  sesi: Sesi; rencana: NonNullable<Sesi["rencana"]>; sibuk: boolean; galat: string; rincian: boolean; bukaRincian: () => void; kirim: () => void;
  ubah: (items: { commodity: Commodity; kg: number }[]) => void;
}) {
  const [isi, setIsi] = useState<IsiBerat[] | null>(null);
  const lewat = rencana.batas ? rencana.total - rencana.batas : 0;
  if (isi) {
    return (
      <div className="md-tumpuk">
        <section className="md-kartu">
          <div className="md-jumlah">
            <b>Ubah jumlah</b>
            <b>{jumlahBerat(isi)} kg</b>
          </div>
          <AturBerat isi={isi} ubah={setIsi} bulat />
        </section>
        <div className="md-bawah">
          <Galat>{galat}</Galat>
          <Tombol gaya="hijau" disabled={sibuk || !beratSah(isi)} onClick={() => ubah(keBerat(isi))}>Hitung lagi</Tombol>
          <Tombol onClick={() => setIsi(null)}>Batal</Tombol>
        </div>
      </div>
    );
  }
  return (
    <div className="md-tumpuk">
      <section className="md-kartu">
        <h2>{rencana.judul}</h2>
        <p>Dikirim {tanggalLengkap(rencana.tanggal)}</p>
        <ul className="md-daftar">
          {rencana.baris.map((b) => (
            <li key={b.commodity} className="md-item">
              <Sayur bahan={b.commodity} />
              <span>
                <b>{angkaTeks(b.kg)} kg {namaBahan(b.commodity).toLowerCase()}</b>
                <small>Dari {b.dari.map((d) => (b.dari.length > 1 ? `${d.desa} ${angkaTeks(d.kg)} kg` : d.desa)).join(", ")}</small>
              </span>
              <b>{formatRupiah(b.kg * b.harga)}</b>
            </li>
          ))}
        </ul>
        <div className="md-total">
          <span>Perkiraan</span>
          <b>{formatRupiah(rencana.total)}</b>
        </div>
        {rencana.batas !== undefined && (
          <p className="md-ket">{lewat > 0 ? `${formatRupiah(lewat)} di atas batas Anda` : lewat === 0 ? "Pas dengan batas biaya Anda" : `${formatRupiah(-lewat)} di bawah batas Anda`}</p>
        )}
      </section>
      {rencana.catatan.map((c) => (
        <Info key={c} ikon="tanya">{c}</Info>
      ))}
      <div className="md-dua">
        <Tombol disabled={sibuk} onClick={() => setIsi(dariBerat(rencana.baris))}>Ubah jumlah</Tombol>
        <Tombol aria-expanded={rincian} onClick={bukaRincian}>{rincian ? "Tutup hitungan" : "Cara dihitung"}</Tombol>
      </div>
      {rincian && sesi.resep && (
        <section className="md-kartu">
          <h2>Takaran {sesi.resep.nama.toLowerCase()} per porsi</h2>
          <ul className="md-takaran">
            {sesi.resep.bahan.map((b) => (
              <li key={b.commodity}>
                <span>{namaBahan(b.commodity)}</span>
                <b>{angkaTeks(b.gram)} gram</b>
              </li>
            ))}
          </ul>
          <p className="md-ket">Dikali jumlah porsi, lalu dibulatkan ke atas menjadi kg.</p>
        </section>
      )}
      <div className="md-bawah">
        <Galat>{galat}</Galat>
        <p className="tengah">Harga pasti ditentukan ketua kelompok</p>
        <Tombol gaya="kuning" disabled={sibuk} onClick={kirim}>{sibuk ? "Mengirim…" : "Setuju, kirim pesanan"}</Tombol>
      </div>
    </div>
  );
}
