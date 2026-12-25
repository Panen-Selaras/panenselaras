"use client";

// Halaman masuk dan daftar, dipakai di HP dan desktop.

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { COMMODITY_KEYS, DEMO_ACCOUNT_HINTS, type Commodity, type Role } from "@/lib/types";
import { LOCATION_PRESETS } from "../PortalShared";
import { AturBerat, bacaKg, Baris, Dapur, Galat, Ikon, Kepala, KotakIkon, PilihSayur, Sayur, Tombol, type IsiBerat } from "./Dasar";
import type { NamaIkon } from "./gambar";

export interface Kelompok {
  id: string;
  name: string;
  village: string;
}

/** Mengirim formulir akun lalu membuka halaman sesuai peran. */
function useAkun() {
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  async function kirim(jalur: "login" | "register", isi: Record<string, unknown>) {
    setSibuk(true);
    setGalat("");
    try {
      const res = await fetch(`/api/auth/${jalur}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(isi) }).catch(() => {
        throw new Error("Tidak tersambung ke server. Periksa internet Anda, lalu coba lagi.");
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Server sedang bermasalah. Coba lagi.");
      window.location.assign(data.redirectTo);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Belum berhasil. Coba lagi.");
      setSibuk(false);
    }
  }
  return { sibuk, galat, kirim };
}

function BingkaiAkun({ children }: { children: ReactNode }) {
  return (
    <div className="md md-tamu">
      <header className="md-sampul">
        <div className="md-merek">
          <Dapur />
          <strong>PanenSelaras</strong>
        </div>
        <p>Sayur segar dari petani desa, langsung ke dapur Anda.</p>
        <div className="md-jejer" aria-hidden="true">
          {(["wortel", "tomat", "bayam", "jagung-manis", "cabai-rawit"] as const).map((b) => (
            <Sayur key={b} bahan={b} s={56} />
          ))}
        </div>
        <nav aria-label="Halaman lain">
          <Link href="/">Lihat sayur</Link>
          <Link href="/tentang">Cara kerja</Link>
        </nav>
      </header>
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

function IsianSandi({ nilai, ubah, baru }: { nilai: string; ubah: (s: string) => void; baru?: boolean }) {
  const [lihat, setLihat] = useState(false);
  return (
    <div className="md-isian">
      <label htmlFor="sandi">
        <b>{baru ? "Buat kata sandi" : "Kata sandi"}</b>
      </label>
      <div className="md-sandi">
        <input id="sandi" type={lihat ? "text" : "password"} required minLength={baru ? 4 : undefined} autoComplete={baru ? "new-password" : "current-password"} value={nilai} onChange={(e) => ubah(e.target.value)} />
        <button type="button" aria-label={lihat ? "Sembunyikan kata sandi" : "Lihat kata sandi"} onClick={() => setLihat(!lihat)}>
          {lihat ? "Tutup" : "Lihat"}
        </button>
      </div>
      {baru && <p className="md-ket">Minimal 4 huruf atau angka.</p>}
    </div>
  );
}

const PERAN: Record<Role, [string, NamaIkon]> = {
  pembeli: ["Pembeli", "keranjang"],
  ketua: ["Ketua kelompok", "nota"],
  petani: ["Petani", "orang"],
  juri: ["Juri", "tanya"],
};

export function Masuk() {
  const { sibuk, galat, kirim } = useAkun();
  const [email, setEmail] = useState("");
  const [sandi, setSandi] = useState("");
  return (
    <BingkaiAkun>
      <Kepala judul="Masuk ke akun Anda" />
      <form
        className="md-tumpuk longgar"
        onSubmit={(e) => {
          e.preventDefault();
          void kirim("login", { email: email.trim(), password: sandi });
        }}
      >
        <label className="md-isian">
          <b>Email</b>
          <input type="email" required autoComplete="email" value={email} placeholder="nama@contoh.id" onChange={(e) => setEmail(e.target.value)} />
        </label>
        <IsianSandi nilai={sandi} ubah={setSandi} />
        <Galat>{galat}</Galat>
        <Tombol gaya="hijau" type="submit" disabled={sibuk}>
          {sibuk ? "Memeriksa…" : "Masuk"}
        </Tombol>
      </form>
      <p className="md-atau">Belum punya akun?</p>
      <Link className="md-btn putih" href="/login?mode=register">
        Daftar akun baru
      </Link>
      <h2>Coba dengan akun contoh</h2>
      <p className="md-ket">Tekan salah satu untuk langsung masuk.</p>
      <div className="md-tumpuk md-contoh-akun">
        {DEMO_ACCOUNT_HINTS.map((a) => (
          <Baris
            key={a.id}
            gambar={<KotakIkon nama={PERAN[a.role][1]} />}
            judul={a.name.replace(" (Ketua)", "")}
            ket={a.role === "ketua" || a.role === "petani" ? `${PERAN[a.role][0]}, ${a.groupLabel.replace("Kelompok Tani ", "")}` : PERAN[a.role][0]}
            mati={sibuk}
            onClick={() => void kirim("login", { email: a.email, password: "demo123" })}
          />
        ))}
      </div>
    </BingkaiAkun>
  );
}

type Langkah = "peran" | "akun" | "alamat" | "kelompok" | "stok";
const URUTAN: Record<"pembeli" | "petani", Langkah[]> = {
  pembeli: ["peran", "akun", "alamat"],
  petani: ["peran", "akun", "kelompok", "stok"],
};
const TITIK_PETANI = { lat: "-7.548", lng: "110.265" };
const titik = (p: { lat: number; lng: number }) => ({ lat: String(p.lat), lng: String(p.lng) });

export function Daftar({ kelompok }: { kelompok: Kelompok[] }) {
  const { sibuk, galat, kirim } = useAkun();
  const [ke, setKe] = useState(0);
  const [isi, setIsi] = useState({
    peran: "pembeli" as "pembeli" | "petani",
    nama: "", email: "", sandi: "", alamat: "", daerah: "",
    kelompok: kelompok[0]?.id ?? "", desa: kelompok[0]?.village ?? "", lahan: "",
    ...titik(LOCATION_PRESETS[0]),
  });
  const [stok, setStok] = useState<IsiBerat[]>([]);
  const ubah = (x: Partial<typeof isi>) => setIsi({ ...isi, ...x });
  const urutan = URUTAN[isi.peran];
  const langkah = urutan[ke];
  const akhir = ke === urutan.length - 1;
  const pindah = (n: number) => {
    setKe(n);
    window.scrollTo({ top: 0 });
  };
  const lahan = Number(isi.lahan.replace(",", "."));
  const petaSah = [isi.lat, isi.lng].every((n) => n.trim() && Number.isFinite(Number(n)));
  const sah: Record<Langkah, boolean> = {
    peran: true,
    akun: isi.nama.trim() !== "" && isi.email.trim() !== "" && isi.sandi.length >= 4,
    alamat: isi.alamat.trim() !== "" && petaSah,
    kelompok: isi.kelompok !== "" && isi.desa.trim() !== "" && lahan >= 0.1 && lahan <= 100 && petaSah,
    stok: stok.every((s) => bacaKg(s.teks) > 0),
  };

  function lanjut(e: FormEvent) {
    e.preventDefault();
    if (!akhir) return pindah(ke + 1);
    const umum = { role: isi.peran, name: isi.nama.trim(), email: isi.email.trim(), password: isi.sandi, lat: Number(isi.lat), lng: Number(isi.lng) };
    // Sayur yang tidak dipilih dikirim nol, supaya petani tidak tercatat punya stok yang tidak pernah diisi.
    const semua = Object.fromEntries(COMMODITY_KEYS.map((c) => [c, bacaKg(stok.find((s) => s.commodity === c)?.teks ?? "0")]));
    void kirim("register", isi.peran === "pembeli" ? { ...umum, address: isi.alamat.trim() } : { ...umum, groupId: isi.kelompok, village: isi.desa.trim(), landHa: lahan, stock: semua });
  }

  const petaPersis = (
    <details className="md-lipat">
      <summary>Titik peta persis (boleh dilewati)</summary>
      <div className="md-dua">
        {([["lat", "Lintang"], ["lng", "Bujur"]] as const).map(([k, judul]) => (
          <label key={k} className="md-isian">
            <b>{judul}</b>
            <input type="text" value={isi[k]} onChange={(e) => ubah({ [k]: e.target.value.replace(",", ".") })} />
          </label>
        ))}
      </div>
    </details>
  );
  const judul: Record<Langkah, string> = {
    peran: "Anda siapa?",
    akun: "Data akun Anda",
    alamat: "Alamat dapur Anda",
    kelompok: "Kelompok tani Anda",
    stok: "Sayur yang siap dijual",
  };

  return (
    <BingkaiAkun>
      <form onSubmit={lanjut}>
        <Kepala judul={judul[langkah]} sub={`Daftar akun, langkah ${ke + 1} dari ${urutan.length}`} kembali={sibuk ? undefined : () => (ke ? pindah(ke - 1) : window.location.assign("/login"))} />
        <div className="md-tumpuk longgar">
          {langkah === "peran" && (
            <div className="md-tumpuk" role="group" aria-label="Peran akun">
              {([["pembeli", "Pembeli", "Usaha catering atau dapur yang butuh sayur", "keranjang"], ["petani", "Petani", "Punya hasil panen dan ikut kelompok tani", "orang"]] as const).map(([p, nama, ket, ikon]) => (
                <button key={p} type="button" className="md-pilih lebar" aria-pressed={isi.peran === p} onClick={() => ubah({ peran: p, daerah: "", ...(p === "petani" ? TITIK_PETANI : titik(LOCATION_PRESETS[0])) })}>
                  <KotakIkon nama={ikon} />
                  <b>
                    {nama}
                    <small>{ket}</small>
                  </b>
                  {isi.peran === p && (
                    <span>
                      <Ikon nama="cek" s={18} tebal={3} />
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          {langkah === "akun" && (
            <>
              <label className="md-isian">
                <b>{isi.peran === "pembeli" ? "Nama usaha" : "Nama lengkap"}</b>
                <input type="text" required maxLength={80} autoComplete={isi.peran === "pembeli" ? "organization" : "name"} value={isi.nama} placeholder={isi.peran === "pembeli" ? "Catering Borobudur" : "Agus Santoso"} onChange={(e) => ubah({ nama: e.target.value })} />
              </label>
              <label className="md-isian">
                <b>Email</b>
                <input type="email" required autoComplete="email" value={isi.email} placeholder="nama@contoh.id" onChange={(e) => ubah({ email: e.target.value })} />
              </label>
              <IsianSandi baru nilai={isi.sandi} ubah={(sandi) => ubah({ sandi })} />
            </>
          )}
          {langkah === "alamat" && (
            <>
              <div role="group" aria-label="Daerah">
                <p className="md-judul-isian">Daerah terdekat</p>
                <div className="md-tumpuk">
                  {LOCATION_PRESETS.slice(0, 3).map((p) => (
                    <Tombol key={p.label} gaya="muda" aria-pressed={isi.daerah === p.label} onClick={() => ubah({ daerah: p.label, ...titik(p), alamat: LOCATION_PRESETS.some((x) => x.address === isi.alamat) || !isi.alamat ? p.address : isi.alamat })}>
                      {p.label.replace(/ \(.*/, "")}
                    </Tombol>
                  ))}
                </div>
              </div>
              <label className="md-isian">
                <b>Alamat lengkap</b>
                <input type="text" required maxLength={200} autoComplete="street-address" value={isi.alamat} placeholder="Nama jalan, nomor, dan desa" onChange={(e) => ubah({ alamat: e.target.value })} />
              </label>
              {petaPersis}
            </>
          )}
          {langkah === "kelompok" && (
            <>
              <div className="md-tumpuk" role="group" aria-label="Kelompok tani">
                {kelompok.map((g) => (
                  <button key={g.id} type="button" className="md-pilih lebar" aria-pressed={isi.kelompok === g.id} onClick={() => ubah({ kelompok: g.id, desa: g.village })}>
                    <KotakIkon nama="pin" />
                    <b>
                      {g.name.replace("Kelompok Tani ", "")}
                      <small>{g.village}</small>
                    </b>
                    {isi.kelompok === g.id && (
                      <span>
                        <Ikon nama="cek" s={18} tebal={3} />
                      </span>
                    )}
                  </button>
                ))}
                {!kelompok.length && <Galat>Daftar kelompok tani belum bisa dimuat. Muat ulang halaman ini.</Galat>}
              </div>
              <label className="md-isian">
                <b>Nama desa</b>
                <input type="text" required maxLength={80} value={isi.desa} onChange={(e) => ubah({ desa: e.target.value })} />
              </label>
              <label className="md-isian">
                <b>Luas lahan (hektare)</b>
                <input type="text" inputMode="decimal" required value={isi.lahan} placeholder="0,6" onChange={(e) => ubah({ lahan: e.target.value.replace(/[^\d.,]/g, "").slice(0, 5) })} />
              </label>
              {petaPersis}
            </>
          )}
          {langkah === "stok" && (
            <>
              <p className="md-ket">Pilih sayur yang sudah bisa dijual, lalu isi beratnya. Kalau belum ada, lewati saja.</p>
              <PilihSayur dipilih={stok.map((s) => s.commodity)} ubah={(c: Commodity) => setStok(stok.some((s) => s.commodity === c) ? stok.filter((s) => s.commodity !== c) : [...stok, { commodity: c, teks: "10" }])} />
              {stok.length > 0 && (
                <section className="md-kartu">
                  <AturBerat isi={stok} ubah={setStok} bulat />
                </section>
              )}
            </>
          )}
        </div>
        <div className="md-bawah">
          <Galat>{galat}</Galat>
          <Tombol gaya="hijau" type="submit" disabled={sibuk || !sah[langkah]}>
            {sibuk ? "Mendaftarkan…" : akhir ? "Buat akun" : "Lanjut"}
          </Tombol>
          {ke === 0 && (
            <Link className="md-btn putih" href="/login">
              Sudah punya akun
            </Link>
          )}
        </div>
      </form>
    </BingkaiAkun>
  );
}
