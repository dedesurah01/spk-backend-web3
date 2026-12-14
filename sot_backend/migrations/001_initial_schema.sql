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
