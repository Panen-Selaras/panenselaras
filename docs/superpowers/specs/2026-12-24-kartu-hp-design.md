# Rancangan: tampilan HP "Kartu"

Status: disetujui pemilik proyek pada 24 Desember 2026.

## Tujuan

Pemilik proyek meminta tampilan HP dirombak dari nol: tidak lagi mirip versi awal, lebih menarik, tetap simpel. Dari tiga arah yang bisa dicoba, ia memilih **B. Kartu**.

Dugaan kami tentang alasannya: catering, ketua, dan petani harus langsung tahu apa yang perlu dijawab, tanpa membaca halaman panjang.

Berhasil bila:
- Layar pertama setelah masuk adalah pertanyaan yang perlu dijawab, atau "Selesai semua".
- Satu keputusan biasa selesai dalam satu geseran dan satu ketukan.
- Tidak ada fitur HP yang hilang.

Di luar cakupan: desktop (di atas 680px), backend, aturan bisnis, fitur baru.

Yang harus dihindari: layar yang penuh teks, keputusan yang terkirim karena salah geser, pesanan yang batal tanpa sengaja.

## Pendekatan

| Pendekatan | Untung | Rugi |
|---|---|---|
| **1. Daftar kartu dihitung dari data yang ada (dipilih)** | Satu bentuk kartu untuk semua peran; backend tetap; urutan bisa diuji tanpa browser | Halaman portal HP dan desktop makin terpisah |
| 2. Kartu lama diberi gaya baru lewat CSS | Paling sedikit kode | Susunannya tetap formulir, dan inilah yang dikeluhkan |
| 3. Aplikasi HP terpisah dengan alamat sendiri | Paling bebas | Masuk akun, data, dan aksi harus dirawat dua kali |

Arah B dipilih pemilik proyek. Pendekatan 1 adalah keputusan kami.

## Bentuk kartu

```
+--------------------------+
| ====  ----  ----         |  posisi kartu
| Pesanan catering, 31 Des |
| Sisa 1 jam 59 menit      |  hanya bila ada batas waktu
|                          |
| Sanggup berapa           |  pertanyaan, huruf sangat besar
| cabai?                   |
|        (gambar cabai)    |
|                          |
| 22 kg       Rp990.000    |  ketuk angka untuk mengetik
| -------------------O     |  geser
| [Tolak]  [Sanggup 22 kg] |
+--------------------------+
| Jawab  Pesanan  ...      |
+--------------------------+
```

- Warna kartu mengikuti bahan. Tiap warna dipasangkan dengan teks gelap berkontras minimal 4,5:1.
- Judul memakai Barlow Condensed, teks lain Barlow, dimuat lewat `next/font` dan hanya dipakai di HP.
- Geseran hanya mengubah angka. Jawaban selalu dikirim lewat tombol, dan tombolnya menyebut hasilnya, misalnya "Sanggup 15 kg".
- Harga bergeser per Rp500. Angka di luar jangkauan geser bisa diketik, dengan batas yang sama seperti sekarang.
- "Lihat rincian" membuka pesanan lengkap: pembagian desa, peta, catatan, kontrak.
- "Nanti" memindahkan kartu ke urutan belakang selama halaman terbuka. Tidak ada yang dikirim.
- Setelah dijawab, kartu berikutnya muncul. Gerakannya mati bila HP meminta gerak dikurangi.

## Kartu untuk tiap peran

### Petani
| Muncul bila | Pertanyaan | Jawaban |
|---|---|---|
| Kuota menunggu | "Sanggup berapa cabai?" | Penuh, sebagian, atau tolak |
| Kuota itu disertai harga harapan catering | Langkah kedua: "Harga berapa?" dengan tombol "Ikuti harga catering" | Harga per kg |
| Giliran tanam menunggu | "Tanam bawang 31 Desember?" | Setuju atau tolak |
| Tanggal panen tiba dan jadwal sudah sah | "Dapat berapa kilo?" | Berat, 0 bila gagal panen. Ada konfirmasi karena langsung menambah stok |

### Ketua
| Muncul bila | Pertanyaan | Jawaban |
|---|---|---|
| Pesanan baru masuk | "Terima 60 kg bayam?" | Setujui. Tolak tidak ada, karena aplikasi belum mendukungnya |
| Giliran ketua menentukan harga | "Bayam, harga berapa?" satu bahan per langkah, lalu ringkasan dan catatan | Ajukan. Bila berbeda dari harga petani, kartu memberi tahu bahwa petani dan catering harus setuju lagi |
| Semua petani menyetujui jadwal | "Sahkan jadwal bawang?" | Sahkan |
| Kontrak terbit | "Mulai jemput?" lalu "Berangkat ke catering?" | Ya, atau Nanti |

### Catering
| Muncul bila | Pertanyaan | Jawaban |
|---|---|---|
| Stok kurang | "Terima 40 dari 60 kg?" | Terima atau batalkan |
| Ketua mengubah harga | "Bayam jadi Rp6.000, setuju?" | Setuju, tawar, atau batalkan |
| Kontrak siap | "Sepakat Rp1.160.000?" beserta harga tiap bahan | Terbitkan, tawar, atau batalkan |
| Barang dalam perjalanan | "Barang sudah sampai?" | Diterima, atau Nanti |

"Tawar" membuka langkah harga per bahan, lalu catatan opsional. Setiap pembatalan pesanan meminta satu konfirmasi. Konfirmasi ini baru.

Membatalkan atau menawar pesanan saat belum giliran catering menjawab tidak menjadi kartu. Tombolnya ada di rincian pesanan.

### Juri
Tidak punya kartu karena hanya memantau. Halaman pertamanya daftar proses.

## Saat tidak ada kartu

Judul "Selesai semua", daftar jawaban yang baru dikirim, lalu satu tombol: catering "Pesan bahan", petani "Perbarui stok", ketua "Lihat pesanan". Di bawahnya satu baris per pesanan berjalan, misalnya "Bayam 60 kg, menunggu petani".

## Menu bawah

| Peran | Menu |
|---|---|
| Petani | Jawab, Pesanan, Tanam, Kebun |
| Ketua | Jawab, Pesanan, Anggota, Tanam |
| Catering | Jawab, Pesan, Pesanan, Lainnya (Tanam, Lokasi) |
| Juri | Proses, Stok, Tanam, Log |
| Tamu | Katalog, Cara kerja, Masuk, Daftar |

- **Jawab** menampilkan jumlah kartu.
- **Pesanan** memuat pilihan "Berjalan" dan "Selesai", jadi Riwayat tidak lagi menjadi menu sendiri. Di menu Proses milik juri berlaku sama.
- **Pesan** menyatukan Kelompok Tani dan Daftar Belanja: pilih bahan besar bergambar, geser jumlahnya, lanjut ke bahan berikutnya, lalu tinjau. Pilih kelompok, jumlah menit batas jawab, pesan langsung, dan asisten tetap ada.

## Layar lain

Memakai bahasa rupa yang sama: warna penuh dari bahan, angka besar, gambar besar, sedikit teks.

- **Pesanan:** satu baris berwarna per pesanan. Rinciannya berisi langkah, pembagian desa, peta, dan catatan.
- **Kebun dan Anggota:** tiap bahan menjadi balok berwarna yang panjangnya mengikuti stok. Di Kebun balok bisa digeser, dan perubahan disimpan lewat satu tombol.
- **Tanam:** garis waktu mingguan, satu balok per giliran, dengan tulisan statusnya.
- **Peta:** tetap hanya lokasi catering dan desa.
- **Masuk, Daftar, Cara kerja:** satu pertanyaan per layar untuk Daftar; Masuk tetap satu layar.

Tenda kios, rak kayu, dan peti dari versi sebelumnya tidak dipakai lagi di HP. Gambar bahannya tetap dipakai.

## Perilaku yang harus benar

- Data dimuat ulang tiap 5 detik. Angka yang sedang diubah tidak boleh kembali ke awal, dan kartu di layar tidak boleh berganti sendiri. Angka disimpan per kartu selama isi keputusannya sama.
- Bila kartu yang terbuka sudah tidak berlaku, misalnya waktunya habis, layar mengatakannya dan menawarkan "Lanjut".
- Bila pengiriman gagal, kartu dan angkanya tetap, dan pesan kesalahan server ditampilkan.
- Selama mengirim, semua tombol jawaban terkunci.
- Urutan kartu: batas waktu terdekat dulu, lalu yang tidak berbatas waktu dari yang terlama.
- Satu pesanan dengan dua kuota menghasilkan dua kartu, karena server mencatat jawabannya per bahan.
- Geseran bisa dipakai lewat keyboard dan pembaca layar. Status tidak hanya dibedakan warna. Target sentuh minimal 44px.

## Susunan kode

- `lib/kartu.ts`: fungsi murni yang mengubah data portal dan peran menjadi daftar kartu berurutan. Tanpa React.
- `components/hp/`: kartu, tumpukan kartu, layar selesai, dan layar HP tiap menu.
- Portal memilih tampilan HP atau desktop lewat `useMobile()`. Cabang desktop tidak diubah.
- `mobile.css` ditulis ulang. Komponen HP yang tidak dipakai lagi dihapus.
- Semua jawaban dikirim lewat `act()` dengan jenis aksi yang sudah ada.

## Pengujian

- Uji otomatis `lib/kartu.ts`: tiap baris tabel di atas, urutan, dan keadaan tanpa kartu.
- Uji di browser 360px: satu alur penuh dari pesan sampai diterima, tawar-menawar, stok kurang, tolak, jadwal tanam, catat panen, dan angka yang bertahan setelah muat ulang data.
- Desktop 1280px dibandingkan dengan sebelum perubahan.
- `npm test` backend, pemeriksaan tipe, dan build.

## Diserahkan ke pembuat

Nilai warna tiap bahan, jangkauan awal geseran harga, gerak pergantian kartu, dan pembagian berkas di `components/hp/`.
