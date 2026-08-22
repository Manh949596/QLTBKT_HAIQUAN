const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");
const { requireSession } = require("../middleware/auth-session");
const { ensureInventoryTables } = require("../services/inventory-schema");
const {
  syncInventoryDeadlineRemindersForUser
} = require("../services/inventory-deadline-reminders");
const {
  syncTechnicalPlanReminderForUser
} = require("../services/technical-plan-reminders");

const HISTORY_STATUSES = new Set(["all", "unread", "read"]);

function parsePositiveInteger(value, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, maximum);
}

function parseOptionalDate(value) {
  const text = String(value || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

async function ensureNotificationDependencies(pool) {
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

    IF OBJECT_ID('KeHoachBaoQuan', 'U') IS NOT NULL
      AND COL_LENGTH('KeHoachBaoQuan', 'ke_hoach_ky_thuat_id') IS NULL
    BEGIN
      ALTER TABLE KeHoachBaoQuan
      ADD ke_hoach_ky_thuat_id INT NULL;
    END;
  `);
}

function assertOwnNotificationScope(req, res) {
  const requestedUserId = Number(req.params.userId);
  if (requestedUserId !== Number(req.user?.user_id)) {
    res.status(403).json({
      success: false,
      error: "Bạn không có quyền xem thông báo của tài khoản khác."
    });
    return null;
  }
  return requestedUserId;
}

router.get("/lich-su/:userId", requireSession, async (req, res) => {
  try {
    const requestedUserId = assertOwnNotificationScope(req, res);
    if (!requestedUserId) return;

    const page = parsePositiveInteger(req.query.page, 1);
    const pageSize = parsePositiveInteger(req.query.page_size, 10, 50);
    const requestedStatus = String(req.query.trang_thai || "all").toLowerCase();
    const status = HISTORY_STATUSES.has(requestedStatus) ? requestedStatus : "all";
    const search = String(req.query.tim_kiem || "").trim().slice(0, 150);
    const type = String(req.query.loai || "").trim().slice(0, 100);
    const fromDate = parseOptionalDate(req.query.tu_ngay);
    const toDate = parseOptionalDate(req.query.den_ngay);
    const offset = (page - 1) * pageSize;

    const pool = await connectDB();
    await ensureNotificationDependencies(pool);
    const result = await pool.request()
      .input("userId", sql.Int, requestedUserId)
      .input("status", sql.VarChar, status)
      .input("search", sql.NVarChar, search)
      .input("type", sql.NVarChar, type)
      .input("fromDate", sql.Date, fromDate)
      .input("toDate", sql.Date, toDate)
      .input("offset", sql.Int, offset)
      .input("pageSize", sql.Int, pageSize)
      .query(`
        SELECT
          tb.*,
          COALESCE(kh.trang_thai, khbq.trang_thai, khbqth.trang_thai, dnsc.trang_thai) AS trang_thai_doi_tuong,
          COUNT(*) OVER() AS tong_so_loc
        FROM ThongBao tb
        LEFT JOIN KeHoachKyThuat kh
          ON tb.doi_tuong_loai IN (N'KeHoachKyThuat', N'KeHoachBaoQuanCanLap')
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
          AND (@status = 'all'
            OR (@status = 'unread' AND tb.da_xem = 0)
            OR (@status = 'read' AND tb.da_xem = 1))
          AND (@search = N'' OR tb.tieu_de LIKE N'%' + @search + N'%'
            OR tb.noi_dung LIKE N'%' + @search + N'%')
          AND (@type = N'' OR tb.loai_thong_bao = @type)
          AND (@fromDate IS NULL OR CAST(tb.ngay_tao AS DATE) >= @fromDate)
          AND (@toDate IS NULL OR CAST(tb.ngay_tao AS DATE) <= @toDate)
        ORDER BY tb.thong_bao_id DESC
        OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;

        SELECT
          COUNT(*) AS tong_so,
          SUM(CASE WHEN da_xem = 0 THEN 1 ELSE 0 END) AS chua_xem,
          SUM(CASE WHEN da_xem = 1 THEN 1 ELSE 0 END) AS da_xem
        FROM ThongBao
        WHERE nguoi_nhan_id = @userId;

        SELECT DISTINCT loai_thong_bao
        FROM ThongBao
        WHERE nguoi_nhan_id = @userId
          AND NULLIF(LTRIM(RTRIM(loai_thong_bao)), N'') IS NOT NULL
        ORDER BY loai_thong_bao;
      `);

    const items = result.recordsets[0] || [];
    const summary = result.recordsets[1]?.[0] || {};
    const total = Number(items[0]?.tong_so_loc || 0);
    res.json({
      items: items.map(({ tong_so_loc, ...item }) => item),
      summary: {
        total: Number(summary.tong_so || 0),
        unread: Number(summary.chua_xem || 0),
        read: Number(summary.da_xem || 0)
      },
      types: (result.recordsets[2] || []).map((item) => item.loai_thong_bao),
      pagination: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.max(1, Math.ceil(total / pageSize))
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get("/chi-tiet/:id", requireSession, async (req, res) => {
  try {
    const notificationId = Number(req.params.id);
    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({ success: false, error: "Thông báo không hợp lệ." });
    }

    const pool = await connectDB();
    await ensureNotificationDependencies(pool);
    const result = await pool.request()
      .input("id", sql.Int, notificationId)
      .input("userId", sql.Int, req.user.user_id)
      .query(`
        SELECT
          tb.*,
          COALESCE(kh.trang_thai, khbq.trang_thai, khbqth.trang_thai, dnsc.trang_thai) AS trang_thai_doi_tuong
        FROM ThongBao tb
        LEFT JOIN KeHoachKyThuat kh
          ON tb.doi_tuong_loai IN (N'KeHoachKyThuat', N'KeHoachBaoQuanCanLap')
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
        WHERE tb.thong_bao_id = @id
          AND tb.nguoi_nhan_id = @userId
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({ success: false, error: "Không tìm thấy thông báo." });
    }
    return res.json(result.recordset[0]);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/*
Lấy thông báo theo người dùng
*/
router.get("/:userId", requireSession, async (req, res) => {
  try {
    const requestedUserId = assertOwnNotificationScope(req, res);
    if (!requestedUserId) return;

    const pool = await connectDB();
    await ensureNotificationDependencies(pool);

    try {
      await syncTechnicalPlanReminderForUser(pool, requestedUserId);
    } catch (reminderError) {
      console.error("Không thể đồng bộ nhắc hạn kế hoạch kỹ thuật:", reminderError.message);
    }

    try {
      await ensureInventoryTables(pool);
      await syncInventoryDeadlineRemindersForUser(pool, req.user);
    } catch (reminderError) {
      console.error("Không thể đồng bộ nhắc hạn kiểm kê:", reminderError.message);
    }

    const result = await pool.request()
      .input("userId", sql.Int, requestedUserId)
      .input("onlyUnread", sql.Bit, String(req.query.chua_xem || "") === "1")
      .query(`
        SELECT 
          tb.*,
          COALESCE(kh.trang_thai, khbq.trang_thai, khbqth.trang_thai, dnsc.trang_thai) AS trang_thai_ke_hoach
        FROM ThongBao tb
        LEFT JOIN KeHoachKyThuat kh
          ON tb.doi_tuong_loai IN (N'KeHoachKyThuat', N'KeHoachBaoQuanCanLap')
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
        LEFT JOIN NguoiDung nguoi_nhan
          ON nguoi_nhan.user_id = tb.nguoi_nhan_id
        LEFT JOIN VaiTro vai_tro_nguoi_nhan
          ON vai_tro_nguoi_nhan.vai_tro_id = nguoi_nhan.vai_tro_id
        WHERE tb.nguoi_nhan_id = @userId
          AND (@onlyUnread = 0 OR tb.da_xem = 0)
          AND (
            tb.doi_tuong_loai <> N'KeHoachKyThuat'
            OR vai_tro_nguoi_nhan.ten_vai_tro IN (
              N'Quản trị viên',
              N'Admin',
              N'Lữ đoàn trưởng'
            )
            OR (
              tb.loai_thong_bao = N'KE_HOACH_DA_BAN_HANH'
              AND kh.trang_thai IN (N'Đã ban hành', N'Hoàn thành')
            )
          )
          AND (
            tb.doi_tuong_loai <> N'KeHoachBaoQuanCanLap'
            OR (
              vai_tro_nguoi_nhan.ten_vai_tro = N'Trưởng ngành'
              AND kh.trang_thai = N'Đã ban hành'
              AND NOT EXISTS (
                SELECT 1
                FROM KeHoachBaoQuan khbq_da_lap
                WHERE khbq_da_lap.ke_hoach_ky_thuat_id = tb.doi_tuong_id
                  AND khbq_da_lap.tau_id = nguoi_nhan.tau_id
                  AND khbq_da_lap.nganh_id = nguoi_nhan.nganh_id
              )
            )
          )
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
router.put("/daxem/:id", requireSession, async (req, res) => {
  try {
    const pool = await connectDB();
    const result = await pool.request()
      .input("id", sql.Int, req.params.id)
      .input("userId", sql.Int, req.user.user_id)
      .query(`
        UPDATE ThongBao
        SET da_xem = 1
        WHERE thong_bao_id = @id
          AND nguoi_nhan_id = @userId
      `);

    if (!result.rowsAffected[0]) {
      return res.status(404).json({ success: false, error: "Không tìm thấy thông báo." });
    }

    return res.json({
      success: true
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/chuaxem/:id", requireSession, async (req, res) => {
  try {
    const pool = await connectDB();
    const result = await pool.request()
      .input("id", sql.Int, req.params.id)
      .input("userId", sql.Int, req.user.user_id)
      .query(`
        UPDATE ThongBao
        SET da_xem = 0
        WHERE thong_bao_id = @id
          AND nguoi_nhan_id = @userId
      `);

    if (!result.rowsAffected[0]) {
      return res.status(404).json({ success: false, error: "Không tìm thấy thông báo." });
    }
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/daxem-tatca", requireSession, async (req, res) => {
  try {
    const pool = await connectDB();
    const result = await pool.request()
      .input("userId", sql.Int, req.user.user_id)
      .query(`
        UPDATE ThongBao
        SET da_xem = 1
        WHERE nguoi_nhan_id = @userId
          AND da_xem = 0
      `);

    return res.json({
      success: true,
      updated: Number(result.rowsAffected[0] || 0)
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
