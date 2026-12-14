# Spesifikasi API — SPK Nurul Fikri

> Nama file dipertahankan sesuai permintaan (`API_SPECH.md`). Spesifikasi ini menetapkan kontrak REST untuk backend Express.js dan MySQL tanpa ORM.

## 1. Konvensi umum

- Base path: `/api/v1`.
- Format: JSON UTF-8. Nama field request/response menggunakan `camelCase`; nama kolom MySQL menggunakan `snake_case`.
- Semua endpoint selain `GET /health` dan `POST /auth/login` memerlukan token admin.
- Header autentikasi: `Authorization: Bearer <accessToken>`.
- Waktu menggunakan ISO 8601 UTC.
- SQL harus parameterized; pagination memiliki batas maksimum `limit=100`.
- `Content-Type: application/json` wajib pada request yang memiliki body.
- CORS hanya mengizinkan origin yang tercantum di `CORS_ORIGINS` (daftar origin dipisahkan koma); credentials/cookies tidak digunakan.

### Respons sukses

```json
{
  "data": {},
  "meta": {}
}
```

`meta` hanya disertakan jika relevan, misalnya metadata pagination. Endpoint penghapusan mengembalikan `204 No Content`.

### Respons error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request tidak valid.",
    "details": [
      { "field": "name", "message": "Wajib diisi." }
    ]
  }
}
```

Jangan mengembalikan stack trace, query SQL, detail koneksi, password, atau token.

Kode HTTP yang digunakan: `400` request tidak valid, `401` belum terautentikasi/token tidak valid, `403` tidak berwenang, `404` resource tidak ditemukan, `409` konflik unik, `413` body terlalu besar, `422` data tidak memenuhi aturan bisnis, `429` rate limit terlampaui, `500` kesalahan tak terduga, `503` dependency wajib tidak tersedia.

Autentikasi menggunakan signed JWT HS256 bearer token. Secret dibaca dari `AUTH_JWT_SECRET` dan harus memiliki sekurangnya 32 byte; TTL token dibaca dari `AUTH_ACCESS_TOKEN_TTL_SECONDS` (default 3600 detik, rentang 60–86400). Password admin disimpan sebagai bcrypt hash dengan cost 12. Provisioning dilakukan eksplisit melalui `npm run admin:create` dengan `ADMIN_NAME`, `ADMIN_EMAIL`, dan `ADMIN_PASSWORD` yang diberikan sementara dari environment aman; password harus 12–72 byte UTF-8. Login dibatasi maksimal 10 percobaan per IP dalam 15 menit. Tidak ada akun default atau endpoint pendaftaran publik.

## 2. Health dan autentikasi

### `GET /health`

Publik. Memeriksa kesiapan aplikasi dan koneksi database.

```json
{
  "data": {
    "status": "ok",
    "database": "ok"
  }
}
```

Kembalikan status non-2xx bila database yang wajib tidak tersedia; jangan sertakan detail rahasia.

### `POST /auth/login`

Publik. Autentikasi admin yang sudah diprovision.

Request:

```json
{
  "email": "admin@example.test",
  "password": "password-dari-secret-manager"
}
```

Sukses `200`:

```json
{
  "data": {
    "accessToken": "<signed-token>",
    "tokenType": "Bearer",
    "expiresIn": 3600,
    "user": {
      "id": 1,
      "email": "admin@example.test",
      "name": "Administrator"
    }
  }
}
```

Kredensial salah menghasilkan `401` dengan pesan generik (`AUTH_INVALID_CREDENTIALS`). Token yang hilang atau tidak valid menghasilkan `401` (`AUTH_INVALID_TOKEN`); token kedaluwarsa menghasilkan `401` (`AUTH_TOKEN_EXPIRED`). Akun nonaktif ditolak meskipun tokennya belum kedaluwarsa.

### `POST /auth/logout`

Memerlukan autentikasi. `204 No Content`. Token akses bersifat stateless dan tidak dicabut server saat logout; klien wajib membuang token, yang akan tetap berlaku sampai TTL berakhir. Token tetap ditolak untuk request berikutnya jika akun admin dinonaktifkan.

### `GET /auth/me`

Memerlukan autentikasi. Mengembalikan identitas admin yang sedang login.

## 3. Guru

Representasi:

```json
{
  "code": "GR-001",
  "name": "Umi Khasanah",
  "email": "umi.khasanah@example.test",
  "status": "Aktif",
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

Email boleh `null`; status hanya `Aktif` atau `Nonaktif`.

### `GET /teachers`

Query opsional: `q`, `status`, `page` (default 1), `limit` (default 20, maksimum 100), `sort` (`code`, `name`, `createdAt`), `order` (`asc`, `desc`).

Respons `200` berisi `data` array dan `meta.pagination` dengan `page`, `limit`, `totalItems`, `totalPages`.

### `POST /teachers`

Request:

```json
{
  "code": "GR-005",
  "name": "Nama Guru",
  "email": null,
  "status": "Aktif"
}
```

`code` dan `name` wajib. Email opsional dan harus valid jika diisi; status opsional dengan default `Aktif`. Kode duplikat menghasilkan `409`.

### `GET /teachers/:code`

Mengembalikan guru atau `404`.

### `PATCH /teachers/:code`

Menerima satu atau lebih field `name`, `email`, `status`. Kode identitas tidak dapat diubah lewat endpoint ini. Tolak body kosong dan field yang tidak dikenal.

### `DELETE /teachers/:code`

Menghapus guru beserta penilaiannya melalui FK cascade. `204` bila berhasil; `404` bila tidak ditemukan. Aplikasi harus meminta konfirmasi sebelum memanggil endpoint ini.

## 4. Kriteria

Representasi:

```json
{
  "code": "C1",
  "name": "Kehadiran",
  "weight": 10,
  "type": "Benefit",
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

Tipe hanya `Benefit` atau `Cost`; bobot harus finite dan tidak negatif.

### `GET /criteria`

Query opsional: `page`, `limit`, `sort` (`code`, `name`, `weight`), `order`. Mengembalikan array dan metadata pagination.

### `POST /criteria`

Request: `{ "code": "C9", "name": "Kriteria baru", "weight": 5, "type": "Benefit" }`. Kode, nama, dan bobot wajib; tipe opsional dengan default `Benefit`. Bobot harus bernilai finite, nonnegatif, memiliki maksimum dua angka desimal, dan sesuai batas kolom MySQL. Kode duplikat menghasilkan `409`.

### `GET /criteria/:code`

Mengembalikan kriteria atau `404`.

### `PATCH /criteria/:code`

Menerima `name`, `weight`, dan/atau `type`; kode tidak dapat diubah. Tolak body kosong, field tak dikenal, atau tipe/bobot invalid.

### `DELETE /criteria/:code`

Menghapus kriteria dan penilaiannya melalui FK cascade. `204` atau `404`.

## 5. Penilaian

Nilai berupa angka nonnegatif, memiliki maksimum dua angka desimal, dan tidak melebihi `99,999,999.99` sesuai tipe kolom MySQL `DECIMAL(10,2)`; API menolak presisi di luar skema alih-alih membiarkan nilai dibulatkan diam-diam. Satu pasangan guru-kriteria hanya memiliki satu nilai.

### `GET /assessments`

Query opsional: `teacherCode`, `criterionCode`, `page`, `limit`. Mengembalikan baris `{ "teacherCode": "GR-001", "criterionCode": "C1", "value": 90 }` dan metadata pagination.

### `GET /assessments/matrix`

Mengembalikan struktur matriks, termasuk `teachers`, `criteria`, dan `values`. Nilai yang belum ada direpresentasikan sebagai `null`, bukan nol.

### `PUT /assessments/:teacherCode/:criterionCode`

Upsert satu nilai; gunakan transaksi bila operasi melibatkan lebih dari satu query.

Request:

```json
{ "value": 90 }
```

`200` mengembalikan nilai tersimpan. Guru/kriteria yang tidak ditemukan menghasilkan `404`; nilai invalid menghasilkan `400`.

### `PUT /assessments/bulk`

Menyimpan beberapa nilai secara atomik dalam satu transaksi. Jika satu referensi tidak ditemukan atau satu penulisan gagal, semua perubahan dalam request di-rollback. Body:

```json
{
  "teacherCode": "GR-001",
  "values": [
    { "criterionCode": "C1", "value": 90 },
    { "criterionCode": "C2", "value": 85 }
  ]
}
```

Tolak array kosong, kode kriteria berulang, nilai negatif/non-numerik/di luar presisi skema, atau referensi tidak ditemukan. Sukses `200` mengembalikan `{ "data": { "teacherCode": "...", "values": [...] } }`.

## 6. Dashboard, perhitungan, dan hasil

### `GET /dashboard`

Mengembalikan agregat dinamis dari database; tidak menggunakan angka KPI statis. Semua guru tersimpan, termasuk `Nonaktif`, dihitung sesuai aturan PRD. Jika SAW belum siap, endpoint tetap mengembalikan `200` dengan status kesiapan dan kode error bisnis.

```json
{
  "data": {
    "teacherCount": 2,
    "criterionCount": 8,
    "assessmentCount": 16,
    "completedAssessmentCount": 2,
    "ranking": {
      "ready": true,
      "top": [
        { "rank": 1, "teacherCode": "GR-001", "teacherName": "Umi Khasanah", "score": 0.91 }
      ]
    }
  }
}
```

Jika belum siap, `ranking` berbentuk `{ "ready": false, "errors": [{ "code": "ASSESSMENT_INCOMPLETE", "message": "..." }] }`. `top` berisi maksimal lima peringkat.

### `POST /saw/calculate`

Memvalidasi input dari database, menghitung bobot ternormalisasi, matriks keputusan, normalisasi, dan skor preferensi.

Request opsional:

```json
{ "precision": 6 }
```

`precision` default 6 dan dibatasi pada rentang `0..10`; pembulatan hanya untuk representasi `normalizedWeight`, `normalizedMatrix`, dan `score`, bukan langkah antara perhitungan. Nilai mentah dan `totalWeight` tetap ditampilkan sesuai data tersimpan.

Respons `200`:

```json
{
  "data": {
    "totalWeight": 100,
    "criteriaWeights": [
      { "criterionCode": "C1", "weight": 10, "normalizedWeight": 0.1 }
    ],
    "decisionMatrix": [
      { "teacherCode": "GR-001", "values": { "C1": 90 } }
    ],
    "normalizedMatrix": [
      { "teacherCode": "GR-001", "values": { "C1": 1 } }
    ],
    "ranking": [
      { "rank": 1, "teacherCode": "GR-001", "teacherName": "Umi Khasanah", "score": 0.91 }
    ]
  }
}
```

Gunakan semua guru dan kriteria tersimpan agar sesuai aturan PRD saat ini, termasuk guru berstatus `Nonaktif`. Data penilaian tidak lengkap, tidak ada guru/kriteria, data/bobot tidak valid, total bobot nol, benefit maksimum nol, atau nilai nol pada cost menghasilkan `422` dengan kode error bisnis yang spesifik dan pesan yang aman.

Perhitungan membaca snapshot konsisten dari database (transaksi read-only/snapshot yang sesuai konfigurasi MySQL). Penghitungan tidak menyimpan hasil historis pada fase awal; endpoint menghitung ulang dari data terbaru. Penyimpanan versi laporan/historis memerlukan persetujuan scope terpisah.

### `GET /results`

Mengembalikan hasil perhitungan terkini menggunakan aturan yang sama dengan `POST /saw/calculate` dan precision default 6. Bila belum siap dihitung, kembalikan `422` dan kode error bisnis yang sesuai.

## 7. Kode error bisnis

Contoh kode stabil:

- `VALIDATION_ERROR`
- `INVALID_JSON`
- `PAYLOAD_TOO_LARGE`
- `AUTH_INVALID_CREDENTIALS`
- `AUTH_INVALID_TOKEN`
- `AUTH_TOKEN_EXPIRED`
- `RATE_LIMIT_EXCEEDED`
- `RESOURCE_NOT_FOUND`
- `DUPLICATE_RESOURCE`
- `ASSESSMENT_INCOMPLETE`
- `SAW_NO_TEACHERS`
- `SAW_NO_CRITERIA`
- `SAW_INVALID_DATA`
- `SAW_ZERO_TOTAL_WEIGHT`
- `SAW_BENEFIT_MAX_ZERO`
- `SAW_COST_VALUE_ZERO`
- `DATABASE_UNAVAILABLE`

## 8. Pemetaan tabel minimum

- `guru`: kode, nama, email, status, timestamp.
- `kriteria`: kode, nama, bobot, tipe, timestamp.
- `penilaian`: FK kode guru dan kode kriteria, nilai; unique/primary key gabungan.
- `admin_users`: identitas admin, email unik, hash password, status, timestamp; ditambahkan melalui migrasi backend, tidak melalui seed dummy.

Tambahkan index untuk pencarian/pagination yang benar-benar digunakan dan foreign key dengan cascade untuk penilaian. Perubahan skema harus melalui migrasi yang direview; jangan mengandalkan perubahan otomatis saat server boot.
