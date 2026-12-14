-- Import this file in phpMyAdmin to create the development database and schema.
-- Existing rows with the same codes are left unchanged.
-- No admin account or assessment scores are created.

CREATE DATABASE IF NOT EXISTS `spk_nurul_fikri`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE `spk_nurul_fikri`;

CREATE TABLE IF NOT EXISTS guru (
    kode VARCHAR(20) PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    email VARCHAR(150),
    status VARCHAR(20) NOT NULL DEFAULT 'Aktif',
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT chk_guru_status CHECK (status IN ('Aktif', 'Nonaktif'))
);

CREATE TABLE IF NOT EXISTS kriteria (
    kode VARCHAR(20) PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    bobot DECIMAL(10, 2) NOT NULL,
    tipe VARCHAR(20) NOT NULL DEFAULT 'Benefit',
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT chk_kriteria_bobot CHECK (bobot >= 0),
    CONSTRAINT chk_kriteria_tipe CHECK (tipe IN ('Benefit', 'Cost'))
);

CREATE TABLE IF NOT EXISTS penilaian (
    guru_kode VARCHAR(20) NOT NULL,
    kriteria_kode VARCHAR(20) NOT NULL,
    nilai DECIMAL(10, 2) NOT NULL,
    PRIMARY KEY (guru_kode, kriteria_kode),
    CONSTRAINT chk_penilaian_nilai CHECK (nilai >= 0),
    CONSTRAINT fk_penilaian_guru FOREIGN KEY (guru_kode)
        REFERENCES guru (kode) ON DELETE CASCADE,
    CONSTRAINT fk_penilaian_kriteria FOREIGN KEY (kriteria_kode)
        REFERENCES kriteria (kode) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admin_users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Aktif',
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT chk_admin_status CHECK (status IN ('Aktif', 'Nonaktif'))
);

INSERT INTO guru (kode, nama, email, status)
SELECT 'GR-001', 'Umi Khasanah', 'umi.khasanah@example.test', 'Aktif'
WHERE NOT EXISTS (SELECT 1 FROM guru WHERE kode = 'GR-001');

INSERT INTO guru (kode, nama, email, status)
SELECT 'GR-002', 'Siti Nurhaliza', 'siti.nurhaliza@example.test', 'Aktif'
WHERE NOT EXISTS (SELECT 1 FROM guru WHERE kode = 'GR-002');

INSERT INTO guru (kode, nama, email, status)
SELECT 'GR-003', 'Budi Santoso', 'budi.santoso@example.test', 'Aktif'
WHERE NOT EXISTS (SELECT 1 FROM guru WHERE kode = 'GR-003');

INSERT INTO guru (kode, nama, email, status)
SELECT 'GR-004', 'Lina Marlina', 'lina.marlina@example.test', 'Nonaktif'
WHERE NOT EXISTS (SELECT 1 FROM guru WHERE kode = 'GR-004');

INSERT INTO kriteria (kode, nama, bobot, tipe)
SELECT 'C1', 'Kehadiran', 10.00, 'Benefit'
WHERE NOT EXISTS (SELECT 1 FROM kriteria WHERE kode = 'C1');

INSERT INTO kriteria (kode, nama, bobot, tipe)
SELECT 'C2', 'Kedisiplinan', 10.00, 'Benefit'
WHERE NOT EXISTS (SELECT 1 FROM kriteria WHERE kode = 'C2');

INSERT INTO kriteria (kode, nama, bobot, tipe)
SELECT 'C3', 'Kualitas Mengajar', 10.00, 'Benefit'
WHERE NOT EXISTS (SELECT 1 FROM kriteria WHERE kode = 'C3');

INSERT INTO kriteria (kode, nama, bobot, tipe)
SELECT 'C4', 'Penguasaan Materi', 40.00, 'Benefit'
WHERE NOT EXISTS (SELECT 1 FROM kriteria WHERE kode = 'C4');

INSERT INTO kriteria (kode, nama, bobot, tipe)
SELECT 'C5', 'Persiapan Mengajar', 8.00, 'Benefit'
WHERE NOT EXISTS (SELECT 1 FROM kriteria WHERE kode = 'C5');

INSERT INTO kriteria (kode, nama, bobot, tipe)
SELECT 'C6', 'Kemampuan Komunikasi', 8.00, 'Benefit'
WHERE NOT EXISTS (SELECT 1 FROM kriteria WHERE kode = 'C6');

INSERT INTO kriteria (kode, nama, bobot, tipe)
SELECT 'C7', 'Pengelolaan Kelas', 7.00, 'Benefit'
WHERE NOT EXISTS (SELECT 1 FROM kriteria WHERE kode = 'C7');

INSERT INTO kriteria (kode, nama, bobot, tipe)
SELECT 'C8', 'Hasil Belajar Siswa', 7.00, 'Benefit'
WHERE NOT EXISTS (SELECT 1 FROM kriteria WHERE kode = 'C8');
