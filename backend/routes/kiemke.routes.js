const express = require("express");

const { connectDB, sql } = require("../config/db");
const { requireSession } = require("../middleware/auth-session");
const { ensureInventoryTables } = require("../services/inventory-schema");
const { getAudienceKey } = require("../services/report-scope");

const router = express.Router();

const INVENTORY_AUDIENCES = new Set([
  "nhan_vien_ky_thuat",
  "truong_nganh",
  "thuyen_truong",
  "hai_doi",
  "lu_doan",
  "quan_tri"
]);

const INVENTORY_DETAIL_EDITORS = new Set([
  "nhan_vien_ky_thuat",
  "truong_nganh"
]);

const STAGE_BY_AUDIENCE = {
  nhan_vien_ky_thuat: {
    level: "Kỹ thuật viên",
    label: "Kỹ thuật viên",
    action: "Gửi kết quả lên ngành"
  },
  truong_nganh: {
    level: "Ngành",
    label: "Ngành",
    action: "Tổng hợp và gửi lên tàu"
  },
  thuyen_truong: {
    level: "Tàu",
    label: "Tàu",
    action: "Tổng hợp và gửi lên hải đội"
  },
  hai_doi: {
    level: "Hải đội",
    label: "Hải đội",
    action: "Tổng hợp và gửi lên admin"
  },
  quan_tri: {
    level: null,
    label: "Admin",
    action: "Chốt đợt kiểm kê"
  },
  lu_doan: {
    level: null,
    label: "Lữ đoàn",
    action: null
  }
};

function requireInventoryParticipant(req, res, next) {
  const audienceKey = getAudienceKey(req.user.ten_vai_tro);
  if (!INVENTORY_AUDIENCES.has(audienceKey)) {
    return res.status(403).json({
      success: false,
      error: "Vai trò hiện tại không được tham gia quy trình kiểm kê."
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

function parseEquipmentGrade(value) {
  if (value === null || value === undefined || value === "") return null;

  const numberValue = Number(value);
  if (!Number.isInteger(numberValue) || numberValue < 1 || numberValue > 5) {
    const error = new Error("Cấp trang bị phải từ 1 đến 5.");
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

function formatDateISO(value) {
  if (!value) return "";
  return new Date(value).toISOString().slice(0, 10);
}

function applyUserInputs(request, user) {
  request.input("current_user_id", sql.Int, user.user_id);
  request.input("current_hai_doi_id", sql.Int, user.hai_doi_id || null);
  request.input("current_tau_id", sql.Int, user.tau_id || null);
  request.input("current_nganh_id", sql.Int, user.nganh_id || null);
  return request;
}

function getSessionAccessCondition(audienceKey, alias = "dk") {
  if (audienceKey === "nhan_vien_ky_thuat") {
    return `${alias}.trang_thai <> N'Nháp' AND EXISTS (
      SELECT 1
      FROM KiemKePhanCong access_pc
      WHERE access_pc.dot_kiem_ke_id = ${alias}.dot_kiem_ke_id
        AND access_pc.nhan_vien_id = @current_user_id
    )`;
  }
  if (audienceKey === "truong_nganh") {
    return `${alias}.trang_thai <> N'Nháp' AND EXISTS (
      SELECT 1
      FROM KiemKePhanCong access_pc
      INNER JOIN TrangBiKyThuat access_tb
        ON access_tb.trang_bi_id = access_pc.trang_bi_id
      WHERE access_pc.dot_kiem_ke_id = ${alias}.dot_kiem_ke_id
        AND access_tb.nganh_id = @current_nganh_id
    )`;
  }
  if (audienceKey === "thuyen_truong") {
    return `${alias}.trang_thai <> N'Nháp' AND EXISTS (
      SELECT 1
      FROM KiemKePhanCong access_pc
      INNER JOIN TrangBiKyThuat access_tb
        ON access_tb.trang_bi_id = access_pc.trang_bi_id
      WHERE access_pc.dot_kiem_ke_id = ${alias}.dot_kiem_ke_id
        AND access_tb.tau_id = @current_tau_id
    )`;
  }
  if (audienceKey === "hai_doi") {
    return `${alias}.trang_thai <> N'Nháp' AND EXISTS (
      SELECT 1
      FROM KiemKePhanCong access_pc
      INNER JOIN TrangBiKyThuat access_tb
        ON access_tb.trang_bi_id = access_pc.trang_bi_id
      INNER JOIN Tau access_t ON access_t.tau_id = access_tb.tau_id
      WHERE access_pc.dot_kiem_ke_id = ${alias}.dot_kiem_ke_id
        AND access_t.hai_doi_id = @current_hai_doi_id
    )`;
  }
  if (audienceKey === "lu_doan") {
    return `${alias}.trang_thai <> N'Nháp'`;
  }
  return "1 = 1";
}

function getEquipmentScopeCondition(audienceKey) {
  if (audienceKey === "nhan_vien_ky_thuat") {
    return "kkpc.nhan_vien_id = @current_user_id";
  }
  if (audienceKey === "truong_nganh") {
    return "tb.nganh_id = @current_nganh_id";
  }
  if (audienceKey === "thuyen_truong") {
    return "tb.tau_id = @current_tau_id";
  }
  if (audienceKey === "hai_doi") {
    return "t.hai_doi_id = @current_hai_doi_id";
  }
  return "1 = 1";
}

async function getAccessibleSession(pool, sessionId, user, audienceKey) {
  const condition = getSessionAccessCondition(audienceKey, "dk");
  const result = await applyUserInputs(
    pool.request().input("dot_kiem_ke_id", sql.Int, sessionId),
    user
  ).query(`
    SELECT *
    FROM DotKiemKe dk
    WHERE dk.dot_kiem_ke_id = @dot_kiem_ke_id
      AND (${condition})
  `);

  return result.recordset[0] || null;
}

function getStageTarget(audienceKey, user) {
  if (audienceKey === "nhan_vien_ky_thuat") {
    return {
      code: `USER:${user.user_id}`,
      haiDoiId: user.hai_doi_id,
      tauId: user.tau_id,
      nganhId: user.nganh_id
    };
  }
  if (audienceKey === "truong_nganh") {
    return {
      code: `NGANH:${user.nganh_id}`,
      haiDoiId: user.hai_doi_id,
      tauId: user.tau_id,
      nganhId: user.nganh_id
    };
  }
  if (audienceKey === "thuyen_truong") {
    return {
      code: `TAU:${user.tau_id}`,
      haiDoiId: user.hai_doi_id,
      tauId: user.tau_id,
      nganhId: null
    };
  }
  if (audienceKey === "hai_doi") {
    return {
      code: `HAI_DOI:${user.hai_doi_id}`,
      haiDoiId: user.hai_doi_id,
      tauId: null,
      nganhId: null
    };
  }
  return null;
}

async function getWorkflow(pool, sessionId, user, audienceKey, session) {
  const result = await applyUserInputs(
    pool.request().input("dot_kiem_ke_id", sql.Int, sessionId),
    user
  ).query(`
    SELECT
      (SELECT COUNT(DISTINCT kkpc.nhan_vien_id)
       FROM KiemKePhanCong kkpc
       WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id) AS ky_thuat_vien_tong,
      (SELECT COUNT(*)
       FROM KiemKeGuiCap kgc
       WHERE kgc.dot_kiem_ke_id = @dot_kiem_ke_id
         AND kgc.cap_gui = N'Kỹ thuật viên') AS ky_thuat_vien_da_gui,
      (SELECT COUNT(DISTINCT tb.nganh_id)
       FROM KiemKePhanCong kkpc
       INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = kkpc.trang_bi_id
       WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id) AS nganh_tong,
      (SELECT COUNT(*)
       FROM KiemKeGuiCap kgc
       WHERE kgc.dot_kiem_ke_id = @dot_kiem_ke_id
         AND kgc.cap_gui = N'Ngành') AS nganh_da_gui,
      (SELECT COUNT(DISTINCT tb.tau_id)
       FROM KiemKePhanCong kkpc
       INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = kkpc.trang_bi_id
       WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id) AS tau_tong,
      (SELECT COUNT(*)
       FROM KiemKeGuiCap kgc
       WHERE kgc.dot_kiem_ke_id = @dot_kiem_ke_id
         AND kgc.cap_gui = N'Tàu') AS tau_da_gui,
      (SELECT COUNT(DISTINCT t.hai_doi_id)
       FROM KiemKePhanCong kkpc
       INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = kkpc.trang_bi_id
       INNER JOIN Tau t ON t.tau_id = tb.tau_id
       WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id) AS hai_doi_tong,
      (SELECT COUNT(*)
       FROM KiemKeGuiCap kgc
       WHERE kgc.dot_kiem_ke_id = @dot_kiem_ke_id
         AND kgc.cap_gui = N'Hải đội') AS hai_doi_da_gui
  `);

  const totals = result.recordset[0];
  const progress = [
    {
      key: "ky_thuat_vien",
      label: "Kỹ thuật viên",
      completed: Number(totals.ky_thuat_vien_da_gui || 0),
      total: Number(totals.ky_thuat_vien_tong || 0)
    },
    {
      key: "nganh",
      label: "Ngành",
      completed: Number(totals.nganh_da_gui || 0),
      total: Number(totals.nganh_tong || 0)
    },
    {
      key: "tau",
      label: "Tàu",
      completed: Number(totals.tau_da_gui || 0),
      total: Number(totals.tau_tong || 0)
    },
    {
      key: "hai_doi",
      label: "Hải đội",
      completed: Number(totals.hai_doi_da_gui || 0),
      total: Number(totals.hai_doi_tong || 0)
    }
  ];

  const stage = STAGE_BY_AUDIENCE[audienceKey];
  const target = getStageTarget(audienceKey, user);
  let expected = 0;
  let completed = 0;
  let sent = false;

  if (audienceKey === "nhan_vien_ky_thuat") {
    const validation = await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("current_user_id", sql.Int, user.user_id)
      .input("ma_doi_tuong", sql.NVarChar, target.code)
      .query(`
        SELECT
          COUNT(*) AS expected_count,
          SUM(CASE
            WHEN ct.chi_tiet_kiem_ke_id IS NOT NULL
             AND ct.nguoi_kiem_ke_id = @current_user_id
             AND ct.cap_trang_bi BETWEEN 1 AND 5
            THEN 1 ELSE 0
          END) AS completed_count,
          CASE WHEN EXISTS
          (
            SELECT 1 FROM KiemKeGuiCap
            WHERE dot_kiem_ke_id = @dot_kiem_ke_id
              AND cap_gui = N'Kỹ thuật viên'
              AND ma_doi_tuong = @ma_doi_tuong
          ) THEN 1 ELSE 0 END AS da_gui
        FROM KiemKePhanCong kkpc
        LEFT JOIN ChiTietKiemKe ct
          ON ct.dot_kiem_ke_id = kkpc.dot_kiem_ke_id
         AND ct.trang_bi_id = kkpc.trang_bi_id
        WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
          AND kkpc.nhan_vien_id = @current_user_id
      `);
    const row = validation.recordset[0];
    expected = Number(row.expected_count || 0);
    completed = Number(row.completed_count || 0);
    sent = Boolean(row.da_gui);
  } else if (audienceKey === "truong_nganh") {
    const validation = await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("nganh_id", sql.Int, user.nganh_id)
      .input("ma_doi_tuong", sql.NVarChar, target.code)
      .query(`
        SELECT
          COUNT(*) AS expected_count,
          SUM(CASE
            WHEN ct.chi_tiet_kiem_ke_id IS NOT NULL
             AND ct.cap_trang_bi BETWEEN 1 AND 5
            THEN 1 ELSE 0
          END) AS completed_count,
          CASE WHEN EXISTS
          (
            SELECT 1 FROM KiemKeGuiCap
            WHERE dot_kiem_ke_id = @dot_kiem_ke_id
              AND cap_gui = N'Ngành'
              AND ma_doi_tuong = @ma_doi_tuong
          ) THEN 1 ELSE 0 END AS da_gui
        FROM KiemKePhanCong kkpc
        INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = kkpc.trang_bi_id
        LEFT JOIN ChiTietKiemKe ct
          ON ct.dot_kiem_ke_id = kkpc.dot_kiem_ke_id
         AND ct.trang_bi_id = kkpc.trang_bi_id
        WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
          AND tb.nganh_id = @nganh_id
      `);
    const row = validation.recordset[0];
    expected = Number(row.expected_count || 0);
    completed = Number(row.completed_count || 0);
    sent = Boolean(row.da_gui);
  } else if (audienceKey === "thuyen_truong") {
    const validation = await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("tau_id", sql.Int, user.tau_id)
      .input("ma_doi_tuong", sql.NVarChar, target.code)
      .query(`
        SELECT
          COUNT(DISTINCT tb.nganh_id) AS expected_count,
          COUNT(DISTINCT CASE WHEN child.kiem_ke_gui_cap_id IS NOT NULL
            THEN tb.nganh_id END) AS completed_count,
          CASE WHEN EXISTS
          (
            SELECT 1 FROM KiemKeGuiCap
            WHERE dot_kiem_ke_id = @dot_kiem_ke_id
              AND cap_gui = N'Tàu'
              AND ma_doi_tuong = @ma_doi_tuong
          ) THEN 1 ELSE 0 END AS da_gui
        FROM KiemKePhanCong kkpc
        INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = kkpc.trang_bi_id
        LEFT JOIN KiemKeGuiCap child
          ON child.dot_kiem_ke_id = kkpc.dot_kiem_ke_id
         AND child.cap_gui = N'Ngành'
         AND child.ma_doi_tuong = CONCAT(N'NGANH:', tb.nganh_id)
        WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
          AND tb.tau_id = @tau_id
      `);
    const row = validation.recordset[0];
    expected = Number(row.expected_count || 0);
    completed = Number(row.completed_count || 0);
    sent = Boolean(row.da_gui);
  } else if (audienceKey === "hai_doi") {
    const validation = await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("hai_doi_id", sql.Int, user.hai_doi_id)
      .input("ma_doi_tuong", sql.NVarChar, target.code)
      .query(`
        SELECT
          COUNT(DISTINCT tb.tau_id) AS expected_count,
          COUNT(DISTINCT CASE WHEN child.kiem_ke_gui_cap_id IS NOT NULL
            THEN tb.tau_id END) AS completed_count,
          CASE WHEN EXISTS
          (
            SELECT 1 FROM KiemKeGuiCap
            WHERE dot_kiem_ke_id = @dot_kiem_ke_id
              AND cap_gui = N'Hải đội'
              AND ma_doi_tuong = @ma_doi_tuong
          ) THEN 1 ELSE 0 END AS da_gui
        FROM KiemKePhanCong kkpc
        INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = kkpc.trang_bi_id
        INNER JOIN Tau t ON t.tau_id = tb.tau_id
        LEFT JOIN KiemKeGuiCap child
          ON child.dot_kiem_ke_id = kkpc.dot_kiem_ke_id
         AND child.cap_gui = N'Tàu'
         AND child.ma_doi_tuong = CONCAT(N'TAU:', tb.tau_id)
        WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
          AND t.hai_doi_id = @hai_doi_id
      `);
    const row = validation.recordset[0];
    expected = Number(row.expected_count || 0);
    completed = Number(row.completed_count || 0);
    sent = Boolean(row.da_gui);
  } else if (audienceKey === "quan_tri") {
    expected = progress[3].total;
    completed = progress[3].completed;
    sent = session.trang_thai === "Đã chốt";
  }

  return {
    progress,
    current: {
      key: audienceKey,
      label: stage.label,
      action_label: stage.action,
      expected,
      completed,
      da_gui: sent,
      can_submit:
        Boolean(stage.action) &&
        expected > 0 &&
        completed === expected &&
        !sent &&
        session.trang_thai !== "Đã chốt"
    }
  };
}

async function insertNotification(
  request,
  { recipientId, type, title, content, sessionId }
) {
  await request
    .input("nguoi_nhan_id", sql.Int, recipientId)
    .input("loai_thong_bao", sql.NVarChar, type)
    .input("tieu_de", sql.NVarChar, title)
    .input("noi_dung", sql.NVarChar, content)
    .input("doi_tuong_id", sql.Int, sessionId)
    .input("doi_tuong_loai", sql.NVarChar, "DotKiemKe")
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

router.use(requireSession, requireInventoryParticipant);

router.get("/", async (req, res) => {
  try {
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const condition = getSessionAccessCondition(req.audienceKey, "dk");

    const result = await applyUserInputs(pool.request(), req.user).query(`
      SELECT
        dk.dot_kiem_ke_id,
        dk.ma_dot,
        dk.ten_dot,
        dk.tu_ngay,
        dk.den_ngay,
        dk.han_hoan_thanh,
        dk.trang_thai,
        dk.ngay_tao,
        dk.thoi_diem_chot,
        hd.ten_hai_doi,
        t.ten_tau,
        n.ten_nganh,
        nd_tao.ho_ten AS nguoi_tao,
        nd_chot.ho_ten AS nguoi_chot,
        COUNT(DISTINCT ct.chi_tiet_kiem_ke_id) AS so_dong_kiem_ke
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
        dk.han_hoan_thanh,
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
    if (req.audienceKey !== "quan_tri") {
      return res.status(403).json({
        success: false,
        error: "Chỉ quản trị viên được tạo đợt kiểm kê."
      });
    }

    const maDot = String(req.body.ma_dot || "").trim();
    const tenDot = String(req.body.ten_dot || "").trim();
    const tuNgay = parseDate(req.body.tu_ngay, "Từ ngày");
    const denNgay = parseDate(req.body.den_ngay, "Đến ngày");
    const hanHoanThanh = parseDate(
      req.body.han_hoan_thanh,
      "Hạn hoàn thành kiểm kê"
    );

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
    if (hanHoanThanh < denNgay) {
      return res.status(400).json({
        success: false,
        error: "Hạn hoàn thành kiểm kê không được trước ngày kết thúc phạm vi kiểm kê."
      });
    }

    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const result = await pool.request()
      .input("ma_dot", sql.NVarChar, maDot)
      .input("ten_dot", sql.NVarChar, tenDot)
      .input("lu_doan_id", sql.Int, req.user.lu_doan_id || null)
      .input("tu_ngay", sql.Date, tuNgay)
      .input("den_ngay", sql.Date, denNgay)
      .input("han_hoan_thanh", sql.Date, hanHoanThanh)
      .input("nguoi_tao_id", sql.Int, req.user.user_id)
      .input("ghi_chu", sql.NVarChar, req.body.ghi_chu || "")
      .query(`
        INSERT INTO DotKiemKe
        (
          ma_dot,
          ten_dot,
          lu_doan_id,
          tu_ngay,
          den_ngay,
          han_hoan_thanh,
          trang_thai,
          nguoi_tao_id,
          ghi_chu
        )
        OUTPUT INSERTED.dot_kiem_ke_id
        VALUES
        (
          @ma_dot,
          @ten_dot,
          @lu_doan_id,
          @tu_ngay,
          @den_ngay,
          @han_hoan_thanh,
          N'Nháp',
          @nguoi_tao_id,
          @ghi_chu
        )
      `);

    return res.status(201).json({
      success: true,
      dot_kiem_ke_id: result.recordset[0].dot_kiem_ke_id,
      message: "Đã lưu đợt kiểm kê ở trạng thái Nháp. Chưa gửi xuống đơn vị."
    });
  } catch (error) {
    const status = [2601, 2627].includes(error.number) ? 409 : error.status || 500;
    return res.status(status).json({ success: false, error: error.message });
  }
});

router.put("/:id", async (req, res) => {
  try {
    if (req.audienceKey !== "quan_tri") {
      return res.status(403).json({
        success: false,
        error: "Chỉ quản trị viên được sửa đợt kiểm kê."
      });
    }

    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const maDot = String(req.body.ma_dot || "").trim();
    const tenDot = String(req.body.ten_dot || "").trim();
    const tuNgay = parseDate(req.body.tu_ngay, "Từ ngày");
    const denNgay = parseDate(req.body.den_ngay, "Đến ngày");
    const hanHoanThanh = parseDate(
      req.body.han_hoan_thanh,
      "Hạn hoàn thành kiểm kê"
    );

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
    if (hanHoanThanh < denNgay) {
      return res.status(400).json({
        success: false,
        error: "Hạn hoàn thành kiểm kê không được trước ngày kết thúc phạm vi kiểm kê."
      });
    }

    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const result = await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("ma_dot", sql.NVarChar, maDot)
      .input("ten_dot", sql.NVarChar, tenDot)
      .input("tu_ngay", sql.Date, tuNgay)
      .input("den_ngay", sql.Date, denNgay)
      .input("han_hoan_thanh", sql.Date, hanHoanThanh)
      .input("ghi_chu", sql.NVarChar, req.body.ghi_chu || "")
      .query(`
        UPDATE DotKiemKe
        SET
          ma_dot = @ma_dot,
          ten_dot = @ten_dot,
          tu_ngay = @tu_ngay,
          den_ngay = @den_ngay,
          han_hoan_thanh = @han_hoan_thanh,
          ghi_chu = @ghi_chu
        WHERE dot_kiem_ke_id = @dot_kiem_ke_id
          AND trang_thai = N'Nháp'
      `);

    if (result.rowsAffected[0] === 0) {
      return res.status(409).json({
        success: false,
        error: "Chỉ được sửa đợt kiểm kê khi chưa ban hành."
      });
    }

    return res.json({
      success: true,
      message: "Đã cập nhật đợt kiểm kê nháp."
    });
  } catch (error) {
    const status = [2601, 2627].includes(error.number) ? 409 : error.status || 500;
    return res.status(status).json({ success: false, error: error.message });
  }
});

router.delete("/:id", async (req, res) => {
  let transaction;
  try {
    if (req.audienceKey !== "quan_tri") {
      return res.status(403).json({
        success: false,
        error: "Chỉ quản trị viên được xóa đợt kiểm kê."
      });
    }

    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const session = await getAccessibleSession(
      pool,
      sessionId,
      req.user,
      req.audienceKey
    );

    if (!session) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đợt kiểm kê."
      });
    }
    if (session.trang_thai !== "Nháp") {
      return res.status(409).json({
        success: false,
        error: "Đợt kiểm kê đã ban hành nên không thể xóa."
      });
    }
    transaction = new sql.Transaction(pool);
    await transaction.begin();
    await new sql.Request(transaction)
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .query(`
        DELETE FROM ThongBao
        WHERE doi_tuong_loai = N'DotKiemKe'
          AND doi_tuong_id = @dot_kiem_ke_id;
        DELETE FROM KiemKeGuiCap WHERE dot_kiem_ke_id = @dot_kiem_ke_id;
        DELETE FROM ChiTietKiemKe WHERE dot_kiem_ke_id = @dot_kiem_ke_id;
        DELETE FROM KiemKePhanCong WHERE dot_kiem_ke_id = @dot_kiem_ke_id;
        DELETE FROM DotKiemKe
        WHERE dot_kiem_ke_id = @dot_kiem_ke_id
          AND trang_thai = N'Nháp';
      `);
    await transaction.commit();
    transaction = null;

    return res.json({
      success: true,
      message: "Đã xóa đợt kiểm kê nháp."
    });
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Giữ lỗi nghiệp vụ ban đầu.
      }
    }
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.put("/:id/ban-hanh", async (req, res) => {
  let transaction;
  try {
    if (req.audienceKey !== "quan_tri") {
      return res.status(403).json({
        success: false,
        error: "Chỉ quản trị viên được ban hành đợt kiểm kê."
      });
    }

    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const session = await getAccessibleSession(
      pool,
      sessionId,
      req.user,
      req.audienceKey
    );

    if (!session) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đợt kiểm kê."
      });
    }
    if (session.trang_thai !== "Nháp") {
      return res.status(409).json({
        success: false,
        error: "Đợt kiểm kê đã được ban hành trước đó."
      });
    }
    if (!session.han_hoan_thanh) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng chọn hạn hoàn thành kiểm kê trước khi ban hành."
      });
    }

    transaction = new sql.Transaction(pool);
    await transaction.begin();

    await new sql.Request(transaction)
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .query(`
        DELETE FROM ChiTietKiemKe WHERE dot_kiem_ke_id = @dot_kiem_ke_id;
        DELETE FROM KiemKeGuiCap WHERE dot_kiem_ke_id = @dot_kiem_ke_id;
        DELETE FROM KiemKePhanCong WHERE dot_kiem_ke_id = @dot_kiem_ke_id;
      `);

    const assignmentResult = await new sql.Request(transaction)
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .query(`
        ;WITH PhanCongMoiNhat AS
        (
          SELECT
            pc.trang_bi_id,
            pc.nhan_vien_id,
            ROW_NUMBER() OVER
            (
              PARTITION BY pc.trang_bi_id
              ORDER BY pc.phan_cong_id DESC
            ) AS thu_tu
          FROM PhanCongTrangBi pc
          INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = pc.trang_bi_id
          WHERE pc.trang_thai = 1
        )
        INSERT INTO KiemKePhanCong
        (
          dot_kiem_ke_id,
          trang_bi_id,
          nhan_vien_id
        )
        OUTPUT INSERTED.kiem_ke_phan_cong_id
        SELECT
          @dot_kiem_ke_id,
          trang_bi_id,
          nhan_vien_id
        FROM PhanCongMoiNhat
        WHERE thu_tu = 1
      `);

    if (assignmentResult.recordset.length === 0) {
      const error = new Error(
        "Chưa có trang bị nào được phân công cho nhân viên kỹ thuật để ban hành."
      );
      error.status = 400;
      throw error;
    }

    await new sql.Request(transaction)
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("nguoi_tao_id", sql.Int, req.user.user_id)
      .input("loai_thong_bao", sql.NVarChar, "KIEM_KE_MOI")
      .input("tieu_de", sql.NVarChar, `Đợt kiểm kê mới: ${session.ten_dot}`)
      .input(
        "noi_dung",
        sql.NVarChar,
        `Đợt ${session.ma_dot} đã được ban hành. Thời gian từ ` +
          `${formatDateISO(session.tu_ngay)} đến ${formatDateISO(session.den_ngay)}. ` +
          `Hạn hoàn thành: ${formatDateISO(session.han_hoan_thanh)}.`
      )
      .query(`
        UPDATE DotKiemKe
        SET trang_thai = N'Đang kiểm kê'
        WHERE dot_kiem_ke_id = @dot_kiem_ke_id
          AND trang_thai = N'Nháp';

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
        SELECT DISTINCT
          nd.user_id,
          @loai_thong_bao,
          @tieu_de,
          @noi_dung,
          @dot_kiem_ke_id,
          N'DotKiemKe',
          0
        FROM NguoiDung nd
        INNER JOIN VaiTro vt ON vt.vai_tro_id = nd.vai_tro_id
        WHERE nd.trang_thai = 1
          AND nd.user_id <> @nguoi_tao_id
          AND
          (
            (
              vt.ten_vai_tro = N'Nhân viên kỹ thuật'
              AND EXISTS
              (
                SELECT 1 FROM KiemKePhanCong kkpc
                WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
                  AND kkpc.nhan_vien_id = nd.user_id
              )
            )
            OR
            (
              vt.ten_vai_tro = N'Trưởng ngành'
              AND EXISTS
              (
                SELECT 1
                FROM KiemKePhanCong kkpc
                INNER JOIN TrangBiKyThuat tb
                  ON tb.trang_bi_id = kkpc.trang_bi_id
                WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
                  AND tb.nganh_id = nd.nganh_id
              )
            )
            OR
            (
              vt.ten_vai_tro = N'Thuyền trưởng'
              AND EXISTS
              (
                SELECT 1
                FROM KiemKePhanCong kkpc
                INNER JOIN TrangBiKyThuat tb
                  ON tb.trang_bi_id = kkpc.trang_bi_id
                WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
                  AND tb.tau_id = nd.tau_id
              )
            )
            OR
            (
              vt.ten_vai_tro = N'Nghiệp vụ hải đội'
              AND EXISTS
              (
                SELECT 1
                FROM KiemKePhanCong kkpc
                INNER JOIN TrangBiKyThuat tb
                  ON tb.trang_bi_id = kkpc.trang_bi_id
                INNER JOIN Tau t ON t.tau_id = tb.tau_id
                WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
                  AND t.hai_doi_id = nd.hai_doi_id
              )
            )
          )
      `);

    await transaction.commit();
    transaction = null;

    return res.json({
      success: true,
      message:
        "Đã ban hành đợt kiểm kê và gửi thông báo tới các đơn vị tham gia."
    });
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Giữ lỗi nghiệp vụ ban đầu.
      }
    }
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.get("/:id/danhsach-trangbi", async (req, res) => {
  try {
    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const session = await getAccessibleSession(
      pool,
      sessionId,
      req.user,
      req.audienceKey
    );

    if (!session) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đợt kiểm kê trong phạm vi được phép."
      });
    }

    const equipmentCondition = getEquipmentScopeCondition(req.audienceKey);
    const result = await applyUserInputs(
      pool.request().input("dot_kiem_ke_id", sql.Int, sessionId),
      req.user
    ).query(`
      SELECT
        tb.trang_bi_id,
        tb.ma_trang_bi,
        tb.ten_trang_bi,
        tb.loai_trang_bi,
        t.ten_tau,
        n.ten_nganh,
        nv.ho_ten AS nguoi_phu_trach,
        ct.chi_tiet_kiem_ke_id,
        ISNULL(ct.don_vi_tinh, ISNULL(km.don_vi_tinh, N'Hệ thống')) AS don_vi_tinh,
        ISNULL(ct.so_luong_so_sach, 1) AS so_luong_so_sach,
        ISNULL(ct.so_luong_thuc_te, 1) AS so_luong_thuc_te,
        ct.cap_trang_bi,
        ISNULL(ct.thua, 0) AS thua,
        ISNULL(ct.thieu, 0) AS thieu,
        ISNULL(ct.thuyet_minh, N'') AS thuyet_minh,
        ct.thoi_diem_kiem_ke
      FROM KiemKePhanCong kkpc
      INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = kkpc.trang_bi_id
      INNER JOIN NguoiDung nv ON nv.user_id = kkpc.nhan_vien_id
      LEFT JOIN Tau t ON tb.tau_id = t.tau_id
      LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
      LEFT JOIN ChiTietKiemKe ct
        ON ct.dot_kiem_ke_id = kkpc.dot_kiem_ke_id
       AND ct.trang_bi_id = tb.trang_bi_id
      OUTER APPLY
      (
        SELECT TOP 1 NULLIF(LTRIM(RTRIM(k.don_vi_tinh)), N'') AS don_vi_tinh
        FROM KhoiMay k
        WHERE k.trang_bi_id = tb.trang_bi_id
          AND NULLIF(LTRIM(RTRIM(k.don_vi_tinh)), N'') IS NOT NULL
        ORDER BY k.khoi_may_id
      ) km
      WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
        AND (${equipmentCondition})
      ORDER BY t.ten_tau, n.ten_nganh, tb.loai_trang_bi, tb.ten_trang_bi
    `);

    const workflow = await getWorkflow(
      pool,
      sessionId,
      req.user,
      req.audienceKey,
      session
    );

    return res.json({
      session,
      equipment: result.recordset,
      workflow,
      permissions: {
        can_create: req.audienceKey === "quan_tri",
        can_edit: INVENTORY_DETAIL_EDITORS.has(req.audienceKey),
        can_finalize:
          req.audienceKey === "quan_tri" && session.trang_thai !== "Nháp",
        can_edit_session:
          req.audienceKey === "quan_tri" && session.trang_thai === "Nháp",
        can_delete_session:
          req.audienceKey === "quan_tri" && session.trang_thai === "Nháp",
        can_publish:
          req.audienceKey === "quan_tri" && session.trang_thai === "Nháp"
      }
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
    const session = await getAccessibleSession(
      pool,
      sessionId,
      req.user,
      req.audienceKey
    );

    if (!session) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đợt kiểm kê trong phạm vi được phép."
      });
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
    if (!INVENTORY_DETAIL_EDITORS.has(req.audienceKey)) {
      return res.status(403).json({
        success: false,
        error: "Chỉ nhân viên kỹ thuật hoặc Trưởng ngành được nhập số liệu kiểm kê."
      });
    }

    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const equipmentId = parsePositiveInteger(req.body.trang_bi_id, "Trang bị");
    const values = {
      book: parseNonNegativeInteger(req.body.so_luong_so_sach, "Số lượng sổ sách"),
      actual: parseNonNegativeInteger(req.body.so_luong_thuc_te, "Số lượng thực tế"),
      equipmentGrade: parseEquipmentGrade(req.body.cap_trang_bi)
    };

    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const session = await getAccessibleSession(
      pool,
      sessionId,
      req.user,
      req.audienceKey
    );

    if (!session) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đợt kiểm kê trong phạm vi được phép."
      });
    }
    if (session.trang_thai === "Đã chốt") {
      return res.status(409).json({
        success: false,
        error: "Đợt kiểm kê đã chốt, không thể thay đổi số liệu."
      });
    }

    const stage = STAGE_BY_AUDIENCE[req.audienceKey];
    const target = getStageTarget(req.audienceKey, req.user);
    const equipmentPermissionCondition =
      req.audienceKey === "truong_nganh"
        ? "tb.nganh_id = @current_nganh_id"
        : "kkpc.nhan_vien_id = @current_user_id";
    const permission = await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("trang_bi_id", sql.Int, equipmentId)
      .input("current_user_id", sql.Int, req.user.user_id)
      .input("current_nganh_id", sql.Int, req.user.nganh_id || null)
      .input("cap_gui", sql.NVarChar, stage.level)
      .input("ma_doi_tuong", sql.NVarChar, target.code)
      .query(`
        SELECT
          CASE WHEN EXISTS
          (
            SELECT 1
            FROM KiemKePhanCong kkpc
            INNER JOIN TrangBiKyThuat tb
              ON tb.trang_bi_id = kkpc.trang_bi_id
            WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
              AND kkpc.trang_bi_id = @trang_bi_id
              AND ${equipmentPermissionCondition}
          ) THEN 1 ELSE 0 END AS duoc_phan_cong,
          CASE WHEN EXISTS
          (
            SELECT 1
            FROM KiemKeGuiCap
            WHERE dot_kiem_ke_id = @dot_kiem_ke_id
              AND cap_gui = @cap_gui
              AND ma_doi_tuong = @ma_doi_tuong
          ) THEN 1 ELSE 0 END AS da_gui
      `);
    const permissionRow = permission.recordset[0];

    if (!permissionRow.duoc_phan_cong) {
      return res.status(403).json({
        success: false,
        error:
          req.audienceKey === "truong_nganh"
            ? "Trưởng ngành chỉ được kiểm kê trang bị thuộc ngành của mình."
            : "Bạn chỉ được kiểm kê trang bị đang được phân công cho mình."
      });
    }
    if (permissionRow.da_gui) {
      return res.status(409).json({
        success: false,
        error:
          req.audienceKey === "truong_nganh"
            ? "Ngành đã gửi kết quả lên tàu nên không thể sửa."
            : "Kết quả đã gửi lên ngành nên không thể sửa."
      });
    }

    await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("trang_bi_id", sql.Int, equipmentId)
      .input("don_vi_tinh", sql.NVarChar, req.body.don_vi_tinh || "Hệ thống")
      .input("so_luong_so_sach", sql.Int, values.book)
      .input("so_luong_thuc_te", sql.Int, values.actual)
      .input("cap_trang_bi", sql.TinyInt, values.equipmentGrade)
      .input("thuyet_minh", sql.NVarChar, req.body.thuyet_minh || "")
      .input("nguoi_kiem_ke_id", sql.Int, req.user.user_id)
      .query(`
        MERGE ChiTietKiemKe AS target
        USING
        (
          SELECT @dot_kiem_ke_id AS dot_kiem_ke_id, @trang_bi_id AS trang_bi_id
        ) AS source
        ON target.dot_kiem_ke_id = source.dot_kiem_ke_id
          AND target.trang_bi_id = source.trang_bi_id
        WHEN MATCHED THEN
          UPDATE SET
            don_vi_tinh = @don_vi_tinh,
            so_luong_so_sach = @so_luong_so_sach,
            so_luong_thuc_te = @so_luong_thuc_te,
            cap_trang_bi = @cap_trang_bi,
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
            cap_trang_bi,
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
            @cap_trang_bi,
            @thuyet_minh,
            @nguoi_kiem_ke_id
          );
      `);

    return res.json({ success: true, message: "Đã lưu số liệu kiểm kê." });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.put("/:id/gui-cap", async (req, res) => {
  let transaction;
  try {
    if (!["nhan_vien_ky_thuat", "truong_nganh", "thuyen_truong", "hai_doi"].includes(req.audienceKey)) {
      return res.status(403).json({
        success: false,
        error: "Vai trò hiện tại không có cấp nhận tiếp theo trong quy trình."
      });
    }

    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const session = await getAccessibleSession(
      pool,
      sessionId,
      req.user,
      req.audienceKey
    );

    if (!session) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đợt kiểm kê trong phạm vi được phép."
      });
    }
    if (session.trang_thai === "Đã chốt") {
      return res.status(409).json({
        success: false,
        error: "Đợt kiểm kê đã được chốt."
      });
    }

    const workflow = await getWorkflow(
      pool,
      sessionId,
      req.user,
      req.audienceKey,
      session
    );
    if (workflow.current.da_gui) {
      return res.status(409).json({
        success: false,
        error: `${workflow.current.label} đã gửi kết quả trước đó.`
      });
    }
    if (!workflow.current.can_submit) {
      return res.status(400).json({
        success: false,
        error:
          `Chưa thể gửi: đã hoàn thành ${workflow.current.completed}/` +
          `${workflow.current.expected} nội dung bắt buộc.`
      });
    }

    const stage = STAGE_BY_AUDIENCE[req.audienceKey];
    const target = getStageTarget(req.audienceKey, req.user);
    transaction = new sql.Transaction(pool);
    await transaction.begin();

    await new sql.Request(transaction)
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("cap_gui", sql.NVarChar, stage.level)
      .input("ma_doi_tuong", sql.NVarChar, target.code)
      .input("nguoi_gui_id", sql.Int, req.user.user_id)
      .input("hai_doi_id", sql.Int, target.haiDoiId || null)
      .input("tau_id", sql.Int, target.tauId || null)
      .input("nganh_id", sql.Int, target.nganhId || null)
      .input("ghi_chu", sql.NVarChar, req.body.ghi_chu || "")
      .query(`
        INSERT INTO KiemKeGuiCap
        (
          dot_kiem_ke_id,
          cap_gui,
          ma_doi_tuong,
          nguoi_gui_id,
          hai_doi_id,
          tau_id,
          nganh_id,
          ghi_chu
        )
        VALUES
        (
          @dot_kiem_ke_id,
          @cap_gui,
          @ma_doi_tuong,
          @nguoi_gui_id,
          @hai_doi_id,
          @tau_id,
          @nganh_id,
          @ghi_chu
        )
      `);

    let recipientResult;
    let notificationTitle;
    let notificationContent;

    if (req.audienceKey === "nhan_vien_ky_thuat") {
      recipientResult = await new sql.Request(transaction)
        .input("nganh_id", sql.Int, req.user.nganh_id)
        .query(`
          SELECT nd.user_id
          FROM NguoiDung nd
          INNER JOIN VaiTro vt ON vt.vai_tro_id = nd.vai_tro_id
          WHERE nd.trang_thai = 1
            AND nd.nganh_id = @nganh_id
            AND vt.ten_vai_tro = N'Trưởng ngành'
        `);
      notificationTitle = "Kỹ thuật viên đã gửi kết quả kiểm kê";
      notificationContent =
        `${req.user.ho_ten} đã hoàn thành phần trang bị được phân công trong đợt ${session.ma_dot}.`;
    } else if (req.audienceKey === "truong_nganh") {
      recipientResult = await new sql.Request(transaction)
        .input("tau_id", sql.Int, req.user.tau_id)
        .query(`
          SELECT nd.user_id
          FROM NguoiDung nd
          INNER JOIN VaiTro vt ON vt.vai_tro_id = nd.vai_tro_id
          WHERE nd.trang_thai = 1
            AND nd.tau_id = @tau_id
            AND vt.ten_vai_tro = N'Thuyền trưởng'
        `);
      notificationTitle = "Ngành đã gửi tổng hợp kiểm kê";
      notificationContent =
        `${req.user.ten_nganh || "Ngành"} đã tổng hợp và gửi kết quả đợt ${session.ma_dot} lên tàu.`;
    } else if (req.audienceKey === "thuyen_truong") {
      recipientResult = await new sql.Request(transaction)
        .input("hai_doi_id", sql.Int, req.user.hai_doi_id)
        .query(`
          SELECT nd.user_id
          FROM NguoiDung nd
          INNER JOIN VaiTro vt ON vt.vai_tro_id = nd.vai_tro_id
          WHERE nd.trang_thai = 1
            AND nd.hai_doi_id = @hai_doi_id
            AND vt.ten_vai_tro = N'Nghiệp vụ hải đội'
        `);
      notificationTitle = "Tàu đã gửi tổng hợp kiểm kê";
      notificationContent =
        `${req.user.ten_tau || "Tàu"} đã tổng hợp và gửi kết quả đợt ${session.ma_dot} lên hải đội.`;
    } else {
      recipientResult = await new sql.Request(transaction).query(`
        SELECT nd.user_id
        FROM NguoiDung nd
        INNER JOIN VaiTro vt ON vt.vai_tro_id = nd.vai_tro_id
        WHERE nd.trang_thai = 1
          AND vt.ten_vai_tro = N'Quản trị viên'
      `);
      notificationTitle = "Hải đội đã gửi tổng hợp kiểm kê";
      notificationContent =
        `${req.user.ten_hai_doi || "Hải đội"} đã gửi kết quả đợt ${session.ma_dot} lên admin.`;
    }

    for (const recipient of recipientResult.recordset) {
      await insertNotification(new sql.Request(transaction), {
        recipientId: recipient.user_id,
        type: "KIEM_KE_CHO_TONG_HOP",
        title: notificationTitle,
        content: notificationContent,
        sessionId
      });
    }

    await transaction.commit();
    transaction = null;

    return res.json({
      success: true,
      message: `Đã ${stage.action.toLowerCase()} và gửi thông báo cho cấp nhận.`
    });
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Giữ lỗi nghiệp vụ ban đầu.
      }
    }
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.put("/:id/chot", async (req, res) => {
  try {
    if (req.audienceKey !== "quan_tri") {
      return res.status(403).json({
        success: false,
        error: "Chỉ quản trị viên được chốt đợt kiểm kê sau cùng."
      });
    }

    const sessionId = parsePositiveInteger(req.params.id, "Đợt kiểm kê");
    const pool = await connectDB();
    await ensureInventoryTables(pool);
    const session = await getAccessibleSession(
      pool,
      sessionId,
      req.user,
      req.audienceKey
    );

    if (!session) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đợt kiểm kê trong phạm vi được phép."
      });
    }
    if (session.trang_thai === "Đã chốt") {
      return res.status(409).json({
        success: false,
        error: "Đợt kiểm kê đã được chốt trước đó."
      });
    }
    if (session.trang_thai === "Nháp") {
      return res.status(409).json({
        success: false,
        error: "Phải ban hành đợt kiểm kê trước khi thực hiện và chốt."
      });
    }

    const workflow = await getWorkflow(
      pool,
      sessionId,
      req.user,
      req.audienceKey,
      session
    );
    if (!workflow.current.can_submit) {
      return res.status(400).json({
        success: false,
        error:
          `Chưa thể chốt: mới nhận ${workflow.current.completed}/` +
          `${workflow.current.expected} báo cáo hải đội.`
      });
    }

    await pool.request()
      .input("dot_kiem_ke_id", sql.Int, sessionId)
      .input("nguoi_chot_id", sql.Int, req.user.user_id)
      .input("loai_thong_bao", sql.NVarChar, "KIEM_KE_DA_CHOT")
      .input("tieu_de", sql.NVarChar, "Đợt kiểm kê đã được admin chốt")
      .input(
        "noi_dung",
        sql.NVarChar,
        `Đợt ${session.ma_dot} đã hoàn tất toàn bộ quy trình tổng hợp.`
      )
      .query(`
        UPDATE DotKiemKe
        SET
          trang_thai = N'Đã chốt',
          nguoi_chot_id = @nguoi_chot_id,
          thoi_diem_chot = GETDATE()
        WHERE dot_kiem_ke_id = @dot_kiem_ke_id;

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
        SELECT DISTINCT
          participant.user_id,
          @loai_thong_bao,
          @tieu_de,
          @noi_dung,
          @dot_kiem_ke_id,
          N'DotKiemKe',
          0
        FROM
        (
          SELECT kkpc.nhan_vien_id AS user_id
          FROM KiemKePhanCong kkpc
          WHERE kkpc.dot_kiem_ke_id = @dot_kiem_ke_id
          UNION
          SELECT kgc.nguoi_gui_id
          FROM KiemKeGuiCap kgc
          WHERE kgc.dot_kiem_ke_id = @dot_kiem_ke_id
        ) participant
        WHERE participant.user_id <> @nguoi_chot_id;
      `);

    return res.json({
      success: true,
      message:
        "Đã chốt đợt kiểm kê sau khi nhận đủ báo cáo từ các hải đội."
    });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

module.exports = router;
