# PanenSelaras

Prototipe web koordinasi pasokan sayur antarkelompok tani untuk usaha katering. Simulasi menggunakan data sintetis sekitar Magelang. Jangan memasukkan data pribadi, harga transaksi nyata atau rahasia ke demo bersama. Akun juri dapat mengatur ulang seluruh data demo.

## Fitur utama

- Pembeli memeriksa stok, meninjau pembagian antardesa dan mengonfirmasi permintaan. Pesanan minimal 1 kg per bahan dengan berat dalam kilogram bulat. Formulir manual segera mengirim pesanan setelah tombol kirim ditekan. Ketua hanya menangani bahan dengan kuota aktif di kelompoknya.
- Ketua menerima pesanan awal untuk kelompok masing-masing. Petani menentukan kesanggupan dan ketua mengajukan harga. Pembeli meninjau kontrak, dapat mencetak dari browser dan mengonfirmasi barang setelah pengiriman.
- Jadwal tanam memuat giliran terpisah, prediksi cuaca hingga 14 hari bila tersedia, estimasi lokal bertanda, persetujuan petani dan validasi ketua. Proyeksi opsional menggunakan kg per hektare dari ketua. Hasil aktual baru menambah stok setelah dilaporkan.
- Juri memeriksa riwayat, nomor transaksi, catatan keputusan dan indikator hasil demo.

## Tech stack

Next.js 15.5.31, React 19.1.10, TypeScript 5.9.3, Leaflet 1.9.4, Node.js 22.23.5 saat diuji. SQLite bawaan Node menyimpan satu salinan data berversi untuk satu proses server. Skema Supabase lama hanya referensi.

```mermaid
flowchart LR
  U[Empat portal] --> F[Next.js]
  F -->|/api| B[Node.js dan pemeriksaan peran]
  B --> D[(SQLite)]
  B --> A[Perencana dan aturan stok]
  A <-->|Opsional| G[Gemini]
  A --> C[Open-Meteo]
  U --> P[Leaflet dan OSRM]
```

## System prerequisites

Gunakan Node.js 22.13+ dengan node:sqlite, npm dan penyimpanan lokal persisten. Node 22 dapat menampilkan peringatan eksperimental SQLite. Koneksi internet diperlukan untuk memasang paket, memuat peta, cuaca dan model eksternal.

## Variabel lingkungan

- Backend membaca HOST, PORT, FRONTEND_ORIGIN, SESSION_SECRET, GEMINI_API_KEY dan GEMINI_MODEL dari lingkungan proses. Lihat backend/.env.example. Kunci sesi dibuat lokal bila kosong. Untuk memuat berkas .env, jalankan dari backend dengan perintah node --env-file=.env dist/server.js.
- Frontend memakai BACKEND_URL saat build dan saat dijalankan. Bawa nilai yang sama di kedua tahap. Bawaan http://127.0.0.1:4000 dengan frontend port 3000. Instalasi demo server saat audit menggunakan 4001 dan 3001.
- Tanpa kunci model, asisten menggunakan aturan lokal. Jika dinyalakan, model menerima bahan, jumlah dan hasil stok agregat untuk perintah pesanan. Alur yang diizinkan adalah cek_stok, cari_cadangan bila perlu, dan ajukan_draf. Aplikasi menentukan kuota. Gangguan layanan beralih ke aturan lokal. Pratinjau menunjukkan stok bersih kelompok terdekat, kebutuhan dan jumlah yang diambil dari kelompok lain. Jejak teknis disimpan di log audit setelah konfirmasi. Pertanyaan stok dan jadwal memakai aturan lokal.
- Informasi cuaca diambil untuk lokasi kelompok. Portal aktif memicu pemeriksaan ulang setelah 6 jam atau percobaan ulang setelah 15 menit bila gagal. Waktu kedaluwarsa diproses ketika data dibaca atau tindakan masuk. Draf asisten di memori maksimal lima menit, hilang saat mulai ulang.

## Getting started

Dari akar proyek, jalankan perintah berikut.

```sh
npm --prefix backend ci
npm --prefix frontend ci
npm test
npm run build
npm run start:backend
```

Di terminal kedua jalankan npm run start:frontend lalu buka http://localhost:3000/login. Periksa http://localhost:3000/api/health. Tes menggunakan direktori sementara dan simulasi layanan luar.

Pertama dijalankan, backend membuat backend/data/panenselaras.sqlite. Jika ada db.json lama, datanya diimpor satu kali. Berkas lama tidak diperbarui. Simpan cadangan privat sebelum migrasi. Jangan memasukkan direktori data, rahasia, hasil build atau berkas .env ke repositori. Satu proses backend per basis data. Setelah migrasi, pulihkan dari cadangan SQLite terbaru bila perlu, sebab JSON lama tidak memuat perubahan baru.

## Usage example

1. Pilih akun katering. Coba “Cek stok tomat” lalu “Pesan 500 kg kentang”. Pada data awal, periksa 470 kg Sukamaju dan 30 kg Tamanagung. Konfirmasikan hanya draf yang dikehendaki.
2. Ganti akun melalui Keluar atau gunakan profil browser yang terpisah. Hendra dan Yuni menyetujui bagian kelompoknya secara terpisah. Kuota baru diteruskan ketika keduanya selesai. Pembeli dapat membatalkan saat persetujuan awal tertunda.
3. Tiap petani menjawab kuota. Untuk jalur normal, setujui semua. Untuk pengujian cadangan, tolak kuota pada salinan data uji dan periksa persetujuan tambahan. Setiap kelompok baru memerlukan persetujuan.
4. Masing-masing ketua mengajukan harga. Pembeli menyetujui kontrak. Ketua memperbarui penjemputan dan pengiriman per kelompok. Pembeli mengonfirmasi penerimaan. Cari nomor pesanan di log juri.
5. Jalur jadwal berdiri sendiri. Ketua dapat mengisi proyeksi per giliran. Petani menjawab setiap slot dan ketua memvalidasi. Perubahan akibat prakiraan hujan memerlukan persetujuan ulang. Laporkan hanya panen yang belum ditambahkan manual. Proyeksi tidak mengunci lahan lintas jadwal.

## Demo Credential

Semua akun uji coba bawaan memakai kata sandi **`demo123`**:

- Pembeli: `catering@panenselaras.id` (`Usaha Catering Nusantara`)
- Ketua Kelompok: `hendra@panenselaras.id` (`Desa Sukamaju`), `yuni@panenselaras.id` (`Desa Tamanagung`)
- Petani Kel. 1: `slamet@panenselaras.id`, `rina@panenselaras.id`, `dedi@panenselaras.id`, `sari@panenselaras.id`
- Petani Kel. 2: `budi@panenselaras.id`, `wati@panenselaras.id`
- Juri Audit: `juri@panenselaras.id`

## License & Acknowledgments

- Dikembangkan untuk Tech League 2026 (GDG on Campus IPB University) dengan lisensi MIT untuk kode aplikasi demo.
- Cuaca: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0); Peta & Rute: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), [Leaflet](https://leafletjs.com/) (BSD-2-Clause), [OSRM](https://project-osrm.org/) (BSD-2-Clause), dan Esri World Imagery.
- Seluruh data pembeli, kelompok tani, petani, email, stok, dan transaksi bersifat sintetis/*dummy*.
