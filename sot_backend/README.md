# Backend SPK Nurul Fikri

REST API untuk SPK Pemilihan Guru Terbaik, dibangun dengan Express.js dan MySQL menggunakan SQL langsung (`mysql2/promise`), tanpa ORM.

## Prasyarat

- Node.js 20 atau lebih baru.
- MySQL 8.0.16 atau lebih baru.
- Database khusus untuk backend ini. Jangan memakai database produksi untuk seed atau test.

## Setup lokal

1. Masuk ke folder `sot_backend/`, lalu instal dependensi:

   ```powershell
   npm install
   ```

2. Buat database MySQL kosong dan user pengembangan. Contoh berikut hanya untuk lingkungan lokal; gunakan password kuat dan sesuaikan host/user dengan instalasi MySQL:

   ```sql
   CREATE DATABASE spk_nurul_fikri
     CHARACTER SET utf8mb4
     COLLATE utf8mb4_0900_ai_ci;
   CREATE USER 'spk_app'@'127.0.0.1' IDENTIFIED BY '<password-kuat>';
   GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
     ON spk_nurul_fikri.* TO 'spk_app'@'127.0.0.1';
   ```

   Untuk produksi, pisahkan akun migrasi yang memiliki hak DDL dari akun runtime yang hanya memerlukan hak DML.

3. Salin `.env.example` sebagai `.env`, lalu isi konfigurasi database. `AUTH_JWT_SECRET` wajib berisi minimum 32 byte; buat nilai acak, misalnya dengan `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Jangan commit `.env` atau membagikan secret.

   Untuk MySQL lokal tanpa TLS yang memakai `caching_sha2_password`, `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` dapat dipakai sebagai opsi pengembangan hanya ketika `DB_HOST` adalah `localhost`, `127.0.0.1`, atau `::1`. Koneksi jarak jauh harus memakai TLS atau RSA public key server yang dipercaya.

   `CORS_ORIGINS` berisi daftar origin frontend yang dipisahkan koma, tanpa path atau trailing slash. Contoh lokal sudah disediakan di `.env.example`.

4. Jalankan migrasi lalu, hanya pada database kosong, seed data contoh:

   ```powershell
   npm run migrate
   npm run seed
   ```

   Seed membuat 4 guru dan 8 kriteria dengan total bobot 100. Seed tidak membuat akun admin maupun penilaian, dan tidak idempotent; jangan jalankan ulang pada database berisi data.

5. Provision admin tanpa akun default. Berikan `ADMIN_NAME`, `ADMIN_EMAIL`, dan `ADMIN_PASSWORD` secara sementara melalui secret manager atau environment yang aman, lalu jalankan:

   ```powershell
   npm run admin:create
   ```

   Password harus sepanjang 12–72 byte UTF-8. Jangan menaruh password admin di `.env`, source code, atau command history; bersihkan variabel environment sementara setelah provisioning.

## Menjalankan dan menguji

```powershell
npm run dev
```

Server berjalan pada `APP_PORT` (default `3000`). Untuk menjalankan tanpa watch:

```powershell
npm start
```

Health check: `GET http://localhost:3000/api/v1/health`. Endpoint bisnis memerlukan `Authorization: Bearer <accessToken>`.

Perintah quality check:

```powershell
npm test
npm run lint
npm audit --omit=dev
```

Test otomatis saat ini memakai fake database untuk memverifikasi kontrak HTTP, aturan SAW, dan rollback yang dimodelkan; test tersebut bukan pengganti pengujian integrasi pada MySQL. Jalankan migrasi, seed, dan verifikasi transaksi pada database MySQL pengembangan terisolasi sebelum deployment.

## Endpoint yang tersedia

- `GET /api/v1/health`
- `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- CRUD `GET/POST/PATCH/DELETE /api/v1/teachers`
- CRUD `GET/POST/PATCH/DELETE /api/v1/criteria`
- `GET /api/v1/assessments`, `GET /api/v1/assessments/matrix`
- `PUT /api/v1/assessments/:teacherCode/:criterionCode`
- `PUT /api/v1/assessments/bulk`
- `GET /api/v1/dashboard`, `POST /api/v1/saw/calculate`, `GET /api/v1/results`

Kontrak lengkap, field, response, serta kode error tercantum di [`docs/API_SPECH.md`](./docs/API_SPECH.md).
