IF OBJECT_ID('PhieuCongNgheBaoQuan', 'U') IS NULL
BEGIN
    CREATE TABLE PhieuCongNgheBaoQuan
    (
        phieu_id INT IDENTITY(1,1) PRIMARY KEY,
        trang_bi_id INT NOT NULL,
        chu_ky NVARCHAR(20) NOT NULL,
        so_phieu NVARCHAR(50) NOT NULL,
        ten_phieu NVARCHAR(255) NOT NULL,
        ghi_chu NVARCHAR(MAX) NULL,
        ngay_tao DATETIME NOT NULL DEFAULT GETDATE(),

        CONSTRAINT FK_PhieuCongNgheBaoQuan_TrangBi
            FOREIGN KEY (trang_bi_id) REFERENCES TrangBiKyThuat(trang_bi_id),
        CONSTRAINT UQ_PhieuCongNgheBaoQuan_TrangBi_ChuKy
            UNIQUE (trang_bi_id, chu_ky),
        CONSTRAINT CK_PhieuCongNgheBaoQuan_ChuKy
            CHECK (chu_ky IN (N'Tuần', N'Tháng', N'Quý'))
    );
END;
GO

IF OBJECT_ID('ChiTietPhieuCongNgheBaoQuan', 'U') IS NULL
BEGIN
    CREATE TABLE ChiTietPhieuCongNgheBaoQuan
    (
        mau_detail_id INT IDENTITY(1,1) PRIMARY KEY,
        phieu_id INT NOT NULL,
        stt NVARCHAR(20) NOT NULL,
        is_nhom BIT NOT NULL DEFAULT 0,
        nhom_cong_viec NVARCHAR(255) NULL,
        noi_dung_va_phuong_phap NVARCHAR(MAX) NOT NULL,
        du_tinh_so_nguoi INT NULL,
        du_tinh_thoi_gian NVARCHAR(100) NULL,
        bao_dam NVARCHAR(MAX) NULL,
        phuong_tien_dung_cu NVARCHAR(MAX) NULL,
        vat_tu NVARCHAR(MAX) NULL,
        tckt NVARCHAR(MAX) NULL,
        ket_qua NVARCHAR(MAX) NULL,
        ghi_chu NVARCHAR(MAX) NULL,

        CONSTRAINT FK_ChiTietPhieuCongNgheBaoQuan_Phieu
            FOREIGN KEY (phieu_id) REFERENCES PhieuCongNgheBaoQuan(phieu_id)
            ON DELETE CASCADE
    );
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'IX_PhieuCongNgheBaoQuan_TrangBi_ChuKy'
      AND object_id = OBJECT_ID('PhieuCongNgheBaoQuan')
)
BEGIN
    CREATE INDEX IX_PhieuCongNgheBaoQuan_TrangBi_ChuKy
    ON PhieuCongNgheBaoQuan(trang_bi_id, chu_ky);
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'IX_ChiTietPhieuCongNgheBaoQuan_Phieu'
      AND object_id = OBJECT_ID('ChiTietPhieuCongNgheBaoQuan')
)
BEGIN
    CREATE INDEX IX_ChiTietPhieuCongNgheBaoQuan_Phieu
    ON ChiTietPhieuCongNgheBaoQuan(phieu_id, mau_detail_id);
END;
GO

IF COL_LENGTH('ChiTietPhieuCongNgheBaoQuan', 'phuong_tien_dung_cu') IS NULL
BEGIN
    ALTER TABLE ChiTietPhieuCongNgheBaoQuan
    ADD phuong_tien_dung_cu NVARCHAR(MAX) NULL;
END;
GO

IF COL_LENGTH('ChiTietPhieuCongNgheBaoQuan', 'vat_tu') IS NULL
BEGIN
    ALTER TABLE ChiTietPhieuCongNgheBaoQuan
    ADD vat_tu NVARCHAR(MAX) NULL;
END;
GO

IF COL_LENGTH('ChiTietPhieuCongNgheBaoQuan', 'ket_qua') IS NULL
BEGIN
    ALTER TABLE ChiTietPhieuCongNgheBaoQuan
    ADD ket_qua NVARCHAR(MAX) NULL;
END;
GO