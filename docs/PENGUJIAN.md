# Hasil pengujian • 24 Desember 2026

## Cakupan dan batas

Uji memakai data sintetis. Perintah npm test menyusun backend, menjalankan pengujian Node dan memeriksa tipe frontend. Build produksi menggunakan npm run build. Node 22.23.5, TypeScript 5.9.3, Next.js 15.5.31 dan React 19.1.10. Delapan belas tes lulus. Pemeriksaan tipe dan build berhasil.

## Bukti yang bisa diulang

1. Cuaca lambat tidak menimpa order baru
2. Pertanyaan dan instruksi ambigu tidak memesan
3. Pratinjau satu kali, tanggal WIB, harga dan bahan majemuk
4. Penerimaan kelompok cadangan harus eksplisit
5. Pembatalan dan kedaluwarsa melepaskan 100 kg satu kali
6. Slot ganda, revisi, validasi ketua dan panen satu kali
7. Cuaca baru membatalkan persetujuan hanya untuk slot terdampak
8. 500 kg kentang lintas desa sampai diterima, tanpa potong stok ganda
9. Stok bersih per bahan ditampilkan tanpa nama model atau fungsi di pratinjau
10. Simulasi model bertahap meminta cadangan lalu draf; kegagalan ditandai
11. Luas lahan membatasi proyeksi dan penolakan satu kelompok menghalangi validasi
12. Empat contoh portal dan konfirmasi via API, tanpa efek ganda
13. Penolakan negosiasi tetap masuk riwayat dan melepas stok
14. Kedaluwarsa bersamaan tidak menghilangkan keputusan pembeli untuk pasokan parsial
15. Cuaca sebagian tidak melabeli pekan tidak lengkap sebagai prakiraan
16. Pesanan minimal 1 kg per bahan, baik dari formulir maupun asisten
17. Pengalihan penuh menghapus tugas ketua lama dan menjaga jumlah untuk ketua cadangan
18. Kelompok hanya menerima bahan dengan kuota aktif, termasuk pada pesanan campuran

## Pemeriksaan antarmuka dan migrasi

- Di salinan uji, tombol kirim nonaktif untuk 0 dan 0,5 kg, lalu aktif untuk 1 kg. Perintah “Pesan 0,5 kg tomat” ditolak tanpa draf. Pratinjau tiga bahan menampilkan stok per bahan. Rincian pesanan kentang 500 kg menunjukkan 470 kg tersedia dan 30 kg dari kelompok lain.

- Pada salinan terpisah, portal pembeli menampilkan stok tomat 390 dan 250 kg. Tidak ada tombol konfirmasi untuk pertanyaan stok. Permintaan 500 kg kentang memberikan pratinjau 470 kg Sukamaju dan 30 kg Tamanagung dengan harga acuan Rp16.000/kg dan total Rp8.000.000.
- Setelah konfirmasi, dua ketua menerima bagian masing-masing. Portal petani menampilkan kuota 140 kg untuk Slamet. Persetujuan muncul dalam log juri dengan nomor yang sama. Uji browser berhenti pada tahap ini. Uji fungsi backend menyelesaikan pengiriman hingga diterima dan menolak pengurangan stok ganda.
- Tangkapan layar menggunakan sesi pengembangan sebelum pembaruan paket dan penyempurnaan label. Tampilan ponsel diuji pada log, jadwal juri dan asisten pembeli. Perbaikan pemenggalan label membuat halaman pembeli kembali selebar layar.
- Sebelum dan sesudah impor, identitas akun, pesanan, jadwal, kelompok, petani, notifikasi, catatan dan isi stok dibandingkan dengan data lama. Login sampel setiap peran, halaman empat portal, pemeriksaan sesi, status layanan dan cek stok lewat server produksi lokal berhasil. Tidak ada pesanan uji yang dikirim ke layanan aktif.
- Respons model dan prakiraan ekstrem disimulasikan dalam tes. Aplikasi uji mendapat data Open-Meteo, namun kebenaran agronomis dan ketepatan prediksi tidak diukur. Sebelum pembaruan tampilan, panggilan Gemini asli berhasil untuk draf 500 kg kentang. Uji ulang antarmuka menggunakan data sintetis tanpa kunci API. Waktu prosedur manual dan manfaat bagi kelompok tani belum diukur.
- Juri masih memiliki kewenangan reset demo. Gunakan salinan terpisah untuk pengujian yang mengubah data. Sebelum penggunaan dengan data nyata, pisahkan akses demo, siapkan retensi cadangan dan tinjau izin akses serta penggunaan layanan pihak ketiga.
