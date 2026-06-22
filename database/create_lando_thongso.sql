IF OBJECT_ID('LanDoThongSo', 'U') IS NULL
BEGIN
    CREATE TABLE LanDoThongSo
    (
        measure_id INT IDENTITY(1,1) PRIMARY KEY,

        thong_so_id INT NOT NULL,
        nguoi_do_id INT NOT NULL,

        ngay_do DATE NOT NULL,
        gia_tri_do NVARCHAR(100) NOT NULL,

        ghi_chu NVARCHAR(MAX),
        ngay_tao DATETIME DEFAULT GETDATE(),

        FOREIGN KEY (thong_so_id)
            REFERENCES ThongSoKyThuat(thong_so_id),

        FOREIGN KEY (nguoi_do_id)
            REFERENCES NguoiDung(user_id),

        CONSTRAINT UQ_LanDoThongSo_ThongSo_NgayDo
            UNIQUE (thong_so_id, ngay_do)
    );
END;
