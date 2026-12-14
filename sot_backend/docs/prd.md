# PRD Backend — SPK Pemilihan Guru Terbaik Nurul Fikri

## 1. Ringkasan

Dokumen ini menjadi sumber kebenaran kebutuhan backend untuk aplikasi SPK Pemilihan Guru Terbaik Bimbingan Belajar Nurul Fikri. Backend menyediakan REST API dengan Express.js dan MySQL, menggunakan SQL langsung tanpa ORM.

Backend menjadi sumber data persisten dan melakukan validasi serta perhitungan Simple Additive Weighting (SAW). Frontend React yang ada saat ini masih berupa simulasi; pengintegrasian frontend bukan bagian dari implementasi backend kecuali disetujui sebagai fase tersendiri.

## 2. Tujuan

- Menyimpan data guru, kriteria, dan penilaian secara persisten.
- Menyediakan API yang konsisten untuk operasi data dan ringkasan.
- Menghitung SAW berdasarkan data valid dan lengkap, serta mengembalikan tahapan yang dapat diaudit.
- Membatasi akses operasi pengelolaan data kepada administrator terautentikasi.

## 3. Pengguna dan peran

- **Admin/pengelola:** masuk, melihat data, mengelola guru, kriteria, dan penilaian, serta meminta perhitungan dan hasil.
- **Pengunjung tanpa autentikasi:** hanya dapat mengakses health check. Seluruh endpoint bisnis memerlukan autentikasi.

Tidak ada pendaftaran akun publik. Akun admin pertama disediakan melalui proses provisioning yang aman dan tidak memakai kredensial bawaan di source code.

## 4. Ruang lingkup

### Termasuk

1. Health check API dan pemeriksaan koneksi database.
2. Login dan logout admin.
3. CRUD guru, termasuk pencarian, status, dan pagination.
4. CRUD kriteria dan bobot, termasuk validasi total bobot.
5. Input, pembaruan, dan pembacaan penilaian per guru/kriteria.
6. Ringkasan dashboard berdasarkan data tersimpan.
7. Perhitungan SAW serta hasil pemeringkatan dan detail matriks.
8. Migrasi skema dan seed data contoh yang bisa dijalankan secara eksplisit.

### Tidak termasuk pada fase backend ini

- Perubahan UI, desain ulang, atau integrasi frontend.
- Multi-tenant, role/permission selain admin, pendaftaran publik, reset password, dan SSO.
- Hosting, CI/CD, deployment, logging pihak ketiga, serta layanan eksternal.
- Menentukan skala maksimum penilaian; PRD saat ini menerima bilangan nonnegatif tanpa batas atas yang ditetapkan.

## 5. Aturan bisnis

### Guru

- Kode guru unik dan wajib; nama wajib; email opsional dan, jika diisi, harus valid.
- Status yang didukung: `Aktif` dan `Nonaktif`.
- Penghapusan guru menghapus penilaiannya melalui foreign key cascade.
- Sampai ada keputusan bisnis baru, perhitungan SAW mencakup semua guru tersimpan, termasuk yang berstatus `Nonaktif`, agar konsisten dengan perilaku frontend saat ini. Status tidak menghapus riwayat penilaian.

### Kriteria dan bobot

Kriteria awal harus sama dengan PRD:

| Kode | Nama | Bobot | Tipe |
|---|---|---:|---|
| C1 | Kehadiran | 10 | Benefit |
| C2 | Kedisiplinan | 10 | Benefit |
| C3 | Kualitas Mengajar | 10 | Benefit |
| C4 | Penguasaan Materi | 40 | Benefit |
| C5 | Persiapan Mengajar | 8 | Benefit |
| C6 | Kemampuan Komunikasi | 8 | Benefit |
| C7 | Pengelolaan Kelas | 7 | Benefit |
| C8 | Hasil Belajar Siswa | 7 | Benefit |

- Tipe yang diizinkan: `Benefit` dan `Cost`.
- Bobot berupa angka nol atau lebih; total bobot harus lebih dari nol untuk perhitungan. Total 100 disarankan, namun bukan syarat keras.
- Tidak mengubah bobot, jenis, nama, atau rumus kriteria awal tanpa persetujuan eksplisit.
- Penghapusan kriteria menghapus nilai terkait melalui foreign key cascade.

### Penilaian

- Satu nilai per pasangan guru-kriteria; nilai berupa angka nol atau lebih.
- Perhitungan hanya dapat dilakukan jika ada sekurangnya satu guru dan satu kriteria serta setiap pasangan memiliki nilai.
- Penilaian dummy belum tersedia. Seed hanya membuat skema, guru, dan kriteria; tabel penilaian tetap kosong sampai nilai nyata atau contoh terpisah disediakan.

### Perhitungan SAW

1. Normalisasi bobot: `w_j = bobot_j / total_bobot`.
2. Benefit: `r_ij = x_ij / max(x_j)`. Tolak perhitungan jika nilai maksimum kriteria benefit adalah 0.
3. Cost: `r_ij = min(x_j) / x_ij`. Tolak perhitungan jika ada nilai cost 0 agar tidak terjadi pembagian dengan nol.
4. Preferensi: `V_i = Σ(w_j × r_ij)`.
5. Urutkan skor dari tertinggi ke terendah. Skor sama diurutkan berdasarkan kode guru secara ascending sebagai tie-breaker yang deterministik.
6. Hasil adalah rekomendasi pendukung keputusan, bukan keputusan otomatis.

## 6. Kebutuhan nonfungsional

- Node.js LTS, Express.js, MySQL 8+, dan driver `mysql2/promise`; tidak menggunakan ORM.
- Semua query menggunakan prepared/parameterized statements.
- Konfigurasi database, port, dan secret berasal dari environment; jangan menyimpan secret atau password produksi di repository.
- Password admin di-hash menggunakan algoritme yang sesuai (Argon2id atau bcrypt). Token autentikasi ditandatangani dengan secret kuat dan masa berlaku terbatas.
- Validasi request dilakukan di batas API; error tidak membocorkan SQL, stack trace, password, token, maupun secret.
- Operasi multi-row yang harus atomik menggunakan transaksi.
- Respons JSON konsisten, menggunakan kode HTTP semantik, dan tanggal/waktu tersimpan dalam UTC.
- CORS hanya mengizinkan origin frontend yang dikonfigurasi.

## 7. Data contoh dan seed

`../dummy_data.sql` adalah seed data contoh untuk tabel `guru`, `kriteria`, dan `penilaian`. Data guru menggunakan alamat `.example.test` dan bukan identitas kontak nyata. File seed tidak membuat akun admin dan tidak mengisi penilaian. Seed tidak boleh dijalankan ulang pada database yang sudah berisi data tanpa reset terencana karena perintah insert tidak idempotent.

Seed SQL harus diuji pada MySQL yang ditetapkan sebelum dipakai; validasi SQLite sebelumnya hanya memeriksa kompatibilitas dasar, bukan pengganti pengujian MySQL.

## 8. Kriteria penerimaan

- API dapat dijalankan dengan konfigurasi environment dan gagal dengan pesan aman bila konfigurasi atau koneksi database wajib tidak tersedia.
- Health endpoint melaporkan status aplikasi dan database tanpa mengungkap kredensial.
- Endpoint bisnis menolak request tanpa autentikasi yang valid.
- CRUD guru, kriteria, dan penilaian mendukung validasi input, data tidak ditemukan, konflik unik, dan pagination yang terdokumentasi.
- Input penilaian tidak dapat membuat pasangan guru-kriteria duplikat.
- Dashboard dihitung dari database, bukan angka statis.
- Perhitungan SAW menolak data kosong/tidak lengkap, bobot total nol, benefit maksimum nol, dan cost bernilai nol; kasus valid mengembalikan skor, ranking, dan tahap perhitungan.
- Pengujian integrasi berjalan pada MySQL, mencakup constraints, transaksi, kasus error dan hasil SAW yang diverifikasi manual.
- Tidak ada ORM, secret di repository, atau perubahan diam-diam terhadap kriteria dan bobot PRD.
