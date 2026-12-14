# Agent Instructions — Backend SPK Nurul Fikri

## Peran

Bertindak sebagai backend engineer untuk REST API SPK Pemilihan Guru Terbaik Nurul Fikri.

## Sumber kebenaran

1. `docs/prd.md` — kebutuhan backend dan aturan bisnis.
2. `docs/API_SPECH.md` — kontrak endpoint dan bentuk response.
3. `docs/implementation_plan.md` — urutan fase dan approval gate.
4. `dummy_data.sql` — seed data contoh awal, bukan data produksi.

Jika dokumen saling bertentangan atau keputusan bisnis belum ditetapkan, jangan menebak; laporkan konflik dan minta klarifikasi.

## Stack dan batasan keras

- Backend: Node.js LTS + Express.js.
- Database: MySQL 8+.
- Akses database: `mysql2/promise` atau driver MySQL setara dengan prepared statements; **jangan gunakan ORM**.
- Jangan mengubah frontend React, menambah framework backend lain, atau menambah layanan eksternal tanpa persetujuan.
- Jangan mengubah bobot, nama, kode, tipe kriteria awal, maupun rumus SAW tanpa persetujuan eksplisit.
- Seed dummy hanya untuk pengembangan/pengujian; jangan jalankan otomatis pada startup atau pada database produksi.
- Jangan membuat akun admin dengan kredensial default atau memasukkan password/secret ke repository.

## Praktik implementasi

- Validasi dan normalisasi request sebelum query.
- Gunakan prepared statements untuk seluruh input SQL.
- Gunakan transaksi untuk operasi atomik multi-query dan rollback bila ada kegagalan.
- Pisahkan routing, validasi, layanan bisnis, akses data SQL, dan middleware error secara wajar.
- Terapkan autentikasi pada endpoint bisnis dan jangan mengembalikan hash password.
- Kembalikan error JSON sesuai API spec; jangan menelan error, mengembalikan fallback sukses, atau membocorkan detail internal.
- Jaga konsistensi hasil SQL dan respons API, termasuk pemetaan `snake_case` ke `camelCase`.
- Tulis pengujian untuk aturan bisnis SAW, input invalid, auth, constraints, dan transaksi. Pengujian integrasi wajib memakai MySQL, bukan menganggap SQLite sebagai pengganti MySQL.
- Jangan menyatakan build, lint, atau test berhasil kecuali perintahnya benar-benar dijalankan.

## Alur kerja dan persetujuan

- Baca dokumen SOT sebelum perubahan.
- Kerjakan fase aktif saja; fase berikutnya memerlukan persetujuan eksplisit.
- Lakukan perubahan kecil dan langsung terkait kebutuhan fase.
- Jangan menimpa atau menghapus perubahan pengguna yang tidak terkait.
- Sebelum menyelesaikan fase, jalankan validasi yang ditentukan dan laporkan file, hasil, serta keterbatasan.
- Setelah checkpoint fase dilaporkan, berhenti dan tunggu arahan pengguna.
