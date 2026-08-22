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
        han_hoan_thanh DATE NULL,
        trang_thai NVARCHAR(30) NOT NULL DEFAULT N'Nháp',
        nguoi_tao_id INT NOT NULL,
        ngay_tao DATETIME NOT NULL DEFAULT GETDATE(),
        nguoi_chot_id INT NULL,
        thoi_diem_chot DATETIME NULL,
        ghi_chu NVARCHAR(MAX) NULL,
        CONSTRAINT CK_DotKiemKe_ThoiGian CHECK (tu_ngay <= den_ngay),
        CONSTRAINT CK_DotKiemKe_HanHoanThanh CHECK (
          han_hoan_thanh IS NULL OR han_hoan_thanh >= den_ngay
        ),
        CONSTRAINT CK_DotKiemKe_TrangThai CHECK (trang_thai IN (N'Nháp', N'Đang kiểm kê', N'Đã chốt')),
        CONSTRAINT FK_DotKiemKe_LuDoan FOREIGN KEY (lu_doan_id) REFERENCES LuDoan(lu_doan_id),
        CONSTRAINT FK_DotKiemKe_HaiDoi FOREIGN KEY (hai_doi_id) REFERENCES HaiDoi(hai_doi_id),
        CONSTRAINT FK_DotKiemKe_Tau FOREIGN KEY (tau_id) REFERENCES Tau(tau_id),
        CONSTRAINT FK_DotKiemKe_Nganh FOREIGN KEY (nganh_id) REFERENCES Nganh(nganh_id),
        CONSTRAINT FK_DotKiemKe_NguoiTao FOREIGN KEY (nguoi_tao_id) REFERENCES NguoiDung(user_id),
        CONSTRAINT FK_DotKiemKe_NguoiChot FOREIGN KEY (nguoi_chot_id) REFERENCES NguoiDung(user_id)
      );
    END;

    IF OBJECT_ID('DotKiemKe', 'U') IS NOT NULL
      AND COL_LENGTH('DotKiemKe', 'han_hoan_thanh') IS NULL
    BEGIN
      EXEC(N'ALTER TABLE DotKiemKe ADD han_hoan_thanh DATE NULL');
    END;

    IF OBJECT_ID('DotKiemKe', 'U') IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM sys.check_constraints
        WHERE name = 'CK_DotKiemKe_HanHoanThanh'
          AND parent_object_id = OBJECT_ID('DotKiemKe')
      )
    BEGIN
      EXEC(N'ALTER TABLE DotKiemKe
        ADD CONSTRAINT CK_DotKiemKe_HanHoanThanh
        CHECK (han_hoan_thanh IS NULL OR han_hoan_thanh >= den_ngay)');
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
        cap_trang_bi TINYINT NULL,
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
        CONSTRAINT CK_ChiTietKiemKe_CapTrangBi CHECK (
          cap_trang_bi IS NULL OR cap_trang_bi BETWEEN 1 AND 5
        ),
        CONSTRAINT FK_ChiTietKiemKe_Dot FOREIGN KEY (dot_kiem_ke_id) REFERENCES DotKiemKe(dot_kiem_ke_id),
        CONSTRAINT FK_ChiTietKiemKe_TrangBi FOREIGN KEY (trang_bi_id) REFERENCES TrangBiKyThuat(trang_bi_id),
        CONSTRAINT FK_ChiTietKiemKe_Nguoi FOREIGN KEY (nguoi_kiem_ke_id) REFERENCES NguoiDung(user_id)
      );
    END;

    IF OBJECT_ID('ChiTietKiemKe', 'U') IS NOT NULL
      AND COL_LENGTH('ChiTietKiemKe', 'cap_trang_bi') IS NULL
    BEGIN
      EXEC(N'ALTER TABLE ChiTietKiemKe ADD cap_trang_bi TINYINT NULL');
    END;

    IF OBJECT_ID('ChiTietKiemKe', 'U') IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM sys.check_constraints
        WHERE name = 'CK_ChiTietKiemKe_CapTrangBi'
          AND parent_object_id = OBJECT_ID('ChiTietKiemKe')
      )
    BEGIN
      EXEC(N'ALTER TABLE ChiTietKiemKe
        ADD CONSTRAINT CK_ChiTietKiemKe_CapTrangBi
        CHECK (cap_trang_bi IS NULL OR cap_trang_bi BETWEEN 1 AND 5)');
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

    IF OBJECT_ID('KiemKePhanCong', 'U') IS NULL
    BEGIN
      CREATE TABLE KiemKePhanCong
      (
        kiem_ke_phan_cong_id INT IDENTITY(1,1) PRIMARY KEY,
        dot_kiem_ke_id INT NOT NULL,
        trang_bi_id INT NOT NULL,
        nhan_vien_id INT NOT NULL,
        ngay_chot_phan_cong DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT UQ_KiemKePhanCong_Dot_TrangBi
          UNIQUE (dot_kiem_ke_id, trang_bi_id),
        CONSTRAINT FK_KiemKePhanCong_Dot
          FOREIGN KEY (dot_kiem_ke_id) REFERENCES DotKiemKe(dot_kiem_ke_id),
        CONSTRAINT FK_KiemKePhanCong_TrangBi
          FOREIGN KEY (trang_bi_id) REFERENCES TrangBiKyThuat(trang_bi_id),
        CONSTRAINT FK_KiemKePhanCong_NhanVien
          FOREIGN KEY (nhan_vien_id) REFERENCES NguoiDung(user_id)
      );
    END;

    IF OBJECT_ID('KiemKeGuiCap', 'U') IS NULL
    BEGIN
      CREATE TABLE KiemKeGuiCap
      (
        kiem_ke_gui_cap_id INT IDENTITY(1,1) PRIMARY KEY,
        dot_kiem_ke_id INT NOT NULL,
        cap_gui NVARCHAR(30) NOT NULL,
        ma_doi_tuong NVARCHAR(80) NOT NULL,
        nguoi_gui_id INT NOT NULL,
        hai_doi_id INT NULL,
        tau_id INT NULL,
        nganh_id INT NULL,
        ngay_gui DATETIME NOT NULL DEFAULT GETDATE(),
        ghi_chu NVARCHAR(MAX) NULL,
        CONSTRAINT UQ_KiemKeGuiCap_Dot_Cap_DoiTuong
          UNIQUE (dot_kiem_ke_id, cap_gui, ma_doi_tuong),
        CONSTRAINT CK_KiemKeGuiCap_Cap
          CHECK (cap_gui IN (N'Kỹ thuật viên', N'Ngành', N'Tàu', N'Hải đội')),
        CONSTRAINT FK_KiemKeGuiCap_Dot
          FOREIGN KEY (dot_kiem_ke_id) REFERENCES DotKiemKe(dot_kiem_ke_id),
        CONSTRAINT FK_KiemKeGuiCap_NguoiGui
          FOREIGN KEY (nguoi_gui_id) REFERENCES NguoiDung(user_id),
        CONSTRAINT FK_KiemKeGuiCap_HaiDoi
          FOREIGN KEY (hai_doi_id) REFERENCES HaiDoi(hai_doi_id),
        CONSTRAINT FK_KiemKeGuiCap_Tau
          FOREIGN KEY (tau_id) REFERENCES Tau(tau_id),
        CONSTRAINT FK_KiemKeGuiCap_Nganh
          FOREIGN KEY (nganh_id) REFERENCES Nganh(nganh_id)
      );
    END;

    IF NOT EXISTS (
      SELECT 1 FROM sys.indexes
      WHERE name = 'IX_KiemKePhanCong_Dot_NhanVien'
        AND object_id = OBJECT_ID('KiemKePhanCong')
    )
    BEGIN
      CREATE INDEX IX_KiemKePhanCong_Dot_NhanVien
      ON KiemKePhanCong(dot_kiem_ke_id, nhan_vien_id);
    END;

    IF NOT EXISTS (
      SELECT 1 FROM sys.indexes
      WHERE name = 'IX_KiemKeGuiCap_Dot_Cap'
        AND object_id = OBJECT_ID('KiemKeGuiCap')
    )
    BEGIN
      CREATE INDEX IX_KiemKeGuiCap_Dot_Cap
      ON KiemKeGuiCap(dot_kiem_ke_id, cap_gui);
    END;

    ;WITH PhanCongMoiNhat AS
    (
      SELECT
        dk.dot_kiem_ke_id,
        pc.trang_bi_id,
        pc.nhan_vien_id,
        ROW_NUMBER() OVER
        (
          PARTITION BY dk.dot_kiem_ke_id, pc.trang_bi_id
          ORDER BY pc.phan_cong_id DESC
        ) AS thu_tu
      FROM DotKiemKe dk
      INNER JOIN TrangBiKyThuat tb
        ON (dk.nganh_id IS NULL OR tb.nganh_id = dk.nganh_id)
       AND (dk.tau_id IS NULL OR tb.tau_id = dk.tau_id)
      INNER JOIN Tau t
        ON t.tau_id = tb.tau_id
       AND (dk.hai_doi_id IS NULL OR t.hai_doi_id = dk.hai_doi_id)
      INNER JOIN PhanCongTrangBi pc
        ON pc.trang_bi_id = tb.trang_bi_id
       AND pc.trang_thai = 1
      WHERE dk.trang_thai <> N'Nháp'
    )
    INSERT INTO KiemKePhanCong
    (
      dot_kiem_ke_id,
      trang_bi_id,
      nhan_vien_id
    )
    SELECT
      pcmn.dot_kiem_ke_id,
      pcmn.trang_bi_id,
      pcmn.nhan_vien_id
    FROM PhanCongMoiNhat pcmn
    WHERE pcmn.thu_tu = 1
      AND NOT EXISTS
      (
        SELECT 1
        FROM KiemKePhanCong kkpc
        WHERE kkpc.dot_kiem_ke_id = pcmn.dot_kiem_ke_id
          AND kkpc.trang_bi_id = pcmn.trang_bi_id
      );
  `);
}

module.exports = { ensureInventoryTables };
