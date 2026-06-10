IF OBJECT_ID('KhoiMay', 'U') IS NULL
BEGIN
    CREATE TABLE KhoiMay
    (
        khoi_may_id INT IDENTITY(1,1) PRIMARY KEY,

        trang_bi_id INT NOT NULL,

        ten_khoi NVARCHAR(200) NOT NULL,
        ma_so NVARCHAR(100),
        don_vi_tinh NVARCHAR(100),
        so_luong INT,
        so_may NVARCHAR(100),
        nam_san_xuat INT,
        ghi_chu NVARCHAR(500),

        FOREIGN KEY (trang_bi_id)
            REFERENCES TrangBiKyThuat(trang_bi_id)
    );
END;

IF OBJECT_ID('ThongSoKyThuat', 'U') IS NULL
BEGIN
    CREATE TABLE ThongSoKyThuat
    (
        thong_so_id INT IDENTITY(1,1) PRIMARY KEY,

        trang_bi_id INT NOT NULL,

        ten_tham_so NVARCHAR(200) NOT NULL,
        don_vi_do NVARCHAR(100),
        gia_tri_tieu_chuan NVARCHAR(200),
        gioi_han_min DECIMAL(18, 4),
        gioi_han_max DECIMAL(18, 4),
        ghi_chu NVARCHAR(500),

        FOREIGN KEY (trang_bi_id)
            REFERENCES TrangBiKyThuat(trang_bi_id)
    );
END;
