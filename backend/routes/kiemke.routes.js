const express = require("express");

const { connectDB, sql } = require("../config/db");
const { requireSession } = require("../middleware/auth-session");
const { ensureInventoryTables } = require("../services/inventory-schema");
const {
  applyScopeInputs,
  getAudienceKey,
  getInventoryScopeCondition,
  getReportScope
} = require("../services/report-scope");

const router = express.Router();

const MANAGER_AUDIENCES = new Set([
  "truong_nganh",
  "thuyen_truong",
  "hai_doi",
  "lu_doan",
  "quan_tri"
]);

function requireInventoryManager(req, res, next) {
  const audienceKey = getAudienceKey(req.user.ten_vai_tro);
  if (!MANAGER_AUDIENCES.has(audienceKey)) {
    return res.status(403).json({
      success: false,
      error: "Vai trò hiện tại không được quản lý đợt kiểm kê."
    });
  }

  req.audienceKey = audienceKey;
  return next();
}

function parsePositiveInteger(value, fieldName) {
  const numberValue = Number(value);
  if (!Number.isInteger(numberValue) || numberValue <= 0) {
    const error = new Error(`${fieldName} không hợp lệ.`);
    error.status = 400;
    throw error;
  }
  return numberValue;
}

function parseNonNegativeInteger(value, fieldName) {
  const numberValue = Number(value);
  if (!Number.isInteger(numberValue) || numberValue < 0) {
    const error = new Error(`${fieldName} phải là số nguyên không âm.`);
    error.status = 400;
    throw error;
  }
  return numberValue;
}

function parseDate(value, fieldName) {
  const text = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const error = new Error(`${fieldName} không đúng định dạng YYYY-MM-DD.`);
    error.status = 400;
    throw error;
  }
  return text;
}

function resolveCreateScope(user, audienceKey, body) {
  const result = {
    luDoanId: user.lu_doan_id || null,
    haiDoiId: null,
    tauId: null,
    nganhId: null
  };

  if (audienceKey === "truong_nganh") {
    result.haiDoiId = user.hai_doi_id;
    result.tauId = user.tau_id;
    result.nganhId = user.nganh_id;
  } else if (audienceKey === "thuyen_truong") {
    result.haiDoiId = user.hai_doi_id;
    result.tauId = user.tau_id;
  } else if (audienceKey === "hai_doi") {
    result.haiDoiId = user.hai_doi_id;
  } else {
    result.haiDoiId = body.hai_doi_id || null;
    result.tauId = body.tau_id || null;
    result.nganhId = body.nganh_id || null;
  }

  return result;
}

async function normalizeCreateScope(pool, createScope) {
  if (createScope.nganhId) {
    const result = await pool.request()
      .input("nganh_id", sql.Int, createScope.nganhId)
      .query(`
        SELECT n.nganh_id, n.tau_id, t.hai_doi_id
        FROM Nganh n
        INNER JOIN Tau t ON n.tau_id = t.tau_id
        WHERE n.nganh_id = @nganh_id
      `);
    const row = result.recordset[0];
    if (!row) {
      const error = new Error("Ngành kiểm kê không tồn tại.");
      error.status = 400;
      throw error;
    }

    return {
      ...createScope,
      nganhId: row.nganh_id,
      tauId: row.tau_id,
      haiDoiId: row.hai_doi_id
    };
  }

  if (createScope.tauId) {
    const result = await pool.request()
      .input("tau_id", sql.Int, createScope.tauId)
      .query("SELECT tau_id, hai_doi_id FROM Tau WHERE tau_id = @tau_id");
    const row = result.recordset[0];
    if (!row) {
      const error = new Error("Tàu kiểm kê không tồn tại.");
      error.status = 400;
      throw error;
    }

    return {
      ...createScope,
      tauId: row.tau_id,
      haiDoiId: row.hai_doi_id
    };
  }

  if (createScope.haiDoiId) {
    const result = await pool.request()
      .input("hai_doi_id", sql.Int, createScope.haiDoiId)
      .query("SELECT hai_doi_id FROM HaiDoi WHERE hai_doi_id = @hai_doi_id");
    if (result.recordset.length === 0) {
      const error = new Error("Hải đội kiểm kê không tồn tại.");
      error.status = 400;
      throw error;
    }
  }

  return createScope;
}

async function getAccessibleSession(pool, sessionId, scope) {
  const condition = getInventoryScopeCondition(scope, "dk");
  const result = await applyScopeInputs(pool.request(), scope)
    .input("dot_kiem_ke_id", sql.Int, sessionId)
    .query(`
      SELECT *
      FROM DotKiemKe dk
      WHERE dk.dot_kiem_ke_id = @dot_kiem_ke_id
        AND (${condition})
    `);

  return result.recordset[0] || null;
}

async function validateEquipmentInSessionScope(pool, equipmentId, session) {
  const conditions = ["tb.trang_bi_id = @trang_bi_id"];
  const request = pool.request().input("trang_bi_id", sql.Int, equipmentId);

  if (session.nganh_id) {
    request.input("nganh_id", sql.Int, session.nganh_id);
    conditions.push("tb.nganh_id = @nganh_id");
  } else if (session.tau_id) {
    request.input("tau_id", sql.Int, session.tau_id);
    conditions.push("tb.tau_id = @tau_id");
  } else if (session.hai_doi_id) {
    request.input("hai_doi_id", sql.Int, session.hai_doi_id);
    conditions.push("t.hai_doi_id = @hai_doi_id");
  }

  const result = await request.query(`
    SELECT tb.trang_bi_id
    FROM TrangBiKyThuat tb
    LEFT JOIN Tau t ON tb.tau_id = t.tau_id
    WHERE ${conditions.join(" AND ")}
  `);

  return result.recordset.length > 0;
}

router.use(requireSession, requireInventoryManager);

router.get("/", async (req, res) => {
  try {
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const scope = getReportScope(req.user);
    const condition = getInventoryScopeCondition(scope, "dk");

    const result = await applyScopeInputs(pool.request(), scope).query(`
      SELECT
        dk.dot_kiem_ke_id,
        dk.ma_dot,
        dk.ten_dot,
        dk.tu_ngay,
        dk.den_ngay,
        dk.trang_thai,
        dk.ngay_tao,
        dk.thoi_diem_chot,
        hd.ten_hai_doi,
        t.ten_tau,
        n.ten_nganh,
        nd_tao.ho_ten AS nguoi_tao,
        nd_chot.ho_ten AS nguoi_chot,
        COUNT(ct.chi_tiet_kiem_ke_id) AS so_dong_kiem_ke
      FROM DotKiemKe dk
      LEFT JOIN HaiDoi hd ON dk.hai_doi_id = hd.hai_doi_id
      LEFT JOIN Tau t ON dk.tau_id = t.tau_id
      LEFT JOIN Nganh n ON dk.nganh_id = n.nganh_id
      LEFT JOIN NguoiDung nd_tao ON dk.nguoi_tao_id = nd_tao.user_id
      LEFT JOIN NguoiDung nd_chot ON dk.nguoi_chot_id = nd_chot.user_id
      LEFT JOIN ChiTietKiemKe ct ON dk.dot_kiem_ke_id = ct.dot_kiem_ke_id
      WHERE ${condition}
      GROUP BY
        dk.dot_kiem_ke_id,
        dk.ma_dot,
        dk.ten_dot,
        dk.tu_ngay,
        dk.den_ngay,
        dk.trang_thai,
        dk.ngay_tao,
        dk.thoi_diem_chot,
        hd.ten_hai_doi,
        t.ten_tau,
        n.ten_nganh,
        nd_tao.ho_ten,
        nd_chot.ho_ten
      ORDER BY dk.dot_kiem_ke_id DESC
    `);

    return res.json(result.recordset);
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.post("/", async (req, res) => {
  try {
    const maDot = String(req.body.ma_dot || "").trim();
    const tenDot = String(req.body.ten_dot || "").trim();
    const tuNgay = parseDate(req.body.tu_ngay, "Từ ngày");
    const denNgay = parseDate(req.body.den_ngay, "Đến ngày");

    if (!maDot || !tenDot) {
      return res.status(400).json({
        success: false,
        error: "Mã đợt và tên đợt kiểm kê là bắt buộc."
      });
    }
    if (tuNgay > denNgay) {
      return res.status(400).json({
        success: false,
        error: "Từ ngày không được lớn hơn đến ngày."
      });
    }

    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const createScope = await normalizeCreateScope(
      pool,
      resolveCreateScope(req.user, req.audienceKey, req.body)
    );

    const result = await pool.request()
      .input("ma_dot", sql.NVarChar, maDot)
      .input("ten_dot", sql.NVarChar, tenDot)
      .input("lu_doan_id", sql.Int, createScope.luDoanId)
      .input("hai_doi_id", sql.Int, createScope.haiDoiId)
      .input("tau_id", sql.Int, createScope.tauId)
      .input("nganh_id", sql.Int, createScope.nganhId)
      .input("tu_ngay", sql.Date, tuNgay)
      .input("den_ngay", sql.Date, denNgay)
      .input("nguoi_tao_id", sql.Int, req.user.user_id)
      .input("ghi_chu", sql.NVarChar, req.body.ghi_chu || "")
      .query(`
        INSERT INTO DotKiemKe
        (
          ma_dot,
          ten_dot,
          lu_doan_id,
          hai_doi_id,
          tau_id,
          nganh_id,
          tu_ngay,
          den_ngay,
          nguoi_tao_id,
          ghi_chu
        )
        OUTPUT INSERTED.dot_kiem_ke_id
        VALUES
        (
          @ma_dot,
          @ten_dot,
          @lu_doan_id,
          @hai_doi_id,
          @tau_id,
          @nganh_id,
          @tu_ngay,
          @den_ngay,
          @nguoi_tao_id,
          @ghi_chu
        )
      `);

    return res.status(201).json({
      success: true,
      dot_kiem_ke_id: result.recordset[0].dot_kiem_ke_id,
      message: "Đã tạo đợt kiểm kê ở trạng thái Nháp."
    });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.get("/:id/danhsach-trangbi", async (req, res) => {
  try {
    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const scope = getReportScope(req.user);
    const session = await getAccessibleSession(pool, sessionId, scope);

    if (!session) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đợt kiểm kê trong phạm vi được phép."
      });
    }

    const conditions = ["1 = 1"];
    const request = pool.request().input("dot_kiem_ke_id", sql.Int, sessionId);

    if (session.nganh_id) {
      request.input("nganh_id", sql.Int, session.nganh_id);
      conditions.push("tb.nganh_id = @nganh_id");
    } else if (session.tau_id) {
      request.input("tau_id", sql.Int, session.tau_id);
      conditions.push("tb.tau_id = @tau_id");
    } else if (session.hai_doi_id) {
      request.input("hai_doi_id", sql.Int, session.hai_doi_id);
      conditions.push("t.hai_doi_id = @hai_doi_id");
    }

    const result = await request.query(`
      SELECT
        tb.trang_bi_id,
        tb.ma_trang_bi,
        tb.ten_trang_bi,
        tb.loai_trang_bi,
        t.ten_tau,
        n.ten_nganh,
        ct.chi_tiet_kiem_ke_id,
        ISNULL(ct.don_vi_tinh, ISNULL(km.don_vi_tinh, N'Hệ thống')) AS don_vi_tinh,
        ISNULL(ct.so_luong_so_sach, 1) AS so_luong_so_sach,
        ISNULL(ct.so_luong_thuc_te, 1) AS so_luong_thuc_te,
        ISNULL(ct.cap_1, 0) AS cap_1,
        ISNULL(ct.cap_2, 0) AS cap_2,
        ISNULL(ct.cap_3, 0) AS cap_3,
        ISNULL(ct.cap_4, 0) AS cap_4,
        ISNULL(ct.cap_5, 0) AS cap_5,
        ISNULL(ct.thua, 0) AS thua,
        ISNULL(ct.thieu, 0) AS thieu,
        ISNULL(ct.thuyet_minh, N'') AS thuyet_minh,
        ct.thoi_diem_kiem_ke
      FROM TrangBiKyThuat tb
      LEFT JOIN Tau t ON tb.tau_id = t.tau_id
      LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
      LEFT JOIN ChiTietKiemKe ct
        ON ct.dot_kiem_ke_id = @dot_kiem_ke_id
       AND ct.trang_bi_id = tb.trang_bi_id
      OUTER APPLY
      (
        SELECT TOP 1 NULLIF(LTRIM(RTRIM(k.don_vi_tinh)), N'') AS don_vi_tinh
        FROM KhoiMay k
        WHERE k.trang_bi_id = tb.trang_bi_id
          AND NULLIF(LTRIM(RTRIM(k.don_vi_tinh)), N'') IS NOT NULL
        ORDER BY k.khoi_may_id
      ) km
      WHERE ${conditions.join(" AND ")}
      ORDER BY t.ten_tau, n.ten_nganh, tb.loai_trang_bi, tb.ten_trang_bi
    `);

    return res.json({
      session,
      equipment: result.recordset
    });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const scope = getReportScope(req.user);
    const session = await getAccessibleSession(pool, sessionId, scope);

    if (!session) {
      return res.status(404).json({ success: false, error: "Không tìm thấy đợt kiểm kê trong phạm vi được phép." });
    }

    const detailResult = await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .query(`
        SELECT
          ct.*,
          tb.ma_trang_bi,
          tb.ten_trang_bi,
          tb.loai_trang_bi,
          nd.ho_ten AS nguoi_kiem_ke
        FROM ChiTietKiemKe ct
        INNER JOIN TrangBiKyThuat tb ON ct.trang_bi_id = tb.trang_bi_id
        LEFT JOIN NguoiDung nd ON ct.nguoi_kiem_ke_id = nd.user_id
        WHERE ct.dot_kiem_ke_id = @dot_kiem_ke_id
        ORDER BY tb.loai_trang_bi, tb.ten_trang_bi
      `);

    return res.json({ session, details: detailResult.recordset });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.put("/:id/chitiet", async (req, res) => {
  try {
    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const equipmentId = parsePositiveInteger(req.body.trang_bi_id, "Trang bị");
    const values = {
      book: parseNonNegativeInteger(req.body.so_luong_so_sach, "Số lượng sổ sách"),
      actual: parseNonNegativeInteger(req.body.so_luong_thuc_te, "Số lượng thực tế"),
      cap1: parseNonNegativeInteger(req.body.cap_1 || 0, "Cấp 1"),
      cap2: parseNonNegativeInteger(req.body.cap_2 || 0, "Cấp 2"),
      cap3: parseNonNegativeInteger(req.body.cap_3 || 0, "Cấp 3"),
      cap4: parseNonNegativeInteger(req.body.cap_4 || 0, "Cấp 4"),
      cap5: parseNonNegativeInteger(req.body.cap_5 || 0, "Cấp 5")
    };

    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const scope = getReportScope(req.user);
    const session = await getAccessibleSession(pool, sessionId, scope);

    if (!session) {
      return res.status(404).json({ success: false, error: "Không tìm thấy đợt kiểm kê trong phạm vi được phép." });
    }
    if (session.trang_thai === "Đã chốt") {
      return res.status(409).json({ success: false, error: "Đợt kiểm kê đã chốt, không thể thay đổi số liệu." });
    }
    if (!(await validateEquipmentInSessionScope(pool, equipmentId, session))) {
      return res.status(403).json({ success: false, error: "Trang bị không thuộc phạm vi của đợt kiểm kê." });
    }

    await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("trang_bi_id", sql.Int, equipmentId)
      .input("don_vi_tinh", sql.NVarChar, req.body.don_vi_tinh || "Hệ thống")
      .input("so_luong_so_sach", sql.Int, values.book)
      .input("so_luong_thuc_te", sql.Int, values.actual)
      .input("cap_1", sql.Int, values.cap1)
      .input("cap_2", sql.Int, values.cap2)
      .input("cap_3", sql.Int, values.cap3)
      .input("cap_4", sql.Int, values.cap4)
      .input("cap_5", sql.Int, values.cap5)
      .input("thuyet_minh", sql.NVarChar, req.body.thuyet_minh || "")
      .input("nguoi_kiem_ke_id", sql.Int, req.user.user_id)
      .query(`
        MERGE ChiTietKiemKe AS target
        USING (
          SELECT @dot_kiem_ke_id AS dot_kiem_ke_id, @trang_bi_id AS trang_bi_id
        ) AS source
        ON target.dot_kiem_ke_id = source.dot_kiem_ke_id
          AND target.trang_bi_id = source.trang_bi_id
        WHEN MATCHED THEN
          UPDATE SET
            don_vi_tinh = @don_vi_tinh,
            so_luong_so_sach = @so_luong_so_sach,
            so_luong_thuc_te = @so_luong_thuc_te,
            cap_1 = @cap_1,
            cap_2 = @cap_2,
            cap_3 = @cap_3,
            cap_4 = @cap_4,
            cap_5 = @cap_5,
            thuyet_minh = @thuyet_minh,
            nguoi_kiem_ke_id = @nguoi_kiem_ke_id,
            thoi_diem_kiem_ke = GETDATE()
        WHEN NOT MATCHED THEN
          INSERT
          (
            dot_kiem_ke_id,
            trang_bi_id,
            don_vi_tinh,
            so_luong_so_sach,
            so_luong_thuc_te,
            cap_1,
            cap_2,
            cap_3,
            cap_4,
            cap_5,
            thuyet_minh,
            nguoi_kiem_ke_id
          )
          VALUES
          (
            @dot_kiem_ke_id,
            @trang_bi_id,
            @don_vi_tinh,
            @so_luong_so_sach,
            @so_luong_thuc_te,
            @cap_1,
            @cap_2,
            @cap_3,
            @cap_4,
            @cap_5,
            @thuyet_minh,
            @nguoi_kiem_ke_id
          );

        UPDATE DotKiemKe
        SET trang_thai = N'Đang kiểm kê'
        WHERE dot_kiem_ke_id = @dot_kiem_ke_id
          AND trang_thai = N'Nháp';
      `);

    return res.json({ success: true, message: "Đã lưu số liệu kiểm kê." });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.put("/:id/chot", async (req, res) => {
  try {
    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const scope = getReportScope(req.user);
    const session = await getAccessibleSession(pool, sessionId, scope);

    if (!session) {
      return res.status(404).json({ success: false, error: "Không tìm thấy đợt kiểm kê trong phạm vi được phép." });
    }
    if (session.trang_thai === "Đã chốt") {
      return res.status(409).json({ success: false, error: "Đợt kiểm kê đã được chốt trước đó." });
    }

    const validation = await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .query(`
        SELECT
          COUNT(*) AS tong_dong,
          SUM(CASE
            WHEN cap_1 + cap_2 + cap_3 + cap_4 + cap_5 <> so_luong_thuc_te
            THEN 1 ELSE 0
          END) AS dong_khong_can
        FROM ChiTietKiemKe
        WHERE dot_kiem_ke_id = @dot_kiem_ke_id
      `);
    const validationRow = validation.recordset[0];

    if (Number(validationRow.tong_dong || 0) === 0) {
      return res.status(400).json({ success: false, error: "Đợt kiểm kê chưa có số liệu chi tiết." });
    }
    if (Number(validationRow.dong_khong_can || 0) > 0) {
      return res.status(400).json({
        success: false,
        error: "Chưa thể chốt: tổng số lượng cấp 1–5 phải bằng số lượng thực tế ở mọi dòng."
      });
    }

    await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("nguoi_chot_id", sql.Int, req.user.user_id)
      .query(`
        UPDATE DotKiemKe
        SET
          trang_thai = N'Đã chốt',
          nguoi_chot_id = @nguoi_chot_id,
          thoi_diem_chot = GETDATE()
        WHERE dot_kiem_ke_id = @dot_kiem_ke_id
      `);

    return res.json({
      success: true,
      message: "Đã chốt đợt kiểm kê. Số liệu có thể dùng để xuất biểu mẫu chính thức."
    });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

module.exports = router;
