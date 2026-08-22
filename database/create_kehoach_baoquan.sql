IF OBJECT_ID('KeHoachBaoQuan', 'U') IS NULL
BEGIN
    CREATE TABLE KeHoachBaoQuan
    (
        plan_id INT IDENTITY(1,1) PRIMARY KEY,
        ke_hoach_ky_thuat_id INT NULL,
        nguoi_lap_id INT NOT NULL,
        tau_id INT NOT NULL,
        nganh_id INT NOT NULL,
        ten_ke_hoach NVARCHAR(255) NOT NULL,
        dot_ke_hoach NVARCHAR(255) NULL,
        loai_ke_hoach NVARCHAR(100) NOT NULL,
        tu_ngay DATE NOT NULL,
        den_ngay DATE NOT NULL,
        trang_thai NVARCHAR(100) NOT NULL DEFAULT N'Nháp',
        ngay_tao DATETIME NOT NULL DEFAULT GETDATE(),
        nguoi_phe_duyet_id INT NULL,
        ngay_phe_duyet DATETIME NULL,
        ghi_chu NVARCHAR(MAX) NULL,

        CONSTRAINT FK_KeHoachBaoQuan_NguoiLap
            FOREIGN KEY (nguoi_lap_id) REFERENCES NguoiDung(user_id),
        CONSTRAINT FK_KeHoachBaoQuan_KeHoachKyThuat
            FOREIGN KEY (ke_hoach_ky_thuat_id) REFERENCES KeHoachKyThuat(plan_id),
        CONSTRAINT FK_KeHoachBaoQuan_Tau
            FOREIGN KEY (tau_id) REFERENCES Tau(tau_id),
        CONSTRAINT FK_KeHoachBaoQuan_Nganh
            FOREIGN KEY (nganh_id) REFERENCES Nganh(nganh_id),
        CONSTRAINT FK_KeHoachBaoQuan_NguoiPheDuyet
            FOREIGN KEY (nguoi_phe_duyet_id) REFERENCES NguoiDung(user_id)
    );
END;
GO

IF OBJECT_ID('KeHoachBaoQuanTongHop', 'U') IS NULL
BEGIN
    CREATE TABLE KeHoachBaoQuanTongHop
    (
        tong_hop_id INT IDENTITY(1,1) PRIMARY KEY,
        ke_hoach_ky_thuat_id INT NULL,
        tau_id INT NOT NULL,
        ten_ke_hoach NVARCHAR(255) NOT NULL,
        dot_ke_hoach NVARCHAR(255) NULL,
        loai_ke_hoach NVARCHAR(100) NOT NULL,
        tu_ngay DATE NOT NULL,
        den_ngay DATE NOT NULL,
        trang_thai NVARCHAR(100) NOT NULL DEFAULT N'Đã gửi Hải đội',
        thuyen_truong_id INT NULL,
        ngay_gui DATETIME NOT NULL DEFAULT GETDATE(),
        nguoi_phe_duyet_id INT NULL,
        ngay_phe_duyet DATETIME NULL,
        ghi_chu NVARCHAR(MAX) NULL,

        CONSTRAINT FK_KeHoachBaoQuanTongHop_Tau
            FOREIGN KEY (tau_id) REFERENCES Tau(tau_id),
        CONSTRAINT FK_KeHoachBaoQuanTongHop_ThuyenTruong
            FOREIGN KEY (thuyen_truong_id) REFERENCES NguoiDung(user_id),
        CONSTRAINT FK_KeHoachBaoQuanTongHop_NguoiPheDuyet
            FOREIGN KEY (nguoi_phe_duyet_id) REFERENCES NguoiDung(user_id)
    );
END;
GO

IF COL_LENGTH('KeHoachBaoQuan', 'ke_hoach_ky_thuat_id') IS NULL
BEGIN
    ALTER TABLE KeHoachBaoQuan
    ADD ke_hoach_ky_thuat_id INT NULL;
END;
GO

IF COL_LENGTH('KeHoachBaoQuanTongHop', 'ke_hoach_ky_thuat_id') IS NULL
BEGIN
    ALTER TABLE KeHoachBaoQuanTongHop
    ADD ke_hoach_ky_thuat_id INT NULL;
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_KeHoachBaoQuan_KeHoachKyThuat'
)
BEGIN
    ALTER TABLE KeHoachBaoQuan
    ADD CONSTRAINT FK_KeHoachBaoQuan_KeHoachKyThuat
        FOREIGN KEY (ke_hoach_ky_thuat_id) REFERENCES KeHoachKyThuat(plan_id);
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_KeHoachBaoQuanTongHop_KeHoachKyThuat'
)
BEGIN
    ALTER TABLE KeHoachBaoQuanTongHop
    ADD CONSTRAINT FK_KeHoachBaoQuanTongHop_KeHoachKyThuat
        FOREIGN KEY (ke_hoach_ky_thuat_id) REFERENCES KeHoachKyThuat(plan_id);
END;
GO

IF COL_LENGTH('KeHoachBaoQuan', 'tong_hop_id') IS NULL
BEGIN
    ALTER TABLE KeHoachBaoQuan
    ADD tong_hop_id INT NULL;
END;
GO

IF COL_LENGTH('KeHoachBaoQuan', 'dot_ke_hoach') IS NULL
BEGIN
    ALTER TABLE KeHoachBaoQuan
    ADD dot_ke_hoach NVARCHAR(255) NULL;
END;
GO

IF COL_LENGTH('KeHoachBaoQuanTongHop', 'dot_ke_hoach') IS NULL
BEGIN
    ALTER TABLE KeHoachBaoQuanTongHop
    ADD dot_ke_hoach NVARCHAR(255) NULL;
END;
GO

UPDATE KeHoachBaoQuan
SET dot_ke_hoach = ten_ke_hoach
WHERE dot_ke_hoach IS NULL OR LTRIM(RTRIM(dot_ke_hoach)) = '';
GO

UPDATE KeHoachBaoQuanTongHop
SET dot_ke_hoach = ten_ke_hoach
WHERE dot_ke_hoach IS NULL OR LTRIM(RTRIM(dot_ke_hoach)) = '';
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = 'FK_KeHoachBaoQuan_TongHop'
)
BEGIN
    ALTER TABLE KeHoachBaoQuan
    ADD CONSTRAINT FK_KeHoachBaoQuan_TongHop
        FOREIGN KEY (tong_hop_id) REFERENCES KeHoachBaoQuanTongHop(tong_hop_id);
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'UX_KeHoachBaoQuan_Nguon_Tau_Nganh'
      AND object_id = OBJECT_ID('KeHoachBaoQuan')
)
BEGIN
    CREATE UNIQUE INDEX UX_KeHoachBaoQuan_Nguon_Tau_Nganh
    ON KeHoachBaoQuan(ke_hoach_ky_thuat_id, tau_id, nganh_id)
    WHERE ke_hoach_ky_thuat_id IS NOT NULL;
END;
GO

IF OBJECT_ID('ChiTietKeHoachBaoQuan', 'U') IS NULL
BEGIN
    CREATE TABLE ChiTietKeHoachBaoQuan
    (
        detail_id INT IDENTITY(1,1) PRIMARY KEY,
        plan_id INT NOT NULL,
        trang_bi_id INT NOT NULL,
        stt INT NOT NULL,
        noi_dung_cong_viec NVARCHAR(MAX) NOT NULL,
        phuong_phap_thuc_hien NVARCHAR(MAX) NULL,
        du_tinh_so_nguoi INT NULL,
        du_tinh_thoi_gian NVARCHAR(100) NULL,
        thuc_te_so_nguoi INT NULL,
        thuc_te_thoi_gian NVARCHAR(100) NULL,
        ket_qua NVARCHAR(MAX) NULL,
        ghi_chu NVARCHAR(MAX) NULL,

        CONSTRAINT FK_ChiTietKeHoachBaoQuan_KeHoach
            FOREIGN KEY (plan_id) REFERENCES KeHoachBaoQuan(plan_id)
            ON DELETE CASCADE,
        CONSTRAINT FK_ChiTietKeHoachBaoQuan_TrangBi
            FOREIGN KEY (trang_bi_id) REFERENCES TrangBiKyThuat(trang_bi_id)
    );
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'IX_KeHoachBaoQuan_Tau_Nganh_TrangThai'
      AND object_id = OBJECT_ID('KeHoachBaoQuan')
)
BEGIN
    CREATE INDEX IX_KeHoachBaoQuan_Tau_Nganh_TrangThai
    ON KeHoachBaoQuan(tau_id, nganh_id, trang_thai);
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'IX_KeHoachBaoQuan_TongHop'
      AND object_id = OBJECT_ID('KeHoachBaoQuan')
)
BEGIN
    CREATE INDEX IX_KeHoachBaoQuan_TongHop
    ON KeHoachBaoQuan(tong_hop_id);
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'IX_ChiTietKeHoachBaoQuan_Plan'
      AND object_id = OBJECT_ID('ChiTietKeHoachBaoQuan')
)
BEGIN
    CREATE INDEX IX_ChiTietKeHoachBaoQuan_Plan
    ON ChiTietKeHoachBaoQuan(plan_id, stt);
END;
GO
