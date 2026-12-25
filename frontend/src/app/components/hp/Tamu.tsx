"use client";

// Layar HP sebelum masuk: katalog, cara kerja, masuk, dan daftar.

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { DEMO_ACCOUNT_HINTS, type Commodity, type PublicUser, type Role, type ScopedAppState } from "@/lib/types";
import type { ShoppingLine } from "../../pembeli/Belanja";
import { useMobile } from "../Panen";
import { LOCATION_PRESETS, ROLE_HOME } from "../PortalShared";
import { BingkaiTamu } from "./Bingkai";
import { Geser, Lajur, Rangka, Tombol, warna } from "./Dasar";
import { PesanHP } from "./Pesan";

export function KatalogHP({
  kelompok,
  baris,
  ubah,
  gagalSimpan,
}: {
  kelompok: ScopedAppState["groupSupplySummary"];
  baris: ShoppingLine[];
  ubah: (l: ShoppingLine[]) => void;
  gagalSimpan: boolean;
}) {
  return (
    <BingkaiTamu aktif="katalog">
      {gagalSimpan && <p role="alert" className="hp-salah">Browser ini tidak bisa menyimpan daftar. Pilihan Anda tidak terbawa saat masuk.</p>}
      <PesanHP kelompok={kelompok} baris={baris} ubah={ubah} masuk={() => window.location.assign("/login")} />
    </BingkaiTamu>
  );
}

const ALUR: [Commodity, string, string][] = [
  ["bayam", "Catering memesan", "Pilih bahan, jumlah, dan tanggal kirim."],
  ["tomat", "Ketua menerima", "Pesanan dibagi ke petani yang punya stok."],
  ["wortel", "Petani menjawab", "Boleh sanggup semua, sebagian, atau menolak. Kekurangannya dicarikan petani lain."],
  ["bawang-merah", "Harga disepakati", "Ketua dan catering bisa saling menawar sebelum kontrak terbit."],
  ["jagung-manis", "Panen dikirim", "Tiap desa menyiapkan panennya sampai diterima dapur."],
];

/** Di HP menampilkan versi ringkas; di desktop menampilkan halaman lengkap apa adanya. */
export function PilihTentang({ user, children }: { user: PublicUser | null; children: ReactNode }) {
  if (!useMobile()) return children;
  return (
    <BingkaiTamu aktif="tentang" user={user}>
      <section className="hp-isi">
        <h1>Cara kerja</h1>
        <p>Satu pesanan dapur dipenuhi banyak petani. Komputer menghitung pembagiannya, orang yang memutuskan.</p>
        <ol className="hp-alur">
          {ALUR.map(([bahan, judul, isi]) => (
            <li key={judul} style={warna(bahan)}>
              <Lajur bahan={[bahan]} />
              <div>
                <h2>{judul}</h2>
                <p>{isi}</p>
              </div>
            </li>
          ))}
        </ol>
        <h2>Siapa melihat apa</h2>
        <ul className="hp-baris">
          <li>Catering memesan bahan, menawar harga, dan menerbitkan kontrak.</li>
          <li>Ketua mengurus pesanan, harga, jadwal, dan penjemputan kelompoknya.</li>
          <li>Petani menjawab bagiannya sendiri tanpa melihat data petani lain.</li>
          <li>Juri memantau semua pesanan dan catatan agen.</li>
        </ul>
        <p>Jadwal tanam memakai prakiraan cuaca Open-Meteo dan disahkan ketua. Semua data di sini simulasi wilayah Magelang.</p>
        <Link className="hp-btn utama" href={user ? ROLE_HOME[user.role] : "/login"}>
          {user ? "Buka portal saya" : "Masuk"}
        </Link>
      </section>
    </BingkaiTamu>
  );
}

interface Sesi {
  busy: boolean;
  error: string | null;
}
const PERAN: [Role, string][] = [
  ["pembeli", "Catering"],
  ["ketua", "Ketua kelompok"],
  ["petani", "Petani"],
  ["juri", "Juri"],
];

export function MasukHP({ busy, error, masuk }: Sesi & { masuk: (email: string, sandi: string) => void }) {
  const [email, setEmail] = useState("");
  const [sandi, setSandi] = useState("");
  const [lihat, setLihat] = useState(false);
  return (
    <BingkaiTamu aktif="masuk">
      <section className="hp-isi">
        <h1>Masuk</h1>
        <form
          className="hp-formulir"
          onSubmit={(e) => {
            e.preventDefault();
            masuk(email, sandi);
          }}
        >
          <label className="hp-isian">
            Email
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="hp-isian">
            Kata sandi
            <input type={lihat ? "text" : "password"} required autoComplete="current-password" value={sandi} onChange={(e) => setSandi(e.target.value)} />
          </label>
          <label className="hp-centang">
            <input type="checkbox" checked={lihat} onChange={(e) => setLihat(e.target.checked)} />
            Tampilkan kata sandi
          </label>
          {error && <p role="alert" className="hp-salah">{error}</p>}
          <Tombol type="submit" utama disabled={busy}>
            {busy ? "Memeriksa…" : "Masuk"}
          </Tombol>
        </form>
        <h2>Akun contoh</h2>
        <p>Tekan satu untuk langsung mencoba.</p>
        {PERAN.map(([role, nama]) => (
          <div key={role} className="hp-akun-contoh">
            <h3>{nama}</h3>
            {DEMO_ACCOUNT_HINTS.filter((h) => h.role === role).map((h) => (
              <Tombol key={h.id} disabled={busy} onClick={() => masuk(h.email, "demo123")}>
                {h.name}
                {(role === "ketua" || role === "petani") && <small>{h.groupLabel.replace("Kelompok Tani ", "")}</small>}
              </Tombol>
            ))}
          </div>
        ))}
      </section>
    </BingkaiTamu>
  );
}

type Isian = {
  role: "pembeli" | "petani";
  name: string;
  email: string;
  password: string;
  address: string;
  groupId: string;
  village: string;
  landHa: number;
  cabai: number;
  tomat: number;
  lat: number;
  lng: number;
};
type Langkah = "peran" | "nama" | "email" | "sandi" | "alamat" | "kelompok" | "lahan" | "cabai" | "tomat";
const URUTAN: Record<Isian["role"], Langkah[]> = {
  pembeli: ["peran", "nama", "email", "sandi", "alamat"],
  petani: ["peran", "nama", "email", "sandi", "kelompok", "lahan", "cabai", "tomat"],
};
const TITIK = { pembeli: { lat: -7.565, lng: 110.275 }, petani: { lat: -7.548, lng: 110.265 } };

export function DaftarHP({
  busy,
  error,
  groups,
  daftar,
}: Sesi & { groups: { id: string; name: string; village: string }[]; daftar: (isi: Record<string, unknown>) => void }) {
  const [ke, setKe] = useState(0);
  const [lihat, setLihat] = useState(false);
  const [isi, setIsi] = useState<Isian>({
    role: "pembeli",
    name: "",
    email: "",
    password: "",
    address: "Jl. Soekarno-Hatta, Magelang",
    groupId: groups[0]?.id ?? "harapan-makmur",
    village: groups[0]?.village ?? "Desa Sukamaju",
    landHa: 0.6,
    cabai: 80,
    tomat: 100,
    ...TITIK.pembeli,
  });
  const ubah = (x: Partial<Isian>) => setIsi({ ...isi, ...x });
  const urutan = URUTAN[isi.role];
  const langkah = urutan[ke];
  const akhir = ke === urutan.length - 1;

  function lanjut(e: FormEvent) {
    e.preventDefault();
    if (!akhir) return setKe(ke + 1);
    const { role, password, lat, lng } = isi;
    const umum = { role, name: isi.name.trim(), email: isi.email.trim(), password, lat, lng };
    daftar(
      role === "pembeli"
        ? { ...umum, address: isi.address.trim() }
        : {
            ...umum,
            groupId: isi.groupId,
            village: isi.village.trim(),
            landHa: isi.landHa,
            stock: { "cabai-rawit": isi.cabai, tomat: isi.tomat, kangkung: 120, bayam: 100 },
          },
    );
  }

  const tanya: Record<Langkah, string> = {
    peran: "Anda siapa?",
    nama: isi.role === "pembeli" ? "Nama catering?" : "Nama Anda?",
    email: "Email Anda?",
    sandi: "Buat kata sandi",
    alamat: "Alamat catering?",
    kelompok: "Kelompok mana?",
    lahan: "Berapa luas lahan?",
    cabai: "Punya cabai berapa?",
    tomat: "Punya tomat berapa?",
  };
  const bahan: Commodity = langkah === "cabai" ? "cabai-rawit" : langkah === "tomat" ? "tomat" : isi.role === "pembeli" ? "wortel" : "bayam";
  const terisi =
    langkah === "nama" ? isi.name.trim() !== ""
    : langkah === "alamat" ? isi.address.trim() !== ""
    : langkah === "kelompok" ? isi.village.trim() !== ""
    : langkah === "lahan" ? isi.landHa >= 0.1
    : langkah === "cabai" || langkah === "tomat" ? Number.isSafeInteger(isi[langkah])
    : true;

  return (
    <BingkaiTamu aktif="daftar">
      <form onSubmit={lanjut}>
        <Rangka
          tanya={tanya[langkah]}
          konteks="Daftar akun"
          posisi={[ke + 1, urutan.length]}
          bahan={[bahan]}
          tombol={
            <>
              {ke > 0 && (
                <Tombol disabled={busy} onClick={() => setKe(ke - 1)}>
                  Kembali
                </Tombol>
              )}
              <Tombol type="submit" utama disabled={busy || !terisi}>
                {busy ? "Mendaftarkan…" : akhir ? "Buat akun" : "Lanjut"}
              </Tombol>
            </>
          }
        >
          {langkah === "peran" && (
            <div className="hp-saklar" role="group" aria-label="Peran akun">
              {(["pembeli", "petani"] as const).map((r) => (
                <button key={r} type="button" aria-pressed={isi.role === r} onClick={() => ubah({ role: r, ...TITIK[r] })}>
                  {r === "pembeli" ? "Usaha catering" : "Petani"}
                </button>
              ))}
            </div>
          )}
          {langkah === "nama" && (
            <label className="hp-isian">
              {isi.role === "pembeli" ? "Nama usaha" : "Nama lengkap"}
              <input required value={isi.name} onChange={(e) => ubah({ name: e.target.value })} />
            </label>
          )}
          {langkah === "email" && (
            <label className="hp-isian">
              Email aktif
              <input type="email" required autoComplete="email" value={isi.email} onChange={(e) => ubah({ email: e.target.value })} />
            </label>
          )}
          {langkah === "sandi" && (
            <>
              <label className="hp-isian">
                Minimal 4 huruf atau angka
                <input type={lihat ? "text" : "password"} required minLength={4} autoComplete="new-password" value={isi.password} onChange={(e) => ubah({ password: e.target.value })} />
              </label>
              <label className="hp-centang">
                <input type="checkbox" checked={lihat} onChange={(e) => setLihat(e.target.checked)} />
                Tampilkan kata sandi
              </label>
            </>
          )}
          {langkah === "alamat" && (
            <>
              <label className="hp-isian">
                Alamat
                <input required value={isi.address} onChange={(e) => ubah({ address: e.target.value })} />
              </label>
              <div className="hp-saklar" role="group" aria-label="Pilih daerah">
                {LOCATION_PRESETS.slice(0, 3).map((p) => (
                  <button key={p.label} type="button" aria-pressed={isi.lat === p.lat && isi.lng === p.lng} onClick={() => ubah({ address: p.address, lat: p.lat, lng: p.lng })}>
                    {p.label.replace(/ \(.*/, "")}
                  </button>
                ))}
              </div>
            </>
          )}
          {langkah === "kelompok" && (
            <>
              <div className="hp-saklar tegak" role="group" aria-label="Kelompok tani">
                {groups.map((g) => (
                  <button key={g.id} type="button" aria-pressed={isi.groupId === g.id} onClick={() => ubah({ groupId: g.id, village: g.village })}>
                    {g.name}
                  </button>
                ))}
              </div>
              <label className="hp-isian">
                Nama desa
                <input required value={isi.village} onChange={(e) => ubah({ village: e.target.value })} />
              </label>
            </>
          )}
          {(langkah === "alamat" || langkah === "kelompok") && (
            <details className="hp-lipat">
              <summary>Titik peta persis</summary>
              <div className="hp-dua">
                {(["lat", "lng"] as const).map((k) => (
                  <label key={k} className="hp-isian">
                    {k === "lat" ? "Latitude" : "Longitude"}
                    <input type="number" step="any" required value={Number.isFinite(isi[k]) ? isi[k] : ""} onChange={(e) => ubah({ [k]: e.target.value === "" ? NaN : Number(e.target.value) })} />
                  </label>
                ))}
              </div>
            </details>
          )}
          {langkah === "lahan" && (
            <label className="hp-isian">
              Luas dalam hektare
              <input type="number" inputMode="decimal" step="0.1" min={0.1} required value={Number.isFinite(isi.landHa) ? isi.landHa : ""} onChange={(e) => ubah({ landHa: e.target.value === "" ? NaN : Number(e.target.value) })} />
            </label>
          )}
          {(langkah === "cabai" || langkah === "tomat") && (
            <Geser label={`Stok ${langkah} dalam kg`} satuan="kg" nilai={isi[langkah]} ubah={(n) => ubah({ [langkah]: n })} min={0} maks={300} langkah={5} />
          )}
          {error && <p role="alert" className="hp-salah">{error}</p>}
        </Rangka>
      </form>
    </BingkaiTamu>
  );
}
