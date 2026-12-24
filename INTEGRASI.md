# Kelompok Tani dan Daftar Belanja

Versi ini menambahkan dua tab di portal Pembeli. Untuk mencobanya di proyek yang sudah berjalan, cadangkan perubahan lokal lalu bandingkan dan salin ketiga berkas di bawah ini ke lokasi yang sama. Pertahankan berkas konfigurasi, database dan kredensial milik instalasi Anda.

- `frontend/src/app/pembeli/PembeliPortal.tsx` menambahkan tab dan menghubungkan pengajuan dengan aksi createOrder.
- `frontend/src/app/pembeli/Belanja.tsx` berisi pencarian, profil, stok, draf, dan tinjauan belanja.
- `frontend/src/app/pembeli/Belanja.module.css` mengatur tampilan responsif tanpa mengubah gaya portal lain.

Tidak ada paket tambahan atau migrasi database. Untuk instalasi bersih, ikuti README.md dari folder PanenSelaras. Gunakan Node.js 22.13+ dan npm. Setelah menyiapkan konfigurasi sesuai README, jalankan perintah berikut dari akar proyek.

```sh
npm --prefix backend ci
npm --prefix frontend ci
npm test
npm run build
npm run start:backend
```

Di terminal kedua jalankan `npm run start:frontend`. Masuk sebagai pembeli melalui http://localhost:3000/login dengan akun demo pada README. Uji di lingkungan demo karena tombol persetujuan mengirim pengajuan ke server yang dikonfigurasi.

## Uji penerimaan

1. Buka Kelompok Tani. Cari nama ketua, pilih desa, lalu pilih bahan yang tersedia.
2. Masuk ke profil, tambahkan 1 kg bahan, kembali, lalu tambahkan bahan yang sama dari kelompok lain jika tersedia.
3. Buka Daftar Belanja. Ubah jumlah, cek subtotal, hapus satu baris dan pilih Kembalikan. Ubah harga dan pastikan semua baris satu komoditas mengikuti harga yang sama.
4. Uji angka nol, berat pecahan, stok berlebih dan tanggal lampau. Tinjauan harus diblokir. Perbaiki nilai dan pilih Tinjau belanja. Pengajuan belum dikirim pada tahap ini.
5. Pilih Ubah daftar untuk menyunting. Tinjau ulang lalu setujui hanya jika ingin mengajukan pesanan demo. Cek Proses Berjalan. Pengajuan gagal harus mempertahankan draf.

## Batasan

Nama kelompok, ketua, desa, jarak, dan stok agregat berasal dari data portal pembeli. Harga awal memakai acuan komoditas aplikasi. Kelompok yang dipilih merupakan referensi stok. Backend menerima jumlah gabungan dan satu harga per komoditas, lalu agen menentukan alokasi. Belum ada penguncian pemasok, reservasi stok, atau biaya pengiriman di draf. Muat ulang halaman menghapus draf.

## Verifikasi integrasi

Pada 24 Desember 2026, 18 pengujian backend, pemeriksaan tipe dan build produksi berhasil. Di salinan demo terpisah, pencarian dan filter, penambahan dari dua kelompok, hapus dan kembalikan dengan perubahan harga, penolakan jumlah tidak valid dan tanggal lampau, serta alur tinjau dan ubah berhasil diuji. Simulasi kegagalan mempertahankan draf. Pengajuan ulang pada salinan demo membuat satu baris tomat 3 kg seharga Rp14.500/kg, senilai Rp43.500. Daftar kembali kosong setelah berhasil.
