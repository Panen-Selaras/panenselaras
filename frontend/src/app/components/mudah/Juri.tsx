"use client";

// Portal juri: memantau semua pesanan, stok tiap kelompok, dan catatan kerja sistem.

import { useState, type ReactNode } from "react";
import { hitungBagiHasil } from "@/lib/client-tools";
import { kgTeks } from "@/lib/kartu";
import { formatRupiah, type ScopedAppState } from "@/lib/types";
import { auditDisplay } from "../../juri/audit";
import { teksBersih } from "../portal";
import { Bingkai, Inisial, Lembar, Profil } from "./Bingkai";
import { Fakta, Info, Kepala, Tombol, type Portal } from "./Dasar";
import { Pesanan } from "./Pesanan";
import { StokDesa } from "./StokDesa";

type Layar = "pesanan" | "stok" | "catatan" | "profil";

function Hasil({ state }: { state: ScopedAppState }) {
  const diterima = state.orders.filter((o) => o.deliveryStatus === "diterima");
  const penuh = diterima.filter((o) => o.totalKg === (o.originalTotalKg ?? o.totalKg)).length;
  const gagal = state.orders.filter((o) => o.status === "gagal").length;
  const kontrak = state.orders.filter((o) => o.acceptedAt);
  const menit = kontrak.reduce((n, o) => n + Date.parse(o.acceptedAt!) - Date.parse(o.createdAt), 0) / (kontrak.length || 1) / 60000;
  const petani = new Map<string, { kg: number; nilai: number }>();
  for (const o of diterima) {
    for (const p of hitungBagiHasil(o.quotas, o).perPetani) {
      const x = petani.get(p.farmerId) ?? { kg: 0, nilai: 0 };
      petani.set(p.farmerId, { kg: x.kg + p.kg, nilai: x.nilai + p.nilai });
    }
  }
  return (
    <section className="md-kartu">
      <h2>Hasil pengadaan, data contoh</h2>
      <Fakta
        isi={[
          ["Diterima penuh", `${penuh} pesanan`],
          ["Diterima sebagian", `${diterima.length - penuh} pesanan`],
          ["Batal", `${gagal} pesanan`],
          ["Masih diproses", `${state.orders.length - diterima.length - gagal} pesanan`],
          ["Pesan sampai kontrak", kontrak.length ? `${menit.toLocaleString("id-ID", { maximumFractionDigits: 1 })} menit` : "Belum ada kontrak"],
        ]}
      />
      {petani.size > 0 && (
        <details className="md-lipat">
          <summary>Nilai kotor tiap petani</summary>
          <Fakta isi={[...petani].map(([id, t]): [string, string] => [state.farmers.find((f) => f.id === id)?.name ?? id, `${kgTeks(t.kg)}, ${formatRupiah(t.nilai)}`])} />
          <small>Dihitung dari barang yang diterima, belum dikurangi biaya.</small>
        </details>
      )}
    </section>
  );
}

function Catatan({ state }: { state: ScopedAppState }) {
  const [cari, setCari] = useState("");
  const [banyak, setBanyak] = useState(30);
  const kata = cari.trim().toLowerCase();
  const isi = [...state.logs].sort((a, b) => b.id - a.id).map(auditDisplay).filter((l) => [l.reference, l.tool, l.input, l.output].join(" ").toLowerCase().includes(kata));
  return (
    <div className="md-lega">
      <Kepala judul="Catatan sistem" sub={`Asisten ${state.geminiActive ? "memakai Gemini" : "memakai perhitungan lokal"}`} />
      <div className="md-tumpuk">
        <label className="md-isian">
          <b>Cari nomor pesanan atau kata</b>
          <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} />
        </label>
        {isi.length === 0 && <p className="md-ket">Tidak ada catatan yang cocok.</p>}
        {isi.slice(0, banyak).map((l) => (
          <section key={l.id} className="md-kartu">
            <b>{l.tool}</b>
            <small>{new Date(l.time).toLocaleString("id-ID", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}{l.reference ? `, ${l.reference}` : ""}</small>
            <p>{teksBersih(l.input)}</p>
            <p className="md-ket">{teksBersih(l.output)}</p>
          </section>
        ))}
        {isi.length > banyak && <Tombol onClick={() => setBanyak(banyak + 30)}>Tampilkan lagi</Tombol>}
      </div>
    </div>
  );
}

export function JuriMudah({ portal, state }: { portal: Portal; state: ScopedAppState }) {
  const [layar, setLayar] = useState<Layar>("pesanan");
  const [pilih, setPilih] = useState<string | null>(null);
  const [asal, setAsal] = useState("");
  const [yakin, setYakin] = useState(false);
  const ke = (l: Layar, id: string | null = null) => {
    setLayar(l);
    setPilih(id);
    window.scrollTo({ top: 0 });
  };
  let isi: ReactNode;
  if (layar === "stok") {
    isi = (
      <StokDesa petani={state.farmers.filter((f) => !asal || f.groupId === asal)} orders={state.orders} judul="Stok petani" pilih={pilih} setPilih={(id) => ke("stok", id)}>
        <label className="md-isian">
          <b>Kelompok</b>
          <select value={asal} onChange={(e) => setAsal(e.target.value)}>
            <option value="">Semua kelompok</option>
            {state.groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        </label>
      </StokDesa>
    );
  } else if (layar === "catatan") isi = <Catatan state={state} />;
  else if (layar === "profil") {
    isi = (
      <Profil portal={portal} state={state} gambar={<Inisial nama={state.user.name} s={76} />} nama={state.user.name} peran="Juri">
        <Hasil state={state} />
        <Tombol disabled={portal.busy} onClick={() => setYakin(true)}>Kembalikan data contoh</Tombol>
      </Profil>
    );
  } else isi = <Pesanan state={state} portal={portal} pilih={pilih} setPilih={(id) => ke("pesanan", id)} />;
  return (
    <Bingkai
      portal={portal}
      menu={[
        { nama: "Pesanan", ikon: "nota", aktif: layar === "pesanan", aksi: () => ke("pesanan") },
        { nama: "Stok", ikon: "kotak", aktif: layar === "stok", aksi: () => ke("stok") },
        { nama: "Catatan", ikon: "log", aktif: layar === "catatan", aksi: () => ke("catatan") },
        { nama: "Profil", ikon: "orang", aktif: layar === "profil", aksi: () => ke("profil") },
      ]}
    >
      {isi}
      {yakin && (
        <Lembar judul="Kembalikan data contoh?" tutup={() => setYakin(false)} portal={portal}>
          <Info ikon="tanya">Semua pesanan dan perubahan stok di semua akun kembali ke kondisi awal.</Info>
          <Tombol
            gaya="merah"
            disabled={portal.busy}
            onClick={async () => {
              if (await portal.act({ type: "reset" }, "Data contoh sudah dikembalikan.")) setYakin(false);
            }}
          >
            Ya, kembalikan
          </Tombol>
          <Tombol disabled={portal.busy} onClick={() => setYakin(false)}>Tidak jadi</Tombol>
        </Lembar>
      )}
    </Bingkai>
  );
}
