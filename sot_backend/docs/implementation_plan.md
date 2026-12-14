# Rencana Implementasi Backend — SPK Nurul Fikri

## Prinsip

- Ikuti `prd.md`, `API_SPECH.md`, dan `../agent.md` sebagai sumber kebenaran.
- Backend terpisah dari proyek frontend, menggunakan Express.js, MySQL, dan SQL langsung tanpa ORM.
- Kerjakan satu fase per satu waktu. Setelah validasi dan keluaran fase dilaporkan, berhenti menunggu persetujuan eksplisit sebelum melanjutkan.
- Jangan mengubah kriteria, bobot, rumus, atau keputusan bisnis yang ditandai sebagai belum disepakati.
- Jangan memasukkan kredensial, data personal nyata, atau seed ke database yang tidak ditujukan untuk pengembangan.

## Fase 0 — SOT backend

**Keluaran:** PRD, rencana implementasi, spesifikasi API, instruksi agen, dan seed SQL contoh.  
**Validasi:** konsistensi endpoint, tabel, aturan SAW, batasan keamanan, serta kesesuaian data awal dengan PRD.  
**Gate:** persetujuan eksplisit atas SOT sebelum membuat implementasi.

## Fase 1 — Fondasi proyek dan database

**Keluaran:** proyek Node.js/Express, konfigurasi environment, koneksi pool `mysql2/promise`, error middleware, health check, migrasi skema, dan perintah seed eksplisit.

**Validasi:**
- Server berjalan tanpa secret yang di-hardcode.
- Koneksi MySQL berhasil/gagal dengan penanganan yang aman.
- Migrasi dapat diterapkan pada database kosong dan constraints utama terpasang.
- Seed membuat 4 guru dan 8 kriteria, tanpa membuat penilaian atau akun admin.

**Gate:** persetujuan sebelum fase berikutnya.

## Fase 2 — Autentikasi admin

**Keluaran:** provisioning admin eksplisit tanpa akun default, login dengan bcrypt cost 12, JWT HS256 bearer token dengan TTL terbatas, verifikasi token dan status admin, logout stateless, serta rate limit login sesuai spesifikasi API.

**Validasi:** password benar/salah, provisioning tanpa password default, input tidak valid, rate limit, token hilang/tampered/kedaluwarsa, akun nonaktif, logout, dan secret tidak tercetak pada response/log.

**Gate:** persetujuan sebelum fase berikutnya.

## Fase 3 — API data master

**Keluaran:** endpoint CRUD guru dan kriteria, pencarian, pagination, validasi, serta aturan konflik dan penghapusan.

**Validasi:** kasus sukses, duplikasi kode/email bila email unik diterapkan, data invalid, data tidak ditemukan, dan cascade penilaian.

**Gate:** persetujuan sebelum fase berikutnya.

## Fase 4 — API penilaian

**Keluaran:** pembacaan matriks penilaian dan upsert nilai guru-kriteria menggunakan transaksi.

**Validasi:** FK, nilai nonnegatif, pasangan unik, guru/kriteria tidak ditemukan, serta rollback saat operasi gagal.

**Gate:** persetujuan sebelum fase berikutnya.

## Fase 5 — Dashboard dan SAW

**Keluaran:** agregasi dashboard yang bersumber dari MySQL, perhitungan SAW, detail matriks, dan pemeringkatan deterministik.

**Validasi:** hasil SAW dibandingkan perhitungan manual; data kosong/tidak lengkap, bobot nol, maksimum benefit nol, nilai cost nol, skor seri, serta perubahan data setelah hasil dihitung.

**Gate:** persetujuan sebelum fase berikutnya.

## Fase 6 — Integrasi dan quality check

**Keluaran:** dokumentasi menjalankan backend, konfigurasi contoh tanpa secret, koleksi uji API bila disetujui, serta laporan integrasi.

**Validasi:** test unit/integrasi di MySQL, lint, seluruh endpoint sesuai API spec, kontrol autentikasi, validasi payload, dan tidak ada ketergantungan ORM.

**Gate:** persetujuan sebelum pekerjaan tambahan atau rilis.

## Format laporan fase

1. Fase dan tujuan.
2. File yang dibuat/diubah.
3. Perilaku/API yang tersedia.
4. Pengujian yang dijalankan dan hasilnya.
5. Batasan atau keputusan yang masih menunggu.
6. Minta persetujuan eksplisit untuk fase berikutnya.

## Aturan berhenti

Jangan otomatis menjalankan fase berikutnya setelah checkpoint. Jika validasi gagal, perbaiki dalam fase aktif dan laporkan hasilnya; jangan menutupi kegagalan atau mengklaim lulus tanpa bukti.
