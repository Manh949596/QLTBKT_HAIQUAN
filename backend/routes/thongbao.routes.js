const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

/*
Lấy thông báo theo người dùng
*/
router.get("/:userId", async (req, res) => {
  try {
    const pool = await connectDB();

    const result = await pool.request()
      .input("userId", sql.Int, req.params.userId)
      .query(`
        SELECT 
          tb.*,
          COALESCE(kh.trang_thai, khbq.trang_thai) AS trang_thai_ke_hoach
        FROM ThongBao tb
        LEFT JOIN KeHoachKyThuat kh
          ON tb.doi_tuong_loai = N'KeHoachKyThuat'
          AND tb.doi_tuong_id = kh.plan_id
        LEFT JOIN KeHoachBaoQuan khbq
          ON tb.doi_tuong_loai = N'KeHoachBaoQuan'
          AND tb.doi_tuong_id = khbq.plan_id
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
