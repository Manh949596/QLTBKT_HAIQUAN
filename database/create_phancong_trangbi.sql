IF OBJECT_ID('PhanCongTrangBi', 'U') IS NULL
BEGIN
    CREATE TABLE PhanCongTrangBi
    (
        phan_cong_id INT IDENTITY(1,1) PRIMARY KEY,

        trang_bi_id INT NOT NULL,
        nhan_vien_id INT NOT NULL,

        nguoi_phan_cong_id INT NOT NULL,

        nhiem_vu NVARCHAR(200),
        ngay_phan_cong DATETIME DEFAULT GETDATE(),

        trang_thai BIT DEFAULT 1,

        FOREIGN KEY (trang_bi_id)
            REFERENCES TrangBiKyThuat(trang_bi_id),

        FOREIGN KEY (nhan_vien_id)
            REFERENCES NguoiDung(user_id),

        FOREIGN KEY (nguoi_phan_cong_id)
            REFERENCES NguoiDung(user_id)
    );
END;
