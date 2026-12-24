import Link from "next/link";
import { fetchAuthSession, roleHomePath } from "@/lib/server-api";
import AlurHP from "./AlurHP";
import { Lipat } from "../components/Panen";
import { FieldArt, GuestHeader } from "../components/PortalShared";

export const dynamic = "force-dynamic";

const ROLE_NAMES = {
  pembeli: "Portal Pembeli (Usaha Catering)",
  ketua: "Portal Ketua Kelompok",
  petani: "Portal Petani",
  juri: "Portal Audit Juri",
} as const;

export default async function TentangPage() {
  const { user } = await fetchAuthSession();

  return (
    <div className="shell">
      <GuestHeader
        activeNav="tentang"
        user={user}
        subtitle="Alur koordinasi panen patungan untuk Usaha Catering dan kelompok tani."
      />

      <main id="main-content" tabIndex={-1}>
        <div className="ps-head">
          <div>
            <h1 className="ps-title">Cara kerja PanenSelaras</h1>
            <p className="ps-subtitle">
              Satu pesanan dapur dipecah otomatis ke banyak petani, dengan kendali manusia di setiap gerbang.
            </p>
          </div>
          <Link href="/" className="btn">
            Lihat katalog kelompok
          </Link>
        </div>

        <div className="ps-columns">
          <div className="ps-main-col">
            <AlurHP />
            <Lipat judul="Penjelasan lengkap" kartu>
<section className="ps-tile">
              <FieldArt index={0} />
              <div className="ps-tile-body">
                <h2 className="judul-seksi" style={{ margin: 0 }}>
                  Alur Persetujuan Tiga Gerbang
                </h2>
                <p className="redup" style={{ margin: 0 }}>
                  Agen AI menyusun usulan teknis, namun keputusan komitmen tanam, harga, dan kontrak tetap dipegang
                  manusia.
                </p>

                <div className="ps-divider-row">
                  <div className="ps-row">
                    <strong>Gerbang 1 · Jadwal Tanam Berselang</strong>
                    <span className="badge badge-info">Petani &amp; Ketua</span>
                  </div>
                  <p className="redup" style={{ margin: "0.35rem 0 0" }}>
                    Pembeli atau Ketua mengajukan kebutuhan mingguan dengan prakiraan cuaca Open-Meteo. Petani
                    menyetujui atau menolak giliran tanam, lalu Ketua memvalidasi jadwal kelompok.
                  </p>
                </div>

                <div className="ps-divider-row">
                  <div className="ps-row">
                    <strong>Gerbang 2 · Persetujuan Ketua, Kuota &amp; Cadangan 2 Lapis</strong>
                    <span className="badge badge-menunggu">Ketua &amp; Petani</span>
                  </div>
                  <p className="redup" style={{ margin: "0.35rem 0 0" }}>
                    Pesanan baru disetujui Ketua Kelompok terlebih dahulu, lalu diteruskan ke petani. Petani dapat
                    menerima penuh, menyanggupi sebagian kg, atau menolak; kekurangan otomatis dialihkan ke sesama
                    kelompok (Lapis 1) lalu kelompok desa terdekat (Lapis 2).
                  </p>
                </div>

                <div className="ps-divider-row">
                  <div className="ps-row">
                    <strong>Gerbang 3 · Negosiasi Harga, Kontrak &amp; Pengiriman</strong>
                    <span className="badge badge-disetujui">Ketua &amp; Pembeli</span>
                  </div>
                  <p className="redup" style={{ margin: "0.35rem 0 0" }}>
                    Ketua dan Pembeli dapat melakukan negosiasi harga dua arah. Setelah kontrak terbit, setiap kelompok
                    menggerakkan status penjemputan secara mandiri hingga barang dikonfirmasi diterima di dapur.
                  </p>
                </div>
              </div>
            </section>

            <section className="ps-tile">
              <div className="ps-tile-body">
                <h2 className="judul-seksi" style={{ margin: 0 }}>
                  Empat Portal Peran Terpisah
                </h2>
                <p className="redup" style={{ margin: 0 }}>
                  Setiap akun hanya mengakses data dan aksi sesuai perannya melalui autentikasi cookie sesi server.
                </p>
                <div className="grid grid-2">
                  <div className="kartu-nested">
                    <strong>Pembeli (Usaha Catering)</strong>
                    <p className="redup teks-kecil" style={{ margin: "0.25rem 0 0" }}>
                      Memilih bahan dari katalog kelompok, memberi perintah teks ke Agen AI, konfirmasi negosiasi/parsial,
                      dan menerbitkan kontrak.
                    </p>
                  </div>
                  <div className="kartu-nested">
                    <strong>Ketua Kelompok Tani</strong>
                    <p className="redup teks-kecil" style={{ margin: "0.25rem 0 0" }}>
                      Terisolasi per desa; menyetujui pesanan masuk, menegosiasikan harga anggota, dan menggerakkan
                      status armada jemput.
                    </p>
                  </div>
                  <div className="kartu-nested">
                    <strong>Petani Anggota</strong>
                    <p className="redup teks-kecil" style={{ margin: "0.25rem 0 0" }}>
                      Menjawab kuota pribadi dengan rincian pengalihan tanpa melihat data petani lain, serta memperbarui
                      stok 10 komoditas.
                    </p>
                  </div>
                  <div className="kartu-nested">
                    <strong>Juri &amp; Audit Agent</strong>
                    <p className="redup teks-kecil" style={{ margin: "0.25rem 0 0" }}>
                      Memantau pesanan lintas kelompok, lokasi desa pemasok, jejak pemanggilan tool AI, dan reset
                      skenario demo.
                    </p>
                  </div>
                </div>
              </div>
            </section>
</Lipat>
          </div>

          <aside className="ps-tile ps-summary ps-ajakan">
            <div className="ps-tile-body">
              <h2 className="judul-seksi" style={{ margin: 0 }}>
                Mulai menggunakan
              </h2>
              <p className="redup" style={{ margin: 0 }}>
                Jelajahi stok kelompok tani desa di katalog, atau masuk ke portal sesuai peran Anda.
              </p>
              <div className="ps-kpi-row">
                <span>Komoditas aktif</span>
                <strong>10 jenis bahan</strong>
              </div>
              <div className="ps-kpi-row">
                <span>Prakiraan cuaca</span>
                <strong>Open-Meteo</strong>
              </div>
              <div className="ps-kpi-row">
                <span>Peta lokasi desa</span>
                <strong>OpenStreetMap</strong>
              </div>
              {user ? (
                <Link href={roleHomePath(user.role)} className="btn btn-utama">
                  Buka {ROLE_NAMES[user.role]}
                </Link>
              ) : (
                <>
                  <Link href="/login" className="btn btn-utama">
                    Masuk ke akun
                  </Link>
                  <Link href="/login?mode=register" className="btn">
                    Daftar akun baru
                  </Link>
                </>
              )}
              <p className="ps-note">
                Seluruh transaksi pada lingkungan uji coba ini memakai data simulasi wilayah Magelang dengan pembaruan
                otomatis tiap 5 detik.
              </p>
            </div>
          </aside>
        </div>
      </main>

      <footer className="portal-footer">
        <span>PanenSelaras: Platform koordinasi pasokan panen untuk Usaha Catering dan kelompok tani.</span>
        <div className="footer-links">
          <Link href="/">Katalog Kelompok</Link>
          <Link href="/login">Halaman Masuk</Link>
        </div>
      </footer>
    </div>
  );
}
