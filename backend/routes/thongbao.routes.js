const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

/*
Lấy thông báo theo người dùng
*/
router.get("/:userId", async (req, res) => {
  try {
    const pool = await connectDB();
    await pool.request().query(`
      IF OBJECT_ID('KeHoachBaoQuanTongHop', 'U') IS NULL
      BEGIN
        CREATE TABLE KeHoachBaoQuanTongHop
        (
          tong_hop_id INT IDENTITY(1,1) PRIMARY KEY,
          tau_id INT NOT NULL,
          ten_ke_hoach NVARCHAR(255) NOT NULL,
          loai_ke_hoach NVARCHAR(100) NOT NULL,
          tu_ngay DATE NOT NULL,
          den_ngay DATE NOT NULL,
          trang_thai NVARCHAR(100) NOT NULL,
          thuyen_truong_id INT NULL,
          ngay_gui DATETIME NOT NULL DEFAULT GETDATE(),
          nguoi_phe_duyet_id INT NULL,
          ngay_phe_duyet DATETIME NULL,
          ghi_chu NVARCHAR(MAX) NULL
        );
      END;

      IF OBJECT_ID('DeNghiSuaChua', 'U') IS NULL
      BEGIN
        CREATE TABLE DeNghiSuaChua
        (
          request_id INT IDENTITY(1,1) PRIMARY KEY,
          nguoi_de_nghi_id INT NOT NULL,
          tau_id INT NOT NULL,
          hai_doi_id INT NULL,
          nganh_id INT NULL,
          tieu_de NVARCHAR(255) NOT NULL,
          dia_diem NVARCHAR(100) NULL,
          ngay_de_nghi DATETIME NOT NULL DEFAULT GETDATE(),
          trang_thai NVARCHAR(100) NOT NULL,
          thuyen_truong_id INT NULL,
          ngay_thuyen_truong_duyet DATETIME NULL,
          hai_doi_phe_duyet_id INT NULL,
          ngay_hai_doi_duyet DATETIME NULL,
          lu_doan_phe_duyet_id INT NULL,
          ngay_lu_doan_duyet DATETIME NULL,
          nguoi_tu_choi_id INT NULL,
          ngay_tu_choi DATETIME NULL,
          ly_do_tu_choi NVARCHAR(MAX) NULL,
          ghi_chu NVARCHAR(MAX) NULL
        );
      END;
    `);

    const result = await pool.request()
      .input("userId", sql.Int, req.params.userId)
      .query(`
        SELECT 
          tb.*,
          COALESCE(kh.trang_thai, khbq.trang_thai, khbqth.trang_thai, dnsc.trang_thai) AS trang_thai_ke_hoach
        FROM ThongBao tb
        LEFT JOIN KeHoachKyThuat kh
          ON tb.doi_tuong_loai = N'KeHoachKyThuat'
          AND tb.doi_tuong_id = kh.plan_id
        LEFT JOIN KeHoachBaoQuan khbq
          ON tb.doi_tuong_loai = N'KeHoachBaoQuan'
          AND tb.doi_tuong_id = khbq.plan_id
        LEFT JOIN KeHoachBaoQuanTongHop khbqth
          ON tb.doi_tuong_loai = N'KeHoachBaoQuanTongHop'
          AND tb.doi_tuong_id = khbqth.tong_hop_id
        LEFT JOIN DeNghiSuaChua dnsc
          ON tb.doi_tuong_loai = N'DeNghiSuaChua'
          AND tb.doi_tuong_id = dnsc.request_id
        WHERE tb.nguoi_nhan_id = @userId
        ORDER BY tb.thong_bao_id DESC
      `);

    res.json(result.recordset);

  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
Đánh dấu đã xem
*/
router.put("/daxem/:id", async (req, res) => {
  try {

    const pool = await connectDB();

    await pool.request()
      .input("id", sql.Int, req.params.id)
      .query(`
        UPDATE ThongBao
        SET da_xem = 1
        WHERE thong_bao_id = @id
      `);

    res.json({
      success: true
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

module.exports = router;
