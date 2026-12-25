"use client";

// Portal petani: menjawab permintaan, mengisi stok, dan melihat riwayat.

import { useState, type ReactNode } from "react";
import { besar, kgTeks, susunKartu, type Kartu, type KartuKuota } from "@/lib/kartu";
import { dipesan, jumlah, kapanDiisi, stokGabungan } from "@/lib/stok";
import { COMMODITY_KEYS, isOrderHistory, type Commodity, type Farmer, type ScopedAppState } from "@/lib/types";
import { Bingkai, Kabar, Lembar, namaOrang, Profil, Salam, Wajah } from "./Bingkai";
import { AturAngka, Baris, Ikon, Info, Kepala, KotakIkon, namaBahan, PilihSayur, Saklar, Sayur, Selesai, tanggalLengkap, Tombol, type Portal } from "./Dasar";
import { Jawab } from "./Jawab";
import { Lokasi } from "./Lokasi";
import { BarisPesanan, Pesanan } from "./Pesanan";

type Layar = "beranda" | "stok" | "pilih" | "riwayat" | "profil" | "kabar" | "kebun" | "lokasi";

/** Isi `updateStock` dengan angka yang sedang tampil di layar. */
const simpanKebun = (f: Farmer, ubah: { landHa?: number; readyForHarvest?: boolean } = {}) => ({
  type: "updateStock",
  stock: f.stock,
  landHa: ubah.landHa ?? f.landHa,
  readyForHarvest: ubah.readyForHarvest ?? f.readyForHarvest !== false,
});

function UbahStok({ c, petani, state, portal, tutup }: { c: Commodity; petani: Farmer; state: ScopedAppState; portal: Portal; tutup: () => void }) {
  const kini = petani.stock[c] ?? 0;
  const pesan = dipesan(state.orders, petani.id, c);
  const bisa = Math.max(0, kini - pesan);
  const [arah, setArah] = useState<"tambah" | "kurang">("tambah");
  const [n, setN] = useState(5);
  const nama = namaBahan(c);
  const kurang = arah === "kurang";
  const sah = Number.isSafeInteger(n) && n > 0 && (!kurang || n <= bisa);
  const jadi = kurang ? kini - n : kini + n;
  const pilihArah = (a: "tambah" | "kurang") => {
    setArah(a);
    if (a === "kurang") setN(Math.min(n || 5, bisa));
    else setN(n || 5);
  };
  return (
    <Lembar judul={nama} tutup={tutup} portal={portal}>
      <div className="md-item">
        <Sayur bahan={c} />
        <span>
          <small>Stok sekarang</small>
          <strong>{kgTeks(kini)}</strong>
        </span>
      </div>
      {kini > 0 && <Saklar label="Tambah atau kurangi" pilihan={[["tambah", "Tambah"], ["kurang", "Kurangi"]]} nilai={arah} ubah={pilihArah} />}
      {kurang && bisa === 0 ? (
        <Info ikon="tanya">Semua {nama.toLowerCase()} Anda sudah dipesan, jadi belum bisa dikurangi.</Info>
      ) : (
        <>
          <AturAngka label={`${kurang ? "pengurangan" : "tambahan"} ${nama.toLowerCase()}`} satuan="kg" nilai={n} ubah={setN} maks={kurang ? bisa : 999_999} />
          <div className="md-cepat">
            {[5, 10, 50].map((x) => (
              <Tombol key={x} gaya="muda" onClick={() => setN(Math.min(kurang ? bisa : 999_999, (n || 0) + x))}>+{x}</Tombol>
            ))}
          </div>
          {kurang && pesan > 0 && <Info ikon="nota">{kgTeks(pesan)} sudah dipesan, jadi paling banyak dikurangi {kgTeks(bisa)}.</Info>}
          {sah && <p className="tengah">{kini.toLocaleString("id-ID")} {kurang ? "−" : "+"} {n.toLocaleString("id-ID")} jadi <b>{kgTeks(jadi)}</b></p>}
        </>
      )}
      <Tombol
        gaya="hijau"
        disabled={portal.busy || !sah}
        onClick={async () => {
          if (await portal.act({ type: "ubahStok", commodity: c, selisih: kurang ? -n : n }, `Stok ${nama.toLowerCase()} sekarang ${kgTeks(jadi)}.`)) tutup();
        }}
      >
        {portal.busy ? "Menyimpan…" : sah ? `Simpan, jadi ${kgTeks(jadi)}` : "Simpan"}
      </Tombol>
      <Tombol disabled={portal.busy} onClick={tutup}>Kembali</Tombol>
    </Lembar>
  );
}

function StokSaya({ petani, state, portal, pilih }: { petani: Farmer; state: ScopedAppState; portal: Portal; pilih: () => void }) {
  const [buka, setBuka] = useState<Commodity | null>(null);
  const semua = stokGabungan([petani], state.orders).filter((b) => b.kg > 0 || b.dipesan > 0 || !petani.tanaman || petani.tanaman.includes(b.commodity));
  const ada = semua.filter((b) => b.kg > 0);
  const habis = semua.filter((b) => b.kg <= 0);
  const kapan = kapanDiisi(petani.stockUpdatedAt);
  return (
    <>
      <Kepala judul="Stok saya" sub={kapan.teks} />
      <div className="md-tumpuk">
        {petani.readyForHarvest === false && (
          <>
            <Info ikon="tanya">Stok Anda sedang disembunyikan, jadi belum bisa dipesan.</Info>
            <Tombol gaya="hijau" disabled={portal.busy} onClick={() => void portal.act(simpanKebun(petani, { readyForHarvest: true }), "Stok Anda bisa dipesan lagi.")}>Tampilkan ke catering</Tombol>
          </>
        )}
        <div className="md-dua">
          <Tombol disabled={portal.busy || kapan.hariIni} onClick={() => void portal.act(simpanKebun(petani), "Terima kasih, stok sudah diperiksa hari ini.")}>
            {kapan.hariIni ? "Sudah diperiksa" : "Stok masih sama"}
          </Tombol>
          <Tombol gaya="muda" onClick={pilih}>Pilih tanaman</Tombol>
        </div>
        <ul className="md-etalase">
          {ada.map((b) => (
            <li key={b.commodity} className="md-kartu">
              <Sayur bahan={b.commodity} s={52} />
              <span>
                <b>{namaBahan(b.commodity)}</b>
                <strong>{kgTeks(b.kg)}</strong>
                {b.dipesan > 0 && <small>{kgTeks(b.dipesan)} dipesan</small>}
              </span>
              <Tombol gaya="muda" aria-label={`Ubah stok ${namaBahan(b.commodity)}`} onClick={() => setBuka(b.commodity)}>Ubah</Tombol>
            </li>
          ))}
        </ul>
        {ada.length === 0 && <p className="md-ket">Belum ada stok. Isi sayur yang siap dipanen di bawah ini.</p>}
        {habis.length > 0 && (
          <>
            <h2>Stok habis</h2>
            <ul className="md-etalase">
              {habis.map((b) => (
                <li key={b.commodity} className="md-kartu kosong">
                  <Sayur bahan={b.commodity} s={46} />
                  <span>
                    <b>{namaBahan(b.commodity)}</b>
                    <small>0 kg</small>
                  </span>
                  <Tombol aria-label={`Isi stok ${namaBahan(b.commodity)}`} onClick={() => setBuka(b.commodity)}>Isi stok</Tombol>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {buka && <UbahStok key={buka} c={buka} petani={petani} state={state} portal={portal} tutup={() => setBuka(null)} />}
    </>
  );
}

function PilihTanaman({ petani, state, portal, kembali }: { petani: Farmer; state: ScopedAppState; portal: Portal; kembali: () => void }) {
  const wajib = COMMODITY_KEYS.filter((c) => (petani.stock[c] ?? 0) > 0 || dipesan(state.orders, petani.id, c) > 0);
  const [isi, setIsi] = useState<Commodity[]>(() => COMMODITY_KEYS.filter((c) => wajib.includes(c) || !petani.tanaman || petani.tanaman.includes(c)));
  const [tahan, setTahan] = useState<Commodity | null>(null);
  return (
    <div className="md-sempit">
      <Kepala judul="Pilih tanaman" sub="Hanya yang dipilih yang tampil di stok Anda" kembali={kembali} />
      <PilihSayur
        dipilih={isi}
        ubah={(c) => {
          const lepas = isi.includes(c);
          setTahan(lepas && wajib.includes(c) ? c : null);
          if (!lepas) setIsi([...isi, c]);
          else if (!wajib.includes(c)) setIsi(isi.filter((x) => x !== c));
        }}
      />
      <div className="md-bawah">
        {tahan ? <Info ikon="tanya">{namaBahan(tahan)} masih ada stoknya atau sedang dipesan, jadi belum bisa dilepas.</Info> : null}
        <Tombol
          gaya="hijau"
          disabled={portal.busy || isi.length === 0}
          onClick={async () => {
            if (await portal.act({ type: "pilihTanaman", tanaman: isi }, "Pilihan tanaman disimpan.")) kembali();
          }}
        >
          {portal.busy ? "Menyimpan…" : `Simpan ${isi.length} tanaman`}
        </Tombol>
      </div>
    </div>
  );
}

function Kebun({ petani, portal, kembali, lokasi }: { petani: Farmer; portal: Portal; kembali: () => void; lokasi: () => void }) {
  const [luas, setLuas] = useState(() => String(petani.landHa).replace(".", ","));
  const siap = petani.readyForHarvest !== false;
  const ha = Number(luas.replace(",", "."));
  return (
    <div className="md-sempit">
      <Kepala judul="Kebun saya" kembali={kembali} />
      <div className="md-tumpuk longgar">
        <Baris gambar={<KotakIkon nama="pin" />} judul="Lokasi kebun" ket={petani.village} onClick={lokasi} />
        <label className="md-isian">
          <b>Luas lahan dalam hektare</b>
          <input type="text" inputMode="decimal" value={luas} onChange={(e) => setLuas(e.target.value.replace(/[^\d.,]/g, "").slice(0, 6))} />
        </label>
        <Tombol gaya="hijau" disabled={portal.busy || !(ha >= 0.1) || ha === petani.landHa} onClick={() => void portal.act(simpanKebun(petani, { landHa: ha }), "Luas lahan disimpan.")}>Simpan luas lahan</Tombol>
        <section className="md-kartu">
          <h2>{siap ? "Stok bisa dipesan" : "Stok disembunyikan"}</h2>
          <p className="md-jarak">{siap ? "Catering bisa melihat dan memesan stok Anda." : "Catering belum bisa memesan stok Anda."}</p>
          <Tombol gaya={siap ? "putih" : "hijau"} disabled={portal.busy} onClick={() => void portal.act(simpanKebun(petani, { readyForHarvest: !siap }), siap ? "Stok Anda disembunyikan dulu." : "Stok Anda bisa dipesan lagi.")}>
            {siap ? "Sembunyikan dulu" : "Tampilkan ke catering"}
          </Tombol>
        </section>
      </div>
    </div>
  );
}

export function PetaniMudah({ portal, state, petani }: { portal: Portal; state: ScopedAppState; petani: Farmer }) {
  const [layar, setLayar] = useState<Layar>("beranda");
  const [pilih, setPilih] = useState<string | null>(null);
  const [usai, setUsai] = useState<{ kartu: KartuKuota; ya: boolean; kg: number } | null>(null);
  const ke = (l: Layar) => {
    setLayar(l);
    setPilih(null);
    setUsai(null);
    window.scrollTo({ top: 0 });
  };
  const buka = (id: string | null) => {
    setPilih(id);
    window.scrollTo({ top: 0 });
  };
  const beres = (k: Kartu, body: Record<string, unknown>) => {
    if (k.jenis !== "kuota") return;
    portal.setToast(null);
    setUsai({ kartu: k, ya: body.approve === true, kg: Number(body.acceptedKg ?? k.kg) });
  };
  const nama = namaOrang(petani.name);
  const kelompok = state.groups.find((g) => g.id === petani.groupId);
  const kartu = susunKartu(state).filter((k): k is KartuKuota => k.jenis === "kuota");
  const jalan = state.orders.filter((o) => !isOrderHistory(o) && !kartu.some((k) => k.orderId === o.id) && o.quotas.some((q) => q.status !== "keluar" && q.kg > 0));

  let isi: ReactNode;
  if (usai) {
    const sayur = namaBahan(usai.kartu.commodity).toLowerCase();
    const tanggal = tanggalLengkap((state.orders.find((o) => o.id === usai.kartu.orderId)?.deliveryDate ?? usai.kartu.dibuat).slice(0, 10));
    isi = (
      <Selesai
        gambar={<Wajah nama={nama} s={112} />}
        judul={`Terima kasih, ${nama}`}
        ket={usai.ya ? `Anda sanggup ${kgTeks(usai.kg)} ${sayur}` : "Jawaban Anda sudah terkirim"}
        lanjut={usai.ya ? ["Ketua menentukan harga", "Catering menyetujui", `Siapkan ${sayur} untuk ${tanggal}`] : [`${besar(sayur)} ditawarkan ke petani lain`, "Anda tidak perlu melakukan apa-apa"]}
      >
        <Tombol gaya="hijau" onClick={() => ke("beranda")}>Kembali ke beranda</Tombol>
      </Selesai>
    );
  } else if (layar === "stok") isi = <StokSaya petani={petani} state={state} portal={portal} pilih={() => ke("pilih")} />;
  else if (layar === "pilih") isi = <PilihTanaman petani={petani} state={state} portal={portal} kembali={() => ke("stok")} />;
  else if (layar === "riwayat") isi = <Pesanan state={state} portal={portal} pilih={pilih} setPilih={buka} judul="Riwayat" beres={beres} />;
  else if (layar === "kabar") isi = <Kabar state={state} kembali={() => ke("beranda")} />;
  else if (layar === "kebun") isi = <Kebun petani={petani} portal={portal} kembali={() => ke("profil")} lokasi={() => ke("lokasi")} />;
  else if (layar === "lokasi") isi = <Lokasi portal={portal} judul="Lokasi kebun" label="Nama desa" desa awal={{ lat: petani.lat, lng: petani.lng, label: petani.village }} kembali={() => ke("kebun")} />;
  else if (layar === "profil") {
    isi = (
      <Profil portal={portal} state={state} gambar={<Wajah nama={nama} s={76} />} nama={nama} peran="Petani">
        <Baris gambar={<KotakIkon nama="daun" />} judul="Kebun saya" ket={`${petani.village}, ${petani.landHa.toLocaleString("id-ID")} hektare`} onClick={() => ke("kebun")} />
        {kelompok && (
          <div className="md-baris">
            <KotakIkon nama="kelompok" />
            <span>
              <b>{kelompok.name}</b>
              <small>Ketua {kelompok.leaderName}</small>
            </span>
          </div>
        )}
      </Profil>
    );
  } else {
    const stok = stokGabungan([petani], state.orders);
    const kapan = kapanDiisi(petani.stockUpdatedAt);
    isi = (
      <>
        <Salam gambar={<Wajah nama={nama} />} nama={nama} kabar={() => ke("kabar")} />
        <div className="md-beranda">
          <div>
            <h2>{kartu.length ? "Perlu dijawab" : "Permintaan baru"}</h2>
            <div className="md-tumpuk">
              {kartu.length === 0 && (
                <section className="md-kartu tengah">
                  <Ikon nama="cek" s={34} tebal={2.6} />
                  <b>Semua sudah dijawab</b>
                  <p className="md-ket">Permintaan baru akan muncul di sini.</p>
                </section>
              )}
              {kartu.map((k) => (
                <Jawab key={k.id} kartu={k} portal={portal} state={state} beres={beres} />
              ))}
            </div>
          </div>
          <div>
            <h2>Lainnya</h2>
            <div className="md-tumpuk">
              <button type="button" className="md-ajak md-ketuk" onClick={() => ke("stok")}>
                <span>
                  Stok Anda
                  <strong>{kgTeks(jumlah(stok).kg)}</strong>
                  {kapan.hariIni ? kapan.teks : `${kapan.teks}. Mohon diperiksa.`}
                </span>
                <Ikon nama="kanan" />
              </button>
              {jalan.slice(0, 3).map((o) => (
                <BarisPesanan
                  key={o.id}
                  order={o}
                  state={state}
                  onClick={() => {
                    ke("riwayat");
                    buka(o.id);
                  }}
                />
              ))}
              {jalan.length > 3 && <Tombol onClick={() => ke("riwayat")}>Lihat semua, {jalan.length} pesanan</Tombol>}
            </div>
          </div>
        </div>
      </>
    );
  }
  return (
    <Bingkai
      portal={portal}
      penuh={layar === "pilih"}
      menu={[
        { nama: "Beranda", ikon: "rumah", aktif: ["beranda", "kabar"].includes(layar), aksi: () => ke("beranda") },
        { nama: "Stok saya", ikon: "kotak", aktif: ["stok", "pilih"].includes(layar), aksi: () => ke("stok") },
        { nama: "Riwayat", ikon: "nota", aktif: layar === "riwayat", aksi: () => ke("riwayat") },
        { nama: "Profil", ikon: "orang", aktif: ["profil", "kebun", "lokasi"].includes(layar), aksi: () => ke("profil") },
      ]}
    >
      {isi}
    </Bingkai>
  );
}
