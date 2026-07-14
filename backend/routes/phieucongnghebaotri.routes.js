const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

const VALID_CYCLES = new Set(["Tuần", "Tháng", "Quý"]);

const validateCycle = (chuKy) => VALID_CYCLES.has(String(chuKy || "").trim());

const selectPhieuSql = `
  SELECT
    p.phieu_id,
    p.trang_bi_id,
    p.chu_ky,
    p.so_phieu,
    p.ten_phieu,
    p.ghi_chu,
    p.ngay_tao,
    tb.ma_trang_bi,
    tb.ten_trang_bi,
    tb.nganh_id,
    tb.tau_id,
    n.ten_nganh,
    t.ten_tau
  FROM PhieuCongNgheBaoQuan p
  LEFT JOIN TrangBiKyThuat tb ON p.trang_bi_id = tb.trang_bi_id
  LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
  LEFT JOIN Tau t ON tb.tau_id = t.tau_id
`;

async function getDetails(pool, phieuId) {
  const result = await pool.request()
    .input("phieu_id", sql.Int, phieuId)
    .query(`
      SELECT
        mau_detail_id,
        phieu_id,
        stt,
        is_nhom,
        nhom_cong_viec,
        noi_dung_va_phuong_phap,
        du_tinh_so_nguoi,
        du_tinh_thoi_gian,
        bao_dam,
        phuong_tien_dung_cu,
        vat_tu,
        tckt,
        ket_qua,
        ghi_chu
      FROM ChiTietPhieuCongNgheBaoQuan
      WHERE phieu_id = @phieu_id
      ORDER BY mau_detail_id ASC
    `);

  return result.recordset;
}

router.get("/", async (req, res) => {
  try {
    const { trang_bi_id, chu_ky, nganh_id } = req.query;
    const pool = await connectDB();
    const request = pool.request();
    const where = [];

    if (trang_bi_id) {
      request.input("trang_bi_id", sql.Int, Number(trang_bi_id));
      where.push("p.trang_bi_id = @trang_bi_id");
    }

    if (chu_ky) {
      request.input("chu_ky", sql.NVarChar, chu_ky);
      where.push("p.chu_ky = @chu_ky");
    }

    if (nganh_id) {
      request.input("nganh_id", sql.Int, Number(nganh_id));
      where.push("tb.nganh_id = @nganh_id");
    }

    const result = await request.query(`
      ${selectPhieuSql}
      ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY p.trang_bi_id, p.chu_ky, p.phieu_id DESC
    `);

    if (trang_bi_id && chu_ky) {
      const phieu = result.recordset[0] || null;

      if (!phieu) {
        return res.json(null);
      }

      const chi_tiet = await getDetails(pool, phieu.phieu_id);
      return res.json({ ...phieu, chi_tiet });
    }

    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/chitiet/:detailId", async (req, res) => {
  try {
    const { detailId } = req.params;
    const {
      stt,
      is_nhom,
      nhom_cong_viec,
      noi_dung_va_phuong_phap,
      du_tinh_so_nguoi,
      du_tinh_thoi_gian,
      bao_dam,
      phuong_tien_dung_cu,
      vat_tu,
      tckt,
      ket_qua,
      ghi_chu
    } = req.body;

    const pool = await connectDB();
    const result = await pool.request()
      .input("mau_detail_id", sql.Int, detailId)
      .input("stt", sql.NVarChar, String(stt || ""))
      .input("is_nhom", sql.Bit, is_nhom ? 1 : 0)
      .input("nhom_cong_viec", sql.NVarChar, nhom_cong_viec || "")
      .input("noi_dung_va_phuong_phap", sql.NVarChar, noi_dung_va_phuong_phap || "")
      .input("du_tinh_so_nguoi", sql.Int, du_tinh_so_nguoi || null)
      .input("du_tinh_thoi_gian", sql.NVarChar, du_tinh_thoi_gian || "")
      .input("bao_dam", sql.NVarChar, bao_dam || "")
      .input("phuong_tien_dung_cu", sql.NVarChar, phuong_tien_dung_cu || "")
      .input("vat_tu", sql.NVarChar, vat_tu || "")
      .input("tckt", sql.NVarChar, tckt || "")
      .input("ket_qua", sql.NVarChar, ket_qua || "")
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        UPDATE ChiTietPhieuCongNgheBaoQuan
        SET
          stt = @stt,
          is_nhom = @is_nhom,
          nhom_cong_viec = @nhom_cong_viec,
          noi_dung_va_phuong_phap = @noi_dung_va_phuong_phap,
          du_tinh_so_nguoi = @du_tinh_so_nguoi,
          du_tinh_thoi_gian = @du_tinh_thoi_gian,
          bao_dam = @bao_dam,
          phuong_tien_dung_cu = @phuong_tien_dung_cu,
          vat_tu = @vat_tu,
          tckt = @tckt,
          ket_qua = @ket_qua,
          ghi_chu = @ghi_chu
        WHERE mau_detail_id = @mau_detail_id
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy dòng phiếu công nghệ"
      });
    }

    res.json({
      success: true,
      message: "Cập nhật dòng phiếu công nghệ thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.delete("/chitiet/:detailId", async (req, res) => {
  try {
    const { detailId } = req.params;
    const pool = await connectDB();

    const result = await pool.request()
      .input("mau_detail_id", sql.Int, detailId)
      .query(`
        DELETE FROM ChiTietPhieuCongNgheBaoQuan
        WHERE mau_detail_id = @mau_detail_id
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy dòng phiếu công nghệ"
      });
    }

    res.json({
      success: true,
      message: "Xóa dòng phiếu công nghệ thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});


router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await connectDB();

    const result = await pool.request()
      .input("phieu_id", sql.Int, id)
      .query(`
        ${selectPhieuSql}
        WHERE p.phieu_id = @phieu_id
      `);

    const phieu = result.recordset[0];

    if (!phieu) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy phiếu công nghệ"
      });
    }

    const chi_tiet = await getDetails(pool, id);
    res.json({ ...phieu, chi_tiet });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.post("/", async (req, res) => {
  try {
    const { trang_bi_id, chu_ky, so_phieu, ten_phieu, ghi_chu } = req.body;

    if (!trang_bi_id || !validateCycle(chu_ky) || !so_phieu || !ten_phieu) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng nhập trang bị, chu kỳ, số phiếu và tên phiếu"
      });
    }

    const pool = await connectDB();

    const result = await pool.request()
      .input("trang_bi_id", sql.Int, trang_bi_id)
      .input("chu_ky", sql.NVarChar, chu_ky)
      .input("so_phieu", sql.NVarChar, so_phieu)
      .input("ten_phieu", sql.NVarChar, ten_phieu)
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        INSERT INTO PhieuCongNgheBaoQuan
        (
          trang_bi_id,
          chu_ky,
          so_phieu,
          ten_phieu,
          ghi_chu
        )
        OUTPUT INSERTED.phieu_id
        VALUES
        (
          @trang_bi_id,
          @chu_ky,
          @so_phieu,
          @ten_phieu,
          @ghi_chu
        )
      `);

    res.json({
      success: true,
      message: "Tạo phiếu công nghệ thành công",
      phieu_id: result.recordset[0]?.phieu_id
    });
  } catch (err) {
    const isUniqueError = String(err.message || "").includes("UQ_PhieuCongNgheBaoQuan_TrangBi_ChuKy");

    res.status(isUniqueError ? 409 : 500).json({
      success: false,
      error: isUniqueError
        ? "Trang bị này đã có phiếu công nghệ cho chu kỳ đã chọn"
        : err.message
    });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { chu_ky, so_phieu, ten_phieu, ghi_chu } = req.body;

    if (!validateCycle(chu_ky) || !so_phieu || !ten_phieu) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng nhập chu kỳ, số phiếu và tên phiếu"
      });
    }

    const pool = await connectDB();
    const result = await pool.request()
      .input("phieu_id", sql.Int, id)
      .input("chu_ky", sql.NVarChar, chu_ky)
      .input("so_phieu", sql.NVarChar, so_phieu)
      .input("ten_phieu", sql.NVarChar, ten_phieu)
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        UPDATE PhieuCongNgheBaoQuan
        SET
          chu_ky = @chu_ky,
          so_phieu = @so_phieu,
          ten_phieu = @ten_phieu,
          ghi_chu = @ghi_chu
        WHERE phieu_id = @phieu_id
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy phiếu công nghệ"
      });
    }

    res.json({
      success: true,
      message: "Cập nhật phiếu công nghệ thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await connectDB();

    const result = await pool.request()
      .input("phieu_id", sql.Int, id)
      .query(`
        DELETE FROM PhieuCongNgheBaoQuan
        WHERE phieu_id = @phieu_id
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy phiếu công nghệ"
      });
    }

    res.json({
      success: true,
      message: "Xóa phiếu công nghệ thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.post("/:id/chitiet", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      stt,
      is_nhom,
      nhom_cong_viec,
      noi_dung_va_phuong_phap,
      du_tinh_so_nguoi,
      du_tinh_thoi_gian,
      bao_dam,
      phuong_tien_dung_cu,
      vat_tu,
      tckt,
      ket_qua,
      ghi_chu
    } = req.body;

    if (!stt || !noi_dung_va_phuong_phap) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng nhập STT và nội dung/phương pháp"
      });
    }

    const pool = await connectDB();

    await pool.request()
      .input("phieu_id", sql.Int, id)
      .input("stt", sql.NVarChar, String(stt))
      .input("is_nhom", sql.Bit, is_nhom ? 1 : 0)
      .input("nhom_cong_viec", sql.NVarChar, nhom_cong_viec || "")
      .input("noi_dung_va_phuong_phap", sql.NVarChar, noi_dung_va_phuong_phap)
      .input("du_tinh_so_nguoi", sql.Int, du_tinh_so_nguoi || null)
      .input("du_tinh_thoi_gian", sql.NVarChar, du_tinh_thoi_gian || "")
      .input("bao_dam", sql.NVarChar, bao_dam || "")
      .input("phuong_tien_dung_cu", sql.NVarChar, phuong_tien_dung_cu || "")
      .input("vat_tu", sql.NVarChar, vat_tu || "")
      .input("tckt", sql.NVarChar, tckt || "")
      .input("ket_qua", sql.NVarChar, ket_qua || "")
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        INSERT INTO ChiTietPhieuCongNgheBaoQuan
        (
          phieu_id,
          stt,
          is_nhom,
          nhom_cong_viec,
          noi_dung_va_phuong_phap,
          du_tinh_so_nguoi,
          du_tinh_thoi_gian,
          bao_dam,
          phuong_tien_dung_cu,
          vat_tu,
          tckt,
          ket_qua,
          ghi_chu
        )
        VALUES
        (
          @phieu_id,
          @stt,
          @is_nhom,
          @nhom_cong_viec,
          @noi_dung_va_phuong_phap,
          @du_tinh_so_nguoi,
          @du_tinh_thoi_gian,
          @bao_dam,
          @phuong_tien_dung_cu,
          @vat_tu,
          @tckt,
          @ket_qua,
          @ghi_chu
        )
      `);

    res.json({
      success: true,
      message: "Thêm dòng phiếu công nghệ thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

module.exports = router;
