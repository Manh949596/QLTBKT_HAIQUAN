async function ensureInventoryTables(pool) {
  await pool.request().query(`
    IF OBJECT_ID('DotKiemKe', 'U') IS NULL
    BEGIN
      CREATE TABLE DotKiemKe
      (
        dot_kiem_ke_id INT IDENTITY(1,1) PRIMARY KEY,
        ma_dot NVARCHAR(50) NOT NULL UNIQUE,
        ten_dot NVARCHAR(255) NOT NULL,
        lu_doan_id INT NULL,
        hai_doi_id INT NULL,
        tau_id INT NULL,
        nganh_id INT NULL,
        tu_ngay DATE NOT NULL,
        den_ngay DATE NOT NULL,
        trang_thai NVARCHAR(30) NOT NULL DEFAULT N'Nháp',
        nguoi_tao_id INT NOT NULL,
        ngay_tao DATETIME NOT NULL DEFAULT GETDATE(),
        nguoi_chot_id INT NULL,
        thoi_diem_chot DATETIME NULL,
        ghi_chu NVARCHAR(MAX) NULL,
        CONSTRAINT CK_DotKiemKe_ThoiGian CHECK (tu_ngay <= den_ngay),
        CONSTRAINT CK_DotKiemKe_TrangThai CHECK (trang_thai IN (N'Nháp', N'Đang kiểm kê', N'Đã chốt')),
        CONSTRAINT FK_DotKiemKe_LuDoan FOREIGN KEY (lu_doan_id) REFERENCES LuDoan(lu_doan_id),
        CONSTRAINT FK_DotKiemKe_HaiDoi FOREIGN KEY (hai_doi_id) REFERENCES HaiDoi(hai_doi_id),
        CONSTRAINT FK_DotKiemKe_Tau FOREIGN KEY (tau_id) REFERENCES Tau(tau_id),
        CONSTRAINT FK_DotKiemKe_Nganh FOREIGN KEY (nganh_id) REFERENCES Nganh(nganh_id),
        CONSTRAINT FK_DotKiemKe_NguoiTao FOREIGN KEY (nguoi_tao_id) REFERENCES NguoiDung(user_id),
        CONSTRAINT FK_DotKiemKe_NguoiChot FOREIGN KEY (nguoi_chot_id) REFERENCES NguoiDung(user_id)
      );
    END;

    IF OBJECT_ID('ChiTietKiemKe', 'U') IS NULL
    BEGIN
      CREATE TABLE ChiTietKiemKe
      (
        chi_tiet_kiem_ke_id INT IDENTITY(1,1) PRIMARY KEY,
        dot_kiem_ke_id INT NOT NULL,
        trang_bi_id INT NOT NULL,
        don_vi_tinh NVARCHAR(50) NOT NULL DEFAULT N'Hệ thống',
        so_luong_so_sach INT NOT NULL DEFAULT 0,
        so_luong_thuc_te INT NOT NULL DEFAULT 0,
        cap_1 INT NOT NULL DEFAULT 0,
        cap_2 INT NOT NULL DEFAULT 0,
        cap_3 INT NOT NULL DEFAULT 0,
        cap_4 INT NOT NULL DEFAULT 0,
        cap_5 INT NOT NULL DEFAULT 0,
        thua AS (
          CASE
            WHEN so_luong_thuc_te > so_luong_so_sach
            THEN so_luong_thuc_te - so_luong_so_sach
            ELSE 0
          END
        ) PERSISTED,
        thieu AS (
          CASE
            WHEN so_luong_so_sach > so_luong_thuc_te
            THEN so_luong_so_sach - so_luong_thuc_te
            ELSE 0
          END
        ) PERSISTED,
        thuyet_minh NVARCHAR(MAX) NULL,
        nguoi_kiem_ke_id INT NOT NULL,
        thoi_diem_kiem_ke DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT UQ_ChiTietKiemKe_Dot_TrangBi UNIQUE (dot_kiem_ke_id, trang_bi_id),
        CONSTRAINT CK_ChiTietKiemKe_SoLuong CHECK (
          so_luong_so_sach >= 0
          AND so_luong_thuc_te >= 0
          AND cap_1 >= 0
          AND cap_2 >= 0
          AND cap_3 >= 0
          AND cap_4 >= 0
          AND cap_5 >= 0
        ),
        CONSTRAINT FK_ChiTietKiemKe_Dot FOREIGN KEY (dot_kiem_ke_id) REFERENCES DotKiemKe(dot_kiem_ke_id),
        CONSTRAINT FK_ChiTietKiemKe_TrangBi FOREIGN KEY (trang_bi_id) REFERENCES TrangBiKyThuat(trang_bi_id),
        CONSTRAINT FK_ChiTietKiemKe_Nguoi FOREIGN KEY (nguoi_kiem_ke_id) REFERENCES NguoiDung(user_id)
      );
    END;

    IF NOT EXISTS (
      SELECT 1 FROM sys.indexes
      WHERE name = 'IX_DotKiemKe_PhamVi_TrangThai'
        AND object_id = OBJECT_ID('DotKiemKe')
    )
    BEGIN
      CREATE INDEX IX_DotKiemKe_PhamVi_TrangThai
      ON DotKiemKe(hai_doi_id, tau_id, nganh_id, trang_thai, thoi_diem_chot);
    END;
  `);
}

module.exports = { ensureInventoryTables };
