const express = require("express");

const { connectDB, sql } = require("../config/db");
const { requireSession } = require("../middleware/auth-session");
const { ensureInventoryTables } = require("../services/inventory-schema");
const {
  AUDIENCE_PROFILES,
  applyScopeInputs,
  getAudienceKey,
  getInventoryScopeCondition,
  getMaintenanceScopeCondition,
  getRepairScopeCondition,
  getReportScope
} = require("../services/report-scope");

const router = express.Router();

const STALE_REPAIR_DAYS = 7;

const KPI_DEFINITIONS = {
  tot: "Tốt: tình trạng hiện tại chứa “Tốt”, “Bình thường” hoặc “Ổn định”.",
  hong: "Hỏng: tình trạng chứa “Hỏng”, “Lỗi”, “Không hoạt động”, “Chờ sửa” hoặc “Đang sửa”.",
  qua_han: "Quá hạn: kế hoạch đã qua ngày kết thúc nhưng vẫn còn nội dung chưa nhập kết quả.",
  hoan_thanh: "Hoàn thành: nội dung bảo quản đã có kết quả thực hiện hoặc đề nghị sửa chữa ở trạng thái “Đã sửa chữa xong”.",
  ton_dong: `Tồn đọng: hồ sơ chưa hoàn thành và chưa bị từ chối; “lâu ngày” là tồn quá ${STALE_REPAIR_DAYS} ngày.`
};

const GOOD_STATUS_SQL = `(
  LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%tốt%'
  OR LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%bình thường%'
  OR LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%ổn định%'
)`;

const BROKEN_STATUS_SQL = `(
  LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%hỏng%'
  OR LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%lỗi%'
  OR LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%không hoạt động%'
  OR LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%chờ sửa%'
  OR LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%đang sửa%'
)`;

function parseDate(value, fieldName) {
  if (!value) return null;
  const text = String(value).trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const error = new Error(`${fieldName} không đúng định dạng YYYY-MM-DD.`);
    error.status = 400;
    throw error;
  }

  return text;
}

function getDateRange(query) {
  const dateRange = {
    tuNgay: parseDate(query.tu_ngay, "Từ ngày"),
    denNgay: parseDate(query.den_ngay, "Đến ngày")
  };

  if (dateRange.tuNgay && dateRange.denNgay && dateRange.tuNgay > dateRange.denNgay) {
    const error = new Error("Từ ngày không được lớn hơn đến ngày.");
    error.status = 400;
    throw error;
  }

  return dateRange;
}

function applyDateInputs(request, dateRange) {
  request.input("tu_ngay", sql.Date, dateRange.tuNgay);
  request.input("den_ngay", sql.Date, dateRange.denNgay);
  return request;
}

async function tableExists(pool, tableName) {
  const result = await pool.request()
    .input("table_name", sql.VarChar, tableName)
    .query("SELECT OBJECT_ID(@table_name, 'U') AS object_id");

  return Boolean(result.recordset[0]?.object_id);
}

async function ensurePhanCongTable(pool) {
  await pool.request().query(`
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
        FOREIGN KEY (trang_bi_id) REFERENCES TrangBiKyThuat(trang_bi_id),
        FOREIGN KEY (nhan_vien_id) REFERENCES NguoiDung(user_id),
        FOREIGN KEY (nguoi_phan_cong_id) REFERENCES NguoiDung(user_id)
      )
    END
  `);
}

async function queryOrganizationTotals(pool, scope) {
  if (scope.type === "toan_don_vi") {
    const result = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM HaiDoi) AS tong_hai_doi,
        (SELECT COUNT(*) FROM Tau) AS tong_tau,
        (SELECT COUNT(*) FROM Nganh) AS tong_nganh
    `);
    return result.recordset[0];
  }

  if (scope.type === "hai_doi") {
    const result = await applyScopeInputs(pool.request(), scope).query(`
      SELECT
        1 AS tong_hai_doi,
        (SELECT COUNT(*) FROM Tau WHERE hai_doi_id = @hai_doi_id) AS tong_tau,
        (
          SELECT COUNT(*)
          FROM Nganh n
          INNER JOIN Tau t ON n.tau_id = t.tau_id
          WHERE t.hai_doi_id = @hai_doi_id
        ) AS tong_nganh
    `);
    return result.recordset[0];
  }

  if (scope.type === "tau") {
    const result = await applyScopeInputs(pool.request(), scope).query(`
      SELECT
        1 AS tong_hai_doi,
        1 AS tong_tau,
        (SELECT COUNT(*) FROM Nganh WHERE tau_id = @tau_id) AS tong_nganh
    `);
    return result.recordset[0];
  }

  if (scope.type === "nganh") {
    return { tong_hai_doi: 1, tong_tau: 1, tong_nganh: 1 };
  }

  return { tong_hai_doi: 0, tong_tau: 0, tong_nganh: 0 };
}

async function queryEquipment(pool, scope) {
  const request = applyScopeInputs(pool.request(), scope);
  const summaryResult = await request.query(`
    SELECT
      COUNT(DISTINCT tb.trang_bi_id) AS tong_trang_bi,
      COUNT(DISTINCT CASE WHEN ${GOOD_STATUS_SQL} THEN tb.trang_bi_id END) AS tot,
      COUNT(DISTINCT CASE WHEN ${BROKEN_STATUS_SQL} THEN tb.trang_bi_id END) AS hong,
      COUNT(DISTINCT CASE
        WHEN NOT ${GOOD_STATUS_SQL} AND NOT ${BROKEN_STATUS_SQL}
        THEN tb.trang_bi_id
      END) AS khac,
      COUNT(DISTINCT CASE WHEN pc.trang_bi_id IS NULL THEN tb.trang_bi_id END) AS chua_phan_cong
    FROM TrangBiKyThuat tb
    LEFT JOIN Tau t ON tb.tau_id = t.tau_id
    LEFT JOIN PhanCongTrangBi pc
      ON pc.trang_bi_id = tb.trang_bi_id
     AND pc.trang_thai = 1
    ${scope.equipmentJoin}
    WHERE ${scope.equipmentWhere}
  `);

  const statusResult = await applyScopeInputs(pool.request(), scope).query(`
    SELECT
      ISNULL(NULLIF(LTRIM(RTRIM(tb.tinh_trang)), N''), N'Chưa cập nhật') AS label,
      COUNT(DISTINCT tb.trang_bi_id) AS value
    FROM TrangBiKyThuat tb
    LEFT JOIN Tau t ON tb.tau_id = t.tau_id
    ${scope.equipmentJoin}
    WHERE ${scope.equipmentWhere}
    GROUP BY ISNULL(NULLIF(LTRIM(RTRIM(tb.tinh_trang)), N''), N'Chưa cập nhật')
    ORDER BY value DESC, label
  `);

  const typeResult = await applyScopeInputs(pool.request(), scope).query(`
    SELECT
      ISNULL(NULLIF(LTRIM(RTRIM(tb.loai_trang_bi)), N''), N'Chưa phân loại') AS label,
      COUNT(DISTINCT tb.trang_bi_id) AS value
    FROM TrangBiKyThuat tb
    LEFT JOIN Tau t ON tb.tau_id = t.tau_id
    ${scope.equipmentJoin}
    WHERE ${scope.equipmentWhere}
    GROUP BY ISNULL(NULLIF(LTRIM(RTRIM(tb.loai_trang_bi)), N''), N'Chưa phân loại')
    ORDER BY value DESC, label
  `);

  return {
    summary: summaryResult.recordset[0] || {},
    byStatus: statusResult.recordset,
    byType: typeResult.recordset
  };
}

async function queryRepairs(pool, scope, dateRange) {
  if (
    !(await tableExists(pool, "DeNghiSuaChua")) ||
    !(await tableExists(pool, "ChiTietDeNghiSuaChua"))
  ) {
    return { summary: {}, byStatus: [] };
  }

  const scopeCondition = getRepairScopeCondition(scope);
  const request = applyDateInputs(applyScopeInputs(pool.request(), scope), dateRange);
  request.input("stale_days", sql.Int, STALE_REPAIR_DAYS);

  const result = await request.query(`
    SELECT
      COUNT(DISTINCT dn.request_id) AS tong_so,
      COUNT(DISTINCT CASE
        WHEN dn.trang_thai = N'Đã sửa chữa xong' THEN dn.request_id
      END) AS hoan_thanh,
      COUNT(DISTINCT CASE
        WHEN dn.trang_thai NOT IN (N'Đã sửa chữa xong', N'Từ chối') THEN dn.request_id
      END) AS ton_dong,
      COUNT(DISTINCT CASE
        WHEN dn.trang_thai NOT IN (N'Đã sửa chữa xong', N'Từ chối')
         AND DATEDIFF(DAY, dn.ngay_de_nghi, GETDATE()) > @stale_days
        THEN dn.request_id
      END) AS ton_lau_ngay
    FROM DeNghiSuaChua dn
    WHERE (@tu_ngay IS NULL OR CAST(dn.ngay_de_nghi AS DATE) >= @tu_ngay)
      AND (@den_ngay IS NULL OR CAST(dn.ngay_de_nghi AS DATE) <= @den_ngay)
      AND (${scopeCondition})
  `);

  const statusResult = await applyDateInputs(
    applyScopeInputs(pool.request(), scope),
    dateRange
  ).query(`
    SELECT
      ISNULL(NULLIF(LTRIM(RTRIM(dn.trang_thai)), N''), N'Chưa xác định') AS label,
      COUNT(DISTINCT dn.request_id) AS value
    FROM DeNghiSuaChua dn
    WHERE (@tu_ngay IS NULL OR CAST(dn.ngay_de_nghi AS DATE) >= @tu_ngay)
      AND (@den_ngay IS NULL OR CAST(dn.ngay_de_nghi AS DATE) <= @den_ngay)
      AND (${scopeCondition})
    GROUP BY ISNULL(NULLIF(LTRIM(RTRIM(dn.trang_thai)), N''), N'Chưa xác định')
    ORDER BY value DESC, label
  `);

  return {
    summary: result.recordset[0] || {},
    byStatus: statusResult.recordset
  };
}

async function queryMaintenance(pool, scope, dateRange) {
  if (
    !(await tableExists(pool, "KeHoachBaoQuan")) ||
    !(await tableExists(pool, "ChiTietKeHoachBaoQuan"))
  ) {
    return { summary: {}, byStatus: [] };
  }

  const scopeCondition = getMaintenanceScopeCondition(scope);
  const request = applyDateInputs(applyScopeInputs(pool.request(), scope), dateRange);
  const result = await request.query(`
    WITH scoped_plans AS
    (
      SELECT kh.*
      FROM KeHoachBaoQuan kh
      WHERE (@tu_ngay IS NULL OR kh.den_ngay >= @tu_ngay)
        AND (@den_ngay IS NULL OR kh.tu_ngay <= @den_ngay)
        AND (${scopeCondition})
    ),
    detail_summary AS
    (
      SELECT
        ct.plan_id,
        COUNT(*) AS tong_noi_dung,
        SUM(CASE
          WHEN NULLIF(LTRIM(RTRIM(ISNULL(ct.ket_qua, N''))), N'') IS NOT NULL
          THEN 1 ELSE 0
        END) AS noi_dung_hoan_thanh,
        SUM(CASE
          WHEN NULLIF(LTRIM(RTRIM(ISNULL(ct.ket_qua, N''))), N'') IS NULL
          THEN 1 ELSE 0
        END) AS noi_dung_chua_hoan_thanh
      FROM ChiTietKeHoachBaoQuan ct
      INNER JOIN scoped_plans sp ON sp.plan_id = ct.plan_id
      GROUP BY ct.plan_id
    )
    SELECT
      COUNT(*) AS tong_ke_hoach,
      SUM(CASE WHEN sp.trang_thai = N'Đã phê duyệt' THEN 1 ELSE 0 END) AS da_phe_duyet,
      SUM(CASE
        WHEN sp.trang_thai NOT IN (N'Đã phê duyệt', N'Từ chối') THEN 1 ELSE 0
      END) AS cho_xu_ly,
      SUM(CASE
        WHEN sp.den_ngay < CAST(GETDATE() AS DATE)
         AND ISNULL(ds.noi_dung_chua_hoan_thanh, 0) > 0
        THEN 1 ELSE 0
      END) AS qua_han,
      ISNULL(SUM(ds.tong_noi_dung), 0) AS tong_noi_dung,
      ISNULL(SUM(ds.noi_dung_hoan_thanh), 0) AS noi_dung_hoan_thanh
    FROM scoped_plans sp
    LEFT JOIN detail_summary ds ON sp.plan_id = ds.plan_id
  `);

  const statusResult = await applyDateInputs(
    applyScopeInputs(pool.request(), scope),
    dateRange
  ).query(`
    SELECT
      ISNULL(NULLIF(LTRIM(RTRIM(kh.trang_thai)), N''), N'Chưa xác định') AS label,
      COUNT(*) AS value
    FROM KeHoachBaoQuan kh
    WHERE (@tu_ngay IS NULL OR kh.den_ngay >= @tu_ngay)
      AND (@den_ngay IS NULL OR kh.tu_ngay <= @den_ngay)
      AND (${scopeCondition})
    GROUP BY ISNULL(NULLIF(LTRIM(RTRIM(kh.trang_thai)), N''), N'Chưa xác định')
    ORDER BY value DESC, label
  `);

  return {
    summary: result.recordset[0] || {},
    byStatus: statusResult.recordset
  };
}

async function queryTechnicalPlans(pool, scope, dateRange) {
  if (
    !(await tableExists(pool, "KeHoachKyThuat")) ||
    !(await tableExists(pool, "CongViecKeHoach"))
  ) {
    return [];
  }

  let condition = "1 = 1";
  if (scope.type === "nhan_vien") {
    condition = `EXISTS (
      SELECT 1 FROM CongViecKeHoach cv
      WHERE cv.plan_id = kh.plan_id
        AND cv.nguoi_phu_trach_id = @user_id
    )`;
  } else if (scope.type === "nganh") {
    condition = `EXISTS (
      SELECT 1 FROM CongViecKeHoach cv
      WHERE cv.plan_id = kh.plan_id AND cv.nganh_id = @nganh_id
    )`;
  } else if (scope.type === "tau") {
    condition = `EXISTS (
      SELECT 1 FROM CongViecKeHoach cv
      WHERE cv.plan_id = kh.plan_id AND cv.tau_id = @tau_id
    )`;
  } else if (scope.type === "hai_doi") {
    condition = `EXISTS (
      SELECT 1 FROM CongViecKeHoach cv
      WHERE cv.plan_id = kh.plan_id AND cv.hai_doi_id = @hai_doi_id
    )`;
  }

  const result = await applyDateInputs(
    applyScopeInputs(pool.request(), scope),
    dateRange
  ).query(`
    SELECT
      ISNULL(NULLIF(LTRIM(RTRIM(kh.trang_thai)), N''), N'Chưa xác định') AS label,
      COUNT(*) AS value
    FROM KeHoachKyThuat kh
    WHERE (@tu_ngay IS NULL OR kh.den_ngay >= @tu_ngay)
      AND (@den_ngay IS NULL OR kh.tu_ngay <= @den_ngay)
      AND (${condition})
    GROUP BY ISNULL(NULLIF(LTRIM(RTRIM(kh.trang_thai)), N''), N'Chưa xác định')
    ORDER BY value DESC, label
  `);

  return result.recordset;
}

async function queryActivities(pool, scope, dateRange) {
  const hasLogs = await tableExists(pool, "NhatKyMoMay");
  const hasMeasurements = await tableExists(pool, "LanDoThongSo");

  let logs = { so_lan_mo_may: 0, so_lan_phat_hien_hong: 0, tong_gio: 0 };
  let measurements = { so_lan_do: 0 };

  if (hasLogs) {
    const result = await applyDateInputs(
      applyScopeInputs(pool.request(), scope),
      dateRange
    ).query(`
      SELECT
        COUNT(*) AS so_lan_mo_may,
        SUM(CASE
          WHEN NULLIF(LTRIM(RTRIM(ISNULL(nk.hong_hoc_phat_hien, N''))), N'') IS NOT NULL
           AND LOWER(LTRIM(RTRIM(nk.hong_hoc_phat_hien))) NOT IN
             (N'không', N'không có', N'không phát hiện', N'bình thường', N'tốt')
          THEN 1 ELSE 0
        END) AS so_lan_phat_hien_hong,
        ISNULL(SUM(nk.so_gio_hoat_dong), 0) AS tong_gio
      FROM NhatKyMoMay nk
      INNER JOIN TrangBiKyThuat tb ON nk.trang_bi_id = tb.trang_bi_id
      LEFT JOIN Tau t ON tb.tau_id = t.tau_id
      ${scope.equipmentJoin}
      WHERE ${scope.equipmentWhere}
        AND (@tu_ngay IS NULL OR CAST(nk.ngay_mo_may AS DATE) >= @tu_ngay)
        AND (@den_ngay IS NULL OR CAST(nk.ngay_mo_may AS DATE) <= @den_ngay)
    `);
    logs = result.recordset[0] || logs;
  }

  if (hasMeasurements) {
    const result = await applyDateInputs(
      applyScopeInputs(pool.request(), scope),
      dateRange
    ).query(`
      SELECT COUNT(*) AS so_lan_do
      FROM LanDoThongSo ld
      INNER JOIN ThongSoKyThuat ts ON ld.thong_so_id = ts.thong_so_id
      INNER JOIN TrangBiKyThuat tb ON ts.trang_bi_id = tb.trang_bi_id
      LEFT JOIN Tau t ON tb.tau_id = t.tau_id
      ${scope.equipmentJoin}
      WHERE ${scope.equipmentWhere}
        AND (@tu_ngay IS NULL OR CAST(ld.ngay_do AS DATE) >= @tu_ngay)
        AND (@den_ngay IS NULL OR CAST(ld.ngay_do AS DATE) <= @den_ngay)
    `);
    measurements = result.recordset[0] || measurements;
  }

  return { ...logs, ...measurements };
}

async function queryReadiness(pool, scope, audienceKey) {
  let groupExpression = "ISNULL(NULLIF(LTRIM(RTRIM(tb.loai_trang_bi)), N''), N'Chưa phân loại')";

  if (audienceKey === "nhan_vien_ky_thuat") {
    groupExpression = "CONCAT(ISNULL(tb.ma_trang_bi, N''), N' - ', ISNULL(tb.ten_trang_bi, N'Chưa có tên'))";
  } else if (audienceKey === "thuyen_truong") {
    groupExpression = "ISNULL(n.ten_nganh, N'Chưa xác định ngành')";
  } else if (audienceKey === "hai_doi") {
    groupExpression = "ISNULL(t.ten_tau, N'Chưa xác định tàu')";
  } else if (audienceKey === "lu_doan" || audienceKey === "quan_tri") {
    groupExpression = "ISNULL(hd.ten_hai_doi, N'Chưa xác định hải đội')";
  }

  const result = await applyScopeInputs(pool.request(), scope).query(`
    SELECT
      ${groupExpression} AS unit_name,
      COUNT(DISTINCT tb.trang_bi_id) AS total,
      COUNT(DISTINCT CASE WHEN ${GOOD_STATUS_SQL} THEN tb.trang_bi_id END) AS good,
      COUNT(DISTINCT CASE WHEN ${BROKEN_STATUS_SQL} THEN tb.trang_bi_id END) AS broken,
      CAST(ROUND(
        100.0 * COUNT(DISTINCT CASE WHEN ${GOOD_STATUS_SQL} THEN tb.trang_bi_id END)
        / NULLIF(COUNT(DISTINCT tb.trang_bi_id), 0),
        0
      ) AS INT) AS readiness_rate
    FROM TrangBiKyThuat tb
    LEFT JOIN Tau t ON tb.tau_id = t.tau_id
    LEFT JOIN HaiDoi hd ON t.hai_doi_id = hd.hai_doi_id
    LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
    ${scope.equipmentJoin}
    WHERE ${scope.equipmentWhere}
    GROUP BY ${groupExpression}
    ORDER BY readiness_rate ASC, broken DESC, unit_name ASC
  `);

  return result.recordset;
}

async function queryAdminQuality(pool) {
  const result = await pool.request().query(`
    SELECT
      (SELECT COUNT(*) FROM NguoiDung WHERE trang_thai = 1) AS nguoi_dung_hoat_dong,
      (
        SELECT COUNT(*)
        FROM NguoiDung nd
        INNER JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
        WHERE nd.trang_thai = 1
          AND (
            (vt.ten_vai_tro IN (N'Nghiệp vụ hải đội', N'Thuyền trưởng', N'Trưởng ngành', N'Nhân viên kỹ thuật') AND nd.hai_doi_id IS NULL)
            OR (vt.ten_vai_tro IN (N'Thuyền trưởng', N'Trưởng ngành', N'Nhân viên kỹ thuật') AND nd.tau_id IS NULL)
            OR (vt.ten_vai_tro IN (N'Trưởng ngành', N'Nhân viên kỹ thuật') AND nd.nganh_id IS NULL)
          )
      ) AS tai_khoan_thieu_don_vi,
      (
        SELECT COUNT(*)
        FROM TrangBiKyThuat
        WHERE tau_id IS NULL
           OR nganh_id IS NULL
           OR NULLIF(LTRIM(RTRIM(ISNULL(ma_trang_bi, N''))), N'') IS NULL
           OR NULLIF(LTRIM(RTRIM(ISNULL(tinh_trang, N''))), N'') IS NULL
      ) AS trang_bi_thieu_du_lieu
  `);

  return result.recordset[0] || {};
}

async function queryReferenceInventory(pool, scope) {
  const result = await applyScopeInputs(pool.request(), scope).query(`
    SELECT
      tb.ma_trang_bi AS ma_so,
      tb.ten_trang_bi,
      ISNULL(NULLIF(MAX(km.don_vi_tinh), N''), N'Hệ thống') AS don_vi_tinh,
      tb.tinh_trang,
      ISNULL(t.ten_tau, N'-') AS ten_tau,
      ISNULL(n.ten_nganh, N'-') AS ten_nganh
    FROM TrangBiKyThuat tb
    LEFT JOIN Tau t ON tb.tau_id = t.tau_id
    LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
    LEFT JOIN KhoiMay km ON km.trang_bi_id = tb.trang_bi_id
    ${scope.equipmentJoin}
    WHERE ${scope.equipmentWhere}
    GROUP BY
      tb.trang_bi_id,
      tb.ma_trang_bi,
      tb.ten_trang_bi,
      tb.tinh_trang,
      t.ten_tau,
      n.ten_nganh
    ORDER BY t.ten_tau, n.ten_nganh, tb.ten_trang_bi
  `);

  return result.recordset;
}

async function queryOfficialInventory(pool, scope) {
  if (
    !(await tableExists(pool, "DotKiemKe")) ||
    !(await tableExists(pool, "ChiTietKiemKe"))
  ) {
    return null;
  }

  const condition = getInventoryScopeCondition(scope);
  const sessionResult = await applyScopeInputs(pool.request(), scope).query(`
    SELECT TOP 1
      dk.dot_kiem_ke_id,
      dk.ma_dot,
      dk.ten_dot,
      dk.tu_ngay,
      dk.den_ngay,
      dk.han_hoan_thanh,
      dk.thoi_diem_chot,
      nd.ho_ten AS nguoi_chot
    FROM DotKiemKe dk
    LEFT JOIN NguoiDung nd ON dk.nguoi_chot_id = nd.user_id
    WHERE dk.trang_thai = N'Đã chốt'
      AND (${condition})
    ORDER BY dk.thoi_diem_chot DESC, dk.dot_kiem_ke_id DESC
  `);

  const session = sessionResult.recordset[0];
  if (!session) return null;

  const detailResult = await pool.request()
    .input("dot_kiem_ke_id", sql.Int, session.dot_kiem_ke_id)
    .query(`
      SELECT
        ct.chi_tiet_kiem_ke_id,
        tb.ma_trang_bi AS ma_so,
        tb.ten_trang_bi,
        ct.don_vi_tinh,
        ct.so_luong_so_sach,
        ct.so_luong_thuc_te,
        ct.cap_trang_bi,
        ct.thua,
        ct.thieu,
        ct.thuyet_minh,
        t.ten_tau,
        n.ten_nganh
      FROM ChiTietKiemKe ct
      INNER JOIN TrangBiKyThuat tb ON ct.trang_bi_id = tb.trang_bi_id
      LEFT JOIN Tau t ON tb.tau_id = t.tau_id
      LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
      WHERE ct.dot_kiem_ke_id = @dot_kiem_ke_id
      ORDER BY t.ten_tau, n.ten_nganh, tb.loai_trang_bi, tb.ten_trang_bi
    `);

  return { session, rows: detailResult.recordset };
}

function percentage(part, total) {
  const partNumber = Number(part || 0);
  const totalNumber = Number(total || 0);
  return totalNumber > 0 ? Math.round((partNumber / totalNumber) * 100) : 0;
}

function countPendingForAudience(items, audienceKey) {
  const target = {
    thuyen_truong: "thuyền trưởng",
    hai_doi: "hải đội",
    lu_doan: "lữ đoàn"
  }[audienceKey];

  if (!target) {
    return items.reduce((sum, item) => {
      const label = String(item.label || "").toLowerCase();
      return label.includes("gửi") || label.includes("chờ")
        ? sum + Number(item.value || 0)
        : sum;
    }, 0);
  }

  return items.reduce((sum, item) => {
    const label = String(item.label || "").toLowerCase();
    return label.includes(target) && (label.includes("gửi") || label.includes("chờ"))
      ? sum + Number(item.value || 0)
      : sum;
  }, 0);
}

function card(key, label, value, tone, help) {
  return { key, label, value: Number(value || 0), tone, help };
}

function buildCards(audienceKey, data) {
  const equipment = data.equipment.summary;
  const repair = data.repairs.summary;
  const maintenance = data.maintenance.summary;
  const totals = data.totals;
  const readinessRate = percentage(equipment.tot, equipment.tong_trang_bi);
  const completionRate = percentage(
    maintenance.noi_dung_hoan_thanh,
    maintenance.tong_noi_dung
  );
  const pending = countPendingForAudience(
    [...data.repairs.byStatus, ...data.maintenance.byStatus],
    audienceKey
  );

  if (audienceKey === "nhan_vien_ky_thuat") {
    return [
      card("assigned", "Trang bị được phân công", equipment.tong_trang_bi, "primary", "Phân công còn hiệu lực"),
      card("completed", "Hoàn thành nội dung", maintenance.noi_dung_hoan_thanh, "success", `${completionRate}% nội dung trong kỳ`),
      card("overdue", "Kế hoạch quá hạn", maintenance.qua_han, "danger", "Còn nội dung chưa nhập kết quả"),
      card("repair_backlog", "Sửa chữa tồn đọng", repair.ton_dong, "warning", "Chưa hoàn thành hoặc từ chối"),
      card("measurements", "Lần đo thông số", data.activities.so_lan_do, "neutral", "Trong khoảng thời gian đã chọn")
    ];
  }

  if (audienceKey === "truong_nganh") {
    return [
      card("equipment", "Tổng trang bị", equipment.tong_trang_bi, "primary", "Thuộc ngành phụ trách"),
      card("readiness", "Mức sẵn sàng (%)", readinessRate, readinessRate >= 90 ? "success" : "warning", "Theo định nghĩa KPI tình trạng tốt"),
      card("unassigned", "Chưa phân công", equipment.chua_phan_cong, "warning", "Không có phân công kỹ thuật hiệu lực"),
      card("overdue", "Kế hoạch quá hạn", maintenance.qua_han, "danger", "Đã quá ngày kết thúc"),
      card("repair_backlog", "Sửa chữa tồn đọng", repair.ton_dong, "warning", "Hồ sơ chưa kết thúc"),
      card("completion", "Hoàn thành công việc (%)", completionRate, "success", "Nội dung đã có kết quả")
    ];
  }

  if (audienceKey === "thuyen_truong") {
    return [
      card("readiness", "Sẵn sàng toàn tàu (%)", readinessRate, readinessRate >= 90 ? "success" : "warning", "Tỷ lệ trang bị tốt"),
      card("broken", "Trang bị hỏng", equipment.hong, "danger", "Hỏng, lỗi hoặc đang/chờ sửa"),
      card("pending", "Hồ sơ chờ duyệt", pending, "warning", "Đang chờ cấp thuyền trưởng"),
      card("overdue", "Kế hoạch quá hạn", maintenance.qua_han, "danger", "Còn nội dung chưa hoàn thành"),
      card("repair_backlog", "Sửa chữa tồn đọng", repair.ton_dong, "warning", "Trong phạm vi tàu"),
      card("operation_hours", "Giờ hoạt động", data.activities.tong_gio, "neutral", "Tổng nhật ký mở máy trong kỳ")
    ];
  }

  if (audienceKey === "hai_doi") {
    return [
      card("ships", "Tổng tàu", totals.tong_tau, "primary", "Thuộc hải đội"),
      card("readiness", "Sẵn sàng hải đội (%)", readinessRate, readinessRate >= 90 ? "success" : "warning", "Tỷ lệ trang bị tốt"),
      card("broken", "Trang bị hỏng", equipment.hong, "danger", "Cần theo dõi xử lý"),
      card("pending", "Hồ sơ chờ duyệt", pending, "warning", "Đang chờ cấp hải đội"),
      card("overdue", "Kế hoạch quá hạn", maintenance.qua_han, "danger", "Theo các tàu thuộc hải đội"),
      card("repair_backlog", "Sửa chữa tồn đọng", repair.ton_dong, "warning", "Hồ sơ chưa kết thúc")
    ];
  }

  if (audienceKey === "lu_doan") {
    return [
      card("fleets", "Tổng hải đội", totals.tong_hai_doi, "primary", "Cơ cấu toàn lữ đoàn"),
      card("ships", "Tổng tàu", totals.tong_tau, "primary", "Cơ cấu toàn lữ đoàn"),
      card("readiness", "Sẵn sàng toàn đơn vị (%)", readinessRate, readinessRate >= 90 ? "success" : "warning", "Tỷ lệ trang bị tốt"),
      card("broken", "Trang bị hỏng", equipment.hong, "danger", "Điểm bất thường cần chỉ huy"),
      card("repair_backlog", "Sửa chữa tồn đọng", repair.ton_dong, "warning", "Chưa hoàn thành hoặc từ chối"),
      card("stale_repairs", "Tồn sửa chữa lâu ngày", repair.ton_lau_ngay, "danger", `Quá ${STALE_REPAIR_DAYS} ngày`)
    ];
  }

  return [
    card("active_users", "Tài khoản hoạt động", data.admin.nguoi_dung_hoat_dong, "primary", "Đang được phép đăng nhập"),
    card("missing_scope", "Tài khoản thiếu đơn vị", data.admin.tai_khoan_thieu_don_vi, "danger", "Thiếu hải đội, tàu hoặc ngành bắt buộc"),
    card("equipment", "Tổng trang bị", equipment.tong_trang_bi, "primary", "Toàn hệ thống"),
    card("missing_data", "Trang bị thiếu dữ liệu", data.admin.trang_bi_thieu_du_lieu, "danger", "Thiếu mã, đơn vị hoặc tình trạng"),
    card("unassigned", "Trang bị chưa phân công", equipment.chua_phan_cong, "warning", "Không có phân công hiệu lực"),
    card("org_units", "Đơn vị quản lý", Number(totals.tong_hai_doi || 0) + Number(totals.tong_tau || 0) + Number(totals.tong_nganh || 0), "neutral", "Hải đội, tàu và ngành")
  ];
}

function buildBreakdowns(audienceKey, data) {
  const sources = {
    equipment_status: { key: "equipment_status", title: "Trang bị theo tình trạng", items: data.equipment.byStatus },
    equipment_type: { key: "equipment_type", title: "Trang bị theo loại", items: data.equipment.byType },
    maintenance: { key: "maintenance", title: "Kế hoạch bảo quản", items: data.maintenance.byStatus },
    repairs: { key: "repairs", title: "Đề nghị sửa chữa", items: data.repairs.byStatus },
    technical_plans: { key: "technical_plans", title: "Kế hoạch kỹ thuật", items: data.technicalPlans }
  };

  const config = {
    nhan_vien_ky_thuat: ["maintenance", "repairs"],
    truong_nganh: ["equipment_status", "maintenance", "repairs"],
    thuyen_truong: ["equipment_status", "maintenance", "repairs"],
    hai_doi: ["equipment_status", "maintenance", "repairs", "technical_plans"],
    lu_doan: ["equipment_status", "maintenance", "repairs", "technical_plans"],
    quan_tri: ["equipment_status", "equipment_type"]
  };

  return config[audienceKey].map((key) => sources[key]);
}

function buildActionItems(data) {
  const items = [];

  if (Number(data.equipment.summary.hong || 0) > 0) {
    items.push({
      severity: "danger",
      title: "Trang bị hỏng cần xử lý",
      value: Number(data.equipment.summary.hong),
      description: "Rà soát đề nghị sửa chữa và người chịu trách nhiệm."
    });
  }
  if (Number(data.maintenance.summary.qua_han || 0) > 0) {
    items.push({
      severity: "danger",
      title: "Kế hoạch bảo quản quá hạn",
      value: Number(data.maintenance.summary.qua_han),
      description: "Đã quá ngày kết thúc nhưng còn nội dung chưa có kết quả."
    });
  }
  if (Number(data.repairs.summary.ton_lau_ngay || 0) > 0) {
    items.push({
      severity: "warning",
      title: "Sửa chữa tồn lâu ngày",
      value: Number(data.repairs.summary.ton_lau_ngay),
      description: `Hồ sơ chưa kết thúc sau hơn ${STALE_REPAIR_DAYS} ngày.`
    });
  }
  if (Number(data.equipment.summary.chua_phan_cong || 0) > 0) {
    items.push({
      severity: "warning",
      title: "Trang bị chưa được phân công",
      value: Number(data.equipment.summary.chua_phan_cong),
      description: "Cần gắn nhân viên kỹ thuật chịu trách nhiệm."
    });
  }

  return items;
}

router.use(requireSession);

router.get("/tongquan", async (req, res) => {
  try {
    const dateRange = getDateRange(req.query);
    const pool = await connectDB();
    await ensurePhanCongTable(pool);
    await ensureInventoryTables(pool);

    const audienceKey = getAudienceKey(req.user.ten_vai_tro);
    const audience = AUDIENCE_PROFILES[audienceKey];
    const scope = getReportScope(req.user);

    const [
      organizationTotals,
      equipment,
      repairs,
      maintenance,
      technicalPlans,
      activities,
      readiness,
      referenceInventory,
      officialInventory,
      admin
    ] = await Promise.all([
      queryOrganizationTotals(pool, scope),
      queryEquipment(pool, scope),
      queryRepairs(pool, scope, dateRange),
      queryMaintenance(pool, scope, dateRange),
      queryTechnicalPlans(pool, scope, dateRange),
      queryActivities(pool, scope, dateRange),
      queryReadiness(pool, scope, audienceKey),
      queryReferenceInventory(pool, scope),
      queryOfficialInventory(pool, scope),
      audienceKey === "quan_tri" ? queryAdminQuality(pool) : Promise.resolve({})
    ]);

    const totals = {
      ...organizationTotals,
      tong_trang_bi: Number(equipment.summary.tong_trang_bi || 0)
    };
    const reportData = {
      totals,
      equipment,
      repairs,
      maintenance,
      technicalPlans,
      activities,
      admin
    };

    return res.json({
      generatedAt: new Date().toISOString(),
      audience,
      scope: {
        type: scope.type,
        title: scope.title,
        detail: scope.detail,
        user: {
          ho_ten: req.user.ho_ten,
          ten_vai_tro: req.user.ten_vai_tro
        }
      },
      filters: dateRange,
      kpiDefinitions: KPI_DEFINITIONS,
      cards: buildCards(audienceKey, reportData),
      breakdowns: buildBreakdowns(audienceKey, reportData),
      readiness: {
        title: audience.readinessTitle,
        rows: readiness
      },
      actionItems: buildActionItems(reportData),
      referenceInventory: {
        official: false,
        title: "Tổng hợp trang bị hiện có (tham khảo)",
        warning: "Không phải biên bản kiểm kê. Số liệu này phản ánh trạng thái hiện tại và chưa có số sổ sách, số thực tế, phân cấp chất lượng hoặc thời điểm chốt.",
        rows: referenceInventory
      },
      officialInventory
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
