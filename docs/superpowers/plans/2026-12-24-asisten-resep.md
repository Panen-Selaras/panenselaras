# Rencana kerja 1: asisten pengadaan dan resep

> Dikerjakan langsung di sesi ini, tugas demi tugas, dengan tes lebih dulu.

**Tujuan:** Katering menulis kebutuhan, asisten menyiapkan rencana, katering menyetujui, pesanan terkirim.

**Acuan:** `docs/superpowers/specs/2026-12-24-asisten-pengadaan-design.md`

**Batasan:** tanpa dependensi baru; AI tidak punya fungsi untuk mengirim, menyimpan, atau menyetujui; semua kg dan rupiah dihitung aplikasi; maksimal 12 langkah dan 40 detik per putaran, 30 permintaan per jam, kedaluwarsa 15 menit.

## Berkas

| Berkas | Tanggung jawab |
|---|---|
| `backend/src/resep.ts` | Resep bawaan, simpan, hapus, cari, hitung bahan, rapikan tulisan |
| `backend/src/baca.ts` | Membaca porsi, tanggal, batas biaya, dan bahan dari kalimat |
| `backend/src/asisten.ts` | Sesi, fungsi, pemilihan langkah oleh Gemini atau aturan |
| `backend/src/routes.ts`, `scope.ts`, `store.ts`, `types.ts` | Aksi baru, resep per katering, data lama |
| `frontend/src/app/components/mudah/*` | Gambar, tombol, kerangka, beranda, asisten, resep, profil |
| `frontend/src/app/pembeli/PembeliPortal.tsx` | Beranda baru; Belanja dan Pesanan sementara memakai layar lama |

## Tugas

- [x] **1. Resep.** `simpanResep`, `hapusResep`, `cariResep`, `hitungBahan`. Tes: 500 porsi sup sayur menjadi 30, 20, 15, 10 kg; pembulatan ke atas; nama dobel; salinan resep bawaan; resep katering lain tidak terlihat; data lama tanpa resep.
- [x] **2. Pembaca kalimat.** `baca(teks, hariIni)`. Tes: "Jumat depan", "besok", "1 Januari", "1.000 porsi", "Maksimal 1 juta", "1,5 juta", bahan langsung.
- [x] **3. Asisten tanpa AI.** `mulai`, `lihat`, `jawab`, `hentikan`, `kirim`. Tes: stok cukup, stok kurang, biaya lewat, resep belum ada, stok berubah, tombol dua kali, dua katering.
- [x] **4. Asisten dengan Gemini.** Tes memakai `fetch` tiruan: urutan berbeda per keadaan; fungsi asing, angka karangan, bahan asing, langsung mengajukan, tidak pernah selesai; layanan gagal pindah ke aturan.
- [x] **5. Layar.** Beranda, asisten, resep, profil di HP dan desktop.
- [x] **6. Uji browser** 360px, 390px, 1280px dari tulisan sampai pesanan terkirim, lalu `npm test` dan push.

## Yang perlu diperiksa ulang

- Stok habis di antara rencana dan persetujuan
- Tulisan yang menyuruh asisten melewati persetujuan
- Server mulai ulang saat asisten bekerja
- Tanggal yang sudah lewat
- Angka porsi yang tidak pernah ditulis katering
