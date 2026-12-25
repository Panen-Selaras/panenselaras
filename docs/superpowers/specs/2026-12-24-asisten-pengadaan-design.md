# Rancangan: asisten pengadaan, resep, dan tampilan "Mudah"

Status: menunggu persetujuan pemilik proyek.

## Tujuan

Katering cukup menulis "Sup sayur untuk 500 porsi, Jumat depan. Maksimal 1 juta." Asisten menghitung bahan, mengecek stok desa, mencari jalan keluar kalau stok kurang atau biaya lewat, lalu menyiapkan pesanan. Katering yang menyetujui.

Alasannya ada dua. Pengguna banyak yang tidak terbiasa dengan aplikasi, jadi layarnya harus cepat dimengerti. Aplikasi ini juga diikutkan ke Tech League 2026, yang mensyaratkan agen AI yang memilih langkah, menjalankan aksi, dan berhenti di persetujuan manusia.

Pelanggan utama: usaha katering. Petani dan ketua kelompok adalah mitra pemasok.

Berhasil bila:
- Permintaan di atas selesai dari tulisan sampai pesanan terkirim, di HP dan di desktop.
- Urutan langkah asisten berbeda bila keadaannya berbeda: stok cukup, stok kurang, biaya lewat, resep belum ada.
- Tidak ada pesanan, resep, atau pengganti petani yang berjalan tanpa persetujuan orang yang berhak.
- Tanpa kunci AI atau saat AI gangguan, katering tetap bisa memesan.

## Lima fitur utama (dikunci)

1. **Asisten pengadaan**: permintaan, resep, rencana belanja, usulan pengganti
2. **Stok desa harian**: petani menambah dan mengurangi stok, ketua memantau
3. **Pembagian pesanan antardesa**: kuota, petani cadangan, desa lain
4. **Kesepakatan harga dan kontrak**
5. **Pelacakan kiriman dan riwayat**

Pendukung: masuk akun, profil, peta, pemberitahuan, portal juri. Nama dan urutan lima fitur ini dipakai sama di README, proposal, poster, dan video.

Di luar cakupan: jadwal tanam (kodenya di server tetap, tombolnya hilang), foto resep, suara, pencarian internet, pembayaran, bahan di luar 10 sayur, buah.

Yang harus dihindari: AI mengarang angka, layar yang terlihat bekerja padahal tidak, dan fitur keenam.

## Pendekatan

| Pendekatan | Untung | Rugi |
|---|---|---|
| **1. AI memilih fungsi, aplikasi yang menghitung dan memeriksa (dipilih)** | Langkahnya benar-benar menyesuaikan; angka bisa dijelaskan dan diuji | Perlu pemeriksaan di tiap fungsi |
| 2. Urutan langkah tetap, AI hanya membaca kalimat | Paling stabil | Sama dengan sekarang; lemah di syarat otonomi |
| 3. AI menyusun rencana lengkap sekaligus dalam satu jawaban | Paling cepat dibuat | Angka bisa dikarang dan langkahnya tidak terlihat |

Alur resep dan persetujuan dipilih pemilik proyek. Pendekatan 1 adalah keputusan kami.

## Cara asisten bekerja

AI menerima permintaan dan daftar fungsi. Ia memilih fungsi berikutnya dari hasil sebelumnya. Aplikasi menjalankan fungsi, memeriksa isinya, lalu mengembalikan hasil atau alasan penolakan.

| Fungsi | Hasil |
|---|---|
| `cari_resep` | Resep milik katering, lalu resep bawaan, atau "belum ada" |
| `usulkan_takaran` | Takaran perkiraan untuk menu baru. **Berhenti**, menunggu katering |
| `hitung_bahan` | Gram per porsi × porsi, dibulatkan ke atas menjadi kg bulat |
| `cek_stok` | Stok bersih di kelompok terdekat dan kekurangannya |
| `cari_desa_lain` | Stok bersih di kelompok lain untuk bahan yang kurang |
| `hitung_biaya` | Total memakai harga acuan, dan selisihnya dari batas biaya |
| `tanya_pilihan` | 2 atau 3 pilihan, misalnya mengganti bahan. **Berhenti** |
| `tanya_data` | Menanyakan porsi atau tanggal yang belum disebut. **Berhenti** |
| `ajukan_rencana` | Rencana lengkap untuk disetujui. **Berhenti** |

Aturan yang dijaga aplikasi, bukan AI:
- Tidak ada fungsi untuk mengirim pesanan, menyimpan resep, atau menyetujui harga. Itu hanya bisa lewat tombol pengguna.
- Semua kg, stok, dan rupiah dihitung aplikasi. Angka gram dari AI hanya berlaku sebagai perkiraan yang belum disetujui.
- `ajukan_rencana` ditolak bila stok atau biaya untuk bahan yang sama belum dicek. Bila biaya masih lewat batas, katering harus sudah memilih lewat `tanya_pilihan`.
- Bahan di luar 10 sayur disebut "tidak tersedia di sini".
- Maksimal 12 langkah dan 40 detik untuk satu putaran, tidak termasuk waktu menunggu pengguna.
- Tiap akun menjalankan satu permintaan pada satu waktu dan maksimal 30 per jam, supaya kuota AI tidak habis di demo umum.

Yang dikirim ke AI: tulisan pengguna, nama menu, nama bahan, jumlah, dan stok gabungan per desa. Nama, email, alamat, dan stok tiap petani tidak dikirim. Layar mengingatkan agar tidak menulis data pribadi.

### Langkah yang terlihat

Permintaan dimulai lalu berjalan di server. Layar mengambil kemajuannya tiap detik dan hanya menampilkan langkah yang benar-benar terjadi. "Hentikan" menghentikannya. Setiap langkah, pilihan, dan persetujuan dicatat dengan nomor pesanan dan tampil di portal juri.

Permintaan yang sedang berjalan disimpan di memori dan kedaluwarsa 15 menit setelah aktivitas terakhir. Bila server mulai ulang, layar menampilkan "Asisten belum bisa menjawab" dan tulisan pengguna tetap ada di perangkatnya.

### Tanpa AI

Tanpa kunci, atau bila AI gagal, aturan lokal menangani bentuk sederhana: "[menu] untuk [angka] porsi", dengan tanggal dan batas biaya bila ada, serta "50 kg tomat". Rencananya diberi keterangan "Dihitung tanpa AI". Kalau kalimatnya tidak dikenali, muncul layar gangguan dengan "Coba lagi" dan "Pilih bahan sendiri".

## Persetujuan manusia

| Keputusan | Yang berhak |
|---|---|
| Takaran menu baru benar dan disimpan | Katering |
| Mengganti bahan atau melewati batas biaya | Katering |
| Mengirim pesanan | Katering |
| Menerima pesanan untuk kelompoknya | Ketua |
| Menawarkan kekurangan ke petani lain | Ketua |
| Sanggup, sebagian, atau tidak bisa | Petani |
| Mengisi harga | Ketua |
| Menyetujui harga dan kontrak | Katering |

Saat "Setuju, kirim pesanan" ditekan, stok dihitung ulang. Kalau pembagiannya berubah, pesanan tidak dikirim dan katering diminta meninjau rencana baru. Tombol yang ditekan dua kali hanya membuat satu pesanan.

## Resep

Satu resep berisi pemilik (katering atau bawaan), nama, porsi acuan, dan kg tiap bahan untuk porsi itu. Gram per porsi dihitung dari sana.

- Katering mengisi "100 porsi butuh 6 kg kentang". Berat resep boleh memakai satu angka desimal; pesanan tetap kg bulat.
- Porsi 1 sampai 10.000. Minimal satu sayur. Nama yang sama milik satu katering tidak boleh dobel, tanpa membedakan huruf besar dan kecil.
- Mengubah resep bawaan membuat salinan milik katering. Resep bawaan tidak bisa dihapus.
- Resep satu katering tidak terlihat katering lain. Resep yang diubah atau dihapus tidak mengubah pesanan lama.
- Tiga cara mengisi: isi sendiri, dari menu baru di asisten, dan tempel tulisan. Tempel tulisan dikerjakan terakhir dan boleh ditunda.

Resep bawaan berjumlah 8 sampai 10 menu dan wajib punya sumber yang tercatat. Tim yang mengisi takarannya. Sampai ada sumbernya, resep bawaan ditandai "Contoh".

## Pengganti petani

Sekarang, bila petani menolak, menjawab sebagian, atau lewat waktu, kekurangan langsung ditawarkan ke petani lain. Yang berubah: ketua melihat usulannya dulu.

- Usulan dibagi menurut sisa stok, mulai dari kelompok yang sama lalu desa terdekat. Perhitungannya memakai aturan, bukan AI, dan ditulis begitu di dokumen lomba.
- Ketua bisa menyetujui atau mengatur sendiri jumlahnya, tidak melebihi sisa stok tiap petani.
- Bila desa lain terlibat, ketua desa itu tetap menyetujui bagiannya seperti sekarang.
- Bila ketua tidak menjawab dalam batas waktu yang sama dengan petani, usulan diteruskan otomatis seperti sekarang supaya pesanan tidak macet. Petani tetap boleh menolak.
- Bila stok semua desa tidak cukup, katering memilih menerima sebagian atau membatalkan, seperti sekarang.

## Stok

- Petani memilih tanaman yang ditampilkan dari daftar platform. Pilihan tersimpan di server. Tanaman yang masih berstok atau dipesan tidak bisa disembunyikan.
- Tambah dan kurangi dihitung dari stok terbaru di server, supaya dua perangkat tidak saling menimpa.
- Stok 0 menjadi kartu abu-abu di bagian bawah.
- Ketua melihat total desa, tabel per petani, dan kapan stok terakhir diisi.

## Tampilan

Acuan: kanvas desain, halaman "Paling mudah", "Alur lengkap", "Desktop", "Asisten AI", dan "Resep katering".

- Satu kumpulan komponen untuk HP dan desktop, menggantikan tampilan HP "Kartu" dan tampilan desktop lama. Menu HP di bawah; menu desktop di kiri dan bisa disembunyikan, pilihannya diingat.
- Huruf Figtree, isi minimal 16px, tombol minimal 48px, kontras teks minimal 4,5:1.
- Keputusan yang tidak bisa ditarik selalu ditanya sekali lagi.
- Layar yang belum digambar mengikuti gaya yang sama: masuk dan daftar akun, menerima stok sebagian, tawar-menawar harga, isi kontrak, riwayat, dan "Atur sendiri". Portal juri hanya disamakan warna dan hurufnya.

## Pengujian

Uji server memakai AI tiruan, tanpa jaringan:
- Empat jalur: stok cukup, stok kurang, biaya lewat, resep belum ada. Urutan fungsinya memang berbeda.
- AI yang nakal: fungsi tak dikenal, angka negatif, bahan asing, langsung mengajukan rencana, atau tidak pernah selesai.
- Tulisan yang menyuruh AI melewati persetujuan tidak menghasilkan pesanan.
- Stok berubah sebelum disetujui, tombol ditekan dua kali, dua katering, dan data lama tanpa resep.
- Usulan pengganti: setuju, atur sendiri, lewat waktu, dan desa lain.

Semua tes yang ada harus tetap lulus, kecuali yang aturannya sengaja berubah di bagian Pengganti petani. Uji browser menjalankan alur penuh di 360px, 390px, dan 1280px. Alur dengan Gemini asli diuji setelah kunci tersedia; sebelum itu tidak diklaim berhasil.

## Urutan kerja

Batas kumpul 6 Januari 2027, 23.59 WIB. Setelah itu kode tidak boleh diubah.

| Target | Hasil |
|---|---|
| 27 Desember | Asisten, resep, dan layarnya berjalan dari awal sampai pesanan terkirim |
| 30 Desember | Stok, petani, ketua, harga, kiriman, masuk akun, dan desktop memakai tampilan baru |
| 2 Januari | Aplikasi online dengan data yang tidak hilang saat mulai ulang; README selaras |
| 4 Januari | Kode dibekukan; rekam video, poster, dan proposal dari versi itu |
| 6 Januari | Cadangan waktu dan pengumpulan |

Pekerjaan ini dibagi menjadi dua rencana: asisten dan resep dulu, lalu tampilan lainnya. Kalau waktu tidak cukup, yang ditunda berurutan: tempel tulisan, "Atur sendiri", lalu penyamaan portal juri.

Yang harus disiapkan tim:
- Kunci API Gemini, disimpan di pengaturan server, bukan di chat atau repositori
- Akun hosting dengan penyimpanan permanen
- Sumber takaran resep, dan ukuran waktu pesan lewat cara lama dibanding aplikasi
- Proposal, poster, video, dan surat orisinalitas, termasuk deklarasi pemakaian AI

## Keputusan yang kami ambil

- Batas 12 langkah, 40 detik, 30 permintaan per jam, dan kedaluwarsa 15 menit
- Usulan pengganti dibagi menurut sisa stok, bukan dibagi rata seperti sekarang
- Usulan diteruskan otomatis bila ketua tidak menjawab
- Resep disimpan di basis data SQLite yang sudah ada
- Tetap memakai Gemini lewat pengaturan yang sudah ada; nama modelnya diperiksa ke dokumentasi resmi saat dibangun
