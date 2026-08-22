const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");
const { requireSession } = require("../middleware/auth-session");

router.use(requireSession);

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();

const isTruongNganh = (value) => normalizeRole(value).includes("truong nganh");
const isTechnicalStaff = (value) => normalizeRole(value).includes("nhan vien ky thuat");
const isThuyenTruong = (value) => normalizeRole(value).includes("thuyen truong");
const isAdmin = (value) => {
  const role = normalizeRole(value);
  return role === "admin" || role.includes("quan tri");
};

async function getTargetEquipment(pool, { equipmentId, formId, detailId }) {
  const request = pool.request();
  let whereClause;

  if (equipmentId) {
    request.input("target_id", sql.Int, Number(equipmentId));
    whereClause = "tb.trang_bi_id = @target_id";
  } else if (formId) {
    request.input("target_id", sql.Int, Number(formId));
    whereClause = "p.phieu_id = @target_id";
  } else if (detailId) {
    request.input("target_id", sql.Int, Number(detailId));
    whereClause = "ct.mau_detail_id = @target_id";
  } else {
    return null;
  }

  const result = await request.query(`
    SELECT TOP 1
      tb.trang_bi_id,
      tb.ma_trang_bi,
      tb.ten_trang_bi,
      tb.nganh_id,
      tb.tau_id,
      n.ten_nganh,
      t.ten_tau
    FROM TrangBiKyThuat tb
    LEFT JOIN Nganh n ON n.nganh_id = tb.nganh_id
    LEFT JOIN Tau t ON t.tau_id = tb.tau_id
    LEFT JOIN PhieuCongNgheBaoQuan p ON p.trang_bi_id = tb.trang_bi_id
    LEFT JOIN ChiTietPhieuCongNgheBaoQuan ct ON ct.phieu_id = p.phieu_id
    WHERE ${whereClause}
  `);

  return result.recordset[0] || null;
}

function validateTechnologyWrite(user, equipment) {
  if (!isTruongNganh(user?.ten_vai_tro)) {
    return "Chỉ Trưởng ngành mới được thêm, sửa hoặc xóa phiếu công nghệ.";
  }

  if (!user?.nganh_id || Number(user.nganh_id) !== Number(equipment?.nganh_id)) {
    return "Trưởng ngành chỉ được thao tác phiếu công nghệ thuộc ngành của mình.";
  }

  return "";
}

async function requireTechnologyWrite(pool, user, target) {
  const equipment = await getTargetEquipment(pool, target);

  if (!equipment) {
    return { allowed: false, status: 404, error: "Không tìm thấy trang bị hoặc phiếu công nghệ." };
  }

  const error = validateTechnologyWrite(user, equipment);
  return error
    ? { allowed: false, status: 403, error }
    : { allowed: true, equipment };
}

const VALID_CYCLES = new Set(["Tuần", "Tháng", "Quý"]);

const validateCycle = (chuKy) => VALID_CYCLES.has(String(chuKy || "").trim());

const parseOptionalPositiveInteger = (value) => {
  const normalizedValue = String(value ?? "").trim();

  if (!normalizedValue) {
    return { valid: true, value: null };
  }

  if (!/^\d+$/.test(normalizedValue)) {
    return { valid: false, value: null };
  }

  const parsedValue = Number(normalizedValue);
  return Number.isSafeInteger(parsedValue) && parsedValue > 0
    ? { valid: true, value: parsedValue }
    : { valid: false, value: null };
};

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

    if (isTechnicalStaff(req.user.ten_vai_tro)) {
      request.input("scope_user_id", sql.Int, Number(req.user.user_id));
      where.push(`EXISTS (
        SELECT 1
        FROM PhanCongTrangBi pc
        WHERE pc.trang_bi_id = p.trang_bi_id
          AND pc.nhan_vien_id = @scope_user_id
          AND pc.trang_thai = 1
      )`);
    } else if (isAdmin(req.user.ten_vai_tro) && nganh_id) {
      request.input("nganh_id", sql.Int, Number(nganh_id));
      where.push("tb.nganh_id = @nganh_id");
    } else if (!isAdmin(req.user.ten_vai_tro) && req.user.nganh_id) {
      request.input("scope_nganh_id", sql.Int, Number(req.user.nganh_id));
      where.push("tb.nganh_id = @scope_nganh_id");
    } else if (!isAdmin(req.user.ten_vai_tro) && req.user.tau_id) {
      request.input("scope_tau_id", sql.Int, Number(req.user.tau_id));
      where.push("tb.tau_id = @scope_tau_id");
    } else if (!isAdmin(req.user.ten_vai_tro) && req.user.hai_doi_id) {
      request.input("scope_hai_doi_id", sql.Int, Number(req.user.hai_doi_id));
      where.push("t.hai_doi_id = @scope_hai_doi_id");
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

router.post("/nhacnho", async (req, res) => {
  try {
    const { hanh_dong, trang_bi_id, phieu_id, noi_dung } = req.body;
    const action = String(hanh_dong || "").trim().toLowerCase();

    if (!["them", "sua"].includes(action)) {
      return res.status(400).json({
        success: false,
        error: "Loại nhắc nhở phải là thêm hoặc sửa phiếu công nghệ."
      });
    }

    if ((action === "them" && !trang_bi_id) || (action === "sua" && !phieu_id)) {
      return res.status(400).json({
        success: false,
        error: "Thiếu thông tin trang bị hoặc phiếu cần nhắc nhở."
      });
    }

    const pool = await connectDB();
    const equipment = await getTargetEquipment(
      pool,
      action === "them" ? { equipmentId: trang_bi_id } : { formId: phieu_id }
    );

    if (!equipment) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy trang bị hoặc phiếu công nghệ."
      });
    }

    const actorIsAdmin = isAdmin(req.user.ten_vai_tro);
    const actorIsCaptain = isThuyenTruong(req.user.ten_vai_tro);

    if (!actorIsAdmin && !actorIsCaptain) {
      return res.status(403).json({
        success: false,
        error: "Chỉ Admin hoặc Thuyền trưởng mới được gửi nhắc nhở phiếu công nghệ."
      });
    }

    if (actorIsCaptain && Number(req.user.tau_id) !== Number(equipment.tau_id)) {
      return res.status(403).json({
        success: false,
        error: "Thuyền trưởng chỉ được nhắc nhở đối với ngành thuộc tàu của mình."
      });
    }

    const recipientsResult = await pool.request()
      .input("nganh_id", sql.Int, equipment.nganh_id)
      .input("tau_id", sql.Int, equipment.tau_id)
      .query(`
        SELECT nd.user_id, nd.ho_ten, vt.ten_vai_tro
        FROM NguoiDung nd
        INNER JOIN VaiTro vt ON vt.vai_tro_id = nd.vai_tro_id
        WHERE nd.trang_thai = 1
          AND nd.nganh_id = @nganh_id
          AND (nd.tau_id = @tau_id OR nd.tau_id IS NULL)
      `);

    const recipients = recipientsResult.recordset.filter((item) =>
      isTruongNganh(item.ten_vai_tro)
    );

    if (recipients.length === 0) {
      return res.status(409).json({
        success: false,
        error: `Chưa có Trưởng ngành phụ trách ${equipment.ten_nganh || "ngành này"}.`
      });
    }

    const note = String(noi_dung || "").trim().slice(0, 1000);
    const actionText = action === "them" ? "bổ sung" : "rà soát, sửa";
    const notificationType = action === "them"
      ? "PHIEU_CONG_NGHE_NHAC_THEM"
      : "PHIEU_CONG_NGHE_NHAC_SUA";
    const objectType = action === "them"
      ? "PhieuCongNgheThem"
      : "PhieuCongNgheSua";
    const objectId = action === "them" ? equipment.trang_bi_id : Number(phieu_id);
    const title = action === "them"
      ? "Nhắc bổ sung phiếu công nghệ"
      : "Nhắc sửa phiếu công nghệ";
    const content = `${req.user.ho_ten || req.user.ten_vai_tro} đề nghị ${actionText} phiếu công nghệ cho ${equipment.ma_trang_bi} - ${equipment.ten_trang_bi}${note ? `. Nội dung: ${note}` : "."}`;

    for (const recipient of recipients) {
      await pool.request()
        .input("nguoi_nhan_id", sql.Int, recipient.user_id)
        .input("loai_thong_bao", sql.NVarChar, notificationType)
        .input("tieu_de", sql.NVarChar, title)
        .input("noi_dung", sql.NVarChar, content)
        .input("doi_tuong_id", sql.Int, objectId)
        .input("doi_tuong_loai", sql.NVarChar, objectType)
        .query(`
          INSERT INTO ThongBao
          (
            nguoi_nhan_id,
            loai_thong_bao,
            tieu_de,
            noi_dung,
            doi_tuong_id,
            doi_tuong_loai,
            da_xem
          )
          VALUES
          (
            @nguoi_nhan_id,
            @loai_thong_bao,
            @tieu_de,
            @noi_dung,
            @doi_tuong_id,
            @doi_tuong_loai,
            0
          )
        `);
    }

    return res.json({
      success: true,
      message: `Đã gửi nhắc nhở cho ${recipients.length} Trưởng ngành.`,
      recipients: recipients.map((item) => item.ho_ten)
    });
  } catch (err) {
    return res.status(500).json({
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

    const soNguoi = parseOptionalPositiveInteger(du_tinh_so_nguoi);
    if (!soNguoi.valid || (!is_nhom && soNguoi.value === null)) {
      return res.status(400).json({
        success: false,
        error: "Số người phải là số nguyên lớn hơn 0."
      });
    }

    const pool = await connectDB();
    const authorization = await requireTechnologyWrite(pool, req.user, { detailId });
    if (!authorization.allowed) {
      return res.status(authorization.status).json({
        success: false,
        error: authorization.error
      });
    }

    const result = await pool.request()
      .input("mau_detail_id", sql.Int, detailId)
      .input("stt", sql.NVarChar, String(stt || ""))
      .input("is_nhom", sql.Bit, is_nhom ? 1 : 0)
      .input("nhom_cong_viec", sql.NVarChar, nhom_cong_viec || "")
      .input("noi_dung_va_phuong_phap", sql.NVarChar, noi_dung_va_phuong_phap || "")
      .input("du_tinh_so_nguoi", sql.Int, soNguoi.value)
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
    const authorization = await requireTechnologyWrite(pool, req.user, { detailId });
    if (!authorization.allowed) {
      return res.status(authorization.status).json({
        success: false,
        error: authorization.error
      });
    }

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
    const authorization = await requireTechnologyWrite(pool, req.user, {
      equipmentId: trang_bi_id
    });
    if (!authorization.allowed) {
      return res.status(authorization.status).json({
        success: false,
        error: authorization.error
      });
    }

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
    const authorization = await requireTechnologyWrite(pool, req.user, { formId: id });
    if (!authorization.allowed) {
      return res.status(authorization.status).json({
        success: false,
        error: authorization.error
      });
    }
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
    const authorization = await requireTechnologyWrite(pool, req.user, { formId: id });
    if (!authorization.allowed) {
      return res.status(authorization.status).json({
        success: false,
        error: authorization.error
      });
    }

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

    const soNguoi = parseOptionalPositiveInteger(du_tinh_so_nguoi);
    if (!soNguoi.valid || (!is_nhom && soNguoi.value === null)) {
      return res.status(400).json({
        success: false,
        error: "Số người phải là số nguyên lớn hơn 0."
      });
    }

    const pool = await connectDB();
    const authorization = await requireTechnologyWrite(pool, req.user, { formId: id });
    if (!authorization.allowed) {
      return res.status(authorization.status).json({
        success: false,
        error: authorization.error
      });
    }

    await pool.request()
      .input("phieu_id", sql.Int, id)
      .input("stt", sql.NVarChar, String(stt))
      .input("is_nhom", sql.Bit, is_nhom ? 1 : 0)
      .input("nhom_cong_viec", sql.NVarChar, nhom_cong_viec || "")
      .input("noi_dung_va_phuong_phap", sql.NVarChar, noi_dung_va_phuong_phap)
      .input("du_tinh_so_nguoi", sql.Int, soNguoi.value)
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
