USE QL_TRANG_BI_KY_THUAT;
GO

IF OBJECT_ID('NhatKyMoMay', 'U') IS NULL
BEGIN
    CREATE TABLE NhatKyMoMay
    (
        operation_id INT IDENTITY(1,1) PRIMARY KEY,

        trang_bi_id INT NOT NULL,
        nguoi_thuc_hien_id INT NOT NULL,

        ngay_mo_may DATETIME NOT NULL,

        ly_do_mo_may NVARCHAR(500),
        che_do_lam_viec NVARCHAR(200),
        so_gio_hoat_dong DECIMAL(10,2),
        tinh_trang_ky_thuat NVARCHAR(200),
        hong_hoc_phat_hien NVARCHAR(MAX),
        ghi_chu NVARCHAR(MAX),

        FOREIGN KEY (trang_bi_id)
            REFERENCES TrangBiKyThuat(trang_bi_id),

        FOREIGN KEY (nguoi_thuc_hien_id)
            REFERENCES NguoiDung(user_id)
    );
END;
GO
