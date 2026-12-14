-- Data contoh SPK Pemilihan Guru Terbaik Nurul Fikri
-- Seed ini mencerminkan data master dummy awal pada aplikasi.
-- Penilaian sengaja tidak diisi karena belum ada data nilai sumber yang disetujui.
-- Tidak membuat akun admin; provision admin melalui proses backend yang aman.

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

INSERT INTO guru (kode, nama, email, status) VALUES
('GR-001', 'Umi Khasanah', 'umi.khasanah@example.test', 'Aktif'),
('GR-002', 'Siti Nurhaliza', 'siti.nurhaliza@example.test', 'Aktif'),
('GR-003', 'Budi Santoso', 'budi.santoso@example.test', 'Aktif'),
('GR-004', 'Lina Marlina', 'lina.marlina@example.test', 'Nonaktif');

INSERT INTO kriteria (kode, nama, bobot, tipe) VALUES
('C1', 'Kehadiran', 10.00, 'Benefit'),
('C2', 'Kedisiplinan', 10.00, 'Benefit'),
('C3', 'Kualitas Mengajar', 10.00, 'Benefit'),
('C4', 'Penguasaan Materi', 40.00, 'Benefit'),
('C5', 'Persiapan Mengajar', 8.00, 'Benefit'),
('C6', 'Kemampuan Komunikasi', 8.00, 'Benefit'),
('C7', 'Pengelolaan Kelas', 7.00, 'Benefit'),
('C8', 'Hasil Belajar Siswa', 7.00, 'Benefit');
