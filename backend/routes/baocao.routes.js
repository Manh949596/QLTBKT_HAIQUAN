const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

const normalizeText = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .trim();

const toPositiveInt = (value) => {
  const numberValue = Number(value);
  return Number.isInteger(numberValue) && numberValue > 0 ? numberValue : null;
};

const formatDateInput = (value) => {
  if (!value) return null;

  const text = String(value).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
};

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

async function tableExists(pool, tableName) {
  const result = await pool.request()
    .input("table_name", sql.VarChar, tableName)
    .query("SELECT OBJECT_ID(@table_name, 'U') AS object_id");

  return Boolean(result.recordset[0]?.object_id);
}

function getScope(query) {
  const role = normalizeText(query.ten_vai_tro);
  const userId = toPositiveInt(query.user_id);
  const haiDoiId = toPositiveInt(query.hai_doi_id);
  const tauId = toPositiveInt(query.tau_id);
  const nganhId = toPositiveInt(query.nganh_id);

  if (role.includes("nhan vien ky thuat") && userId) {
    return {
      type: "nhan_vien",
      title: "Trang bị được phân công",
      description: "Nhân viên kỹ thuật chỉ xem các trang bị đang được phân công.",
      params: { userId },
      equipmentJoin: `
        INNER JOIN PhanCongTrangBi pc
          ON tb.trang_bi_id = pc.trang_bi_id
          AND pc.trang_thai = 1
          AND pc.nhan_vien_id = @user_id
      `,
      equipmentWhere: "1 = 1",
      orgWhere: "EXISTS (SELECT 1 FROM PhanCongTrangBi pc WHERE pc.trang_bi_id = tb.trang_bi_id AND pc.trang_thai = 1 AND pc.nhan_vien_id = @user_id)"
    };
  }

  if (role.includes("truong nganh") && nganhId) {
    return {
      type: "nganh",
      title: "Ngành phụ trách",
      description: "Trưởng ngành xem báo cáo trong phạm vi ngành của mình.",
      params: { nganhId },
      equipmentJoin: "",
      equipmentWhere: "tb.nganh_id = @nganh_id",
      orgWhere: "tb.nganh_id = @nganh_id"
    };
  }

  if (role.includes("thuyen truong") && tauId) {
    return {
      type: "tau",
      title: "Tàu phụ trách",
      description: "Thuyền trưởng xem toàn bộ trang bị thuộc tàu của mình.",
      params: { tauId },
      equipmentJoin: "",
      equipmentWhere: "tb.tau_id = @tau_id",
      orgWhere: "tb.tau_id = @tau_id"
    };
  }

  if (role.includes("hai doi") && haiDoiId) {
    return {
      type: "hai_doi",
      title: "Hải đội phụ trách",
      description: "Cán bộ hải đội xem dữ liệu các tàu thuộc hải đội.",
      params: { haiDoiId },
      equipmentJoin: "",
      equipmentWhere: "t.hai_doi_id = @hai_doi_id",
      orgWhere: "t.hai_doi_id = @hai_doi_id"
    };
  }

  if (nganhId) {
    return {
      type: "nganh",
      title: "Ngành phụ trách",
      description: "Báo cáo được giới hạn theo ngành gắn với tài khoản.",
      params: { nganhId },
      equipmentJoin: "",
      equipmentWhere: "tb.nganh_id = @nganh_id",
      orgWhere: "tb.nganh_id = @nganh_id"
    };
  }

  if (tauId) {
    return {
      type: "tau",
      title: "Tàu phụ trách",
      description: "Báo cáo được giới hạn theo tàu gắn với tài khoản.",
      params: { tauId },
      equipmentJoin: "",
      equipmentWhere: "tb.tau_id = @tau_id",
      orgWhere: "tb.tau_id = @tau_id"
    };
  }

  if (haiDoiId) {
    return {
      type: "hai_doi",
      title: "Hải đội phụ trách",
      description: "Báo cáo được giới hạn theo hải đội gắn với tài khoản.",
      params: { haiDoiId },
      equipmentJoin: "",
      equipmentWhere: "t.hai_doi_id = @hai_doi_id",
      orgWhere: "t.hai_doi_id = @hai_doi_id"
    };
  }

  return {
    type: "toan_don_vi",
    title: role.includes("lu doan") ? "Toàn lữ đoàn" : "Toàn hệ thống",
    description: "Tài khoản cấp quản trị/lữ đoàn xem được dữ liệu tổng hợp toàn đơn vị.",
    params: {},
    equipmentJoin: "",
    equipmentWhere: "1 = 1",
    orgWhere: "1 = 1"
  };
}

function applyScopeInputs(request, scope) {
  if (scope.params.userId) request.input("user_id", sql.Int, scope.params.userId);
  if (scope.params.haiDoiId) request.input("hai_doi_id", sql.Int, scope.params.haiDoiId);
  if (scope.params.tauId) request.input("tau_id", sql.Int, scope.params.tauId);
  if (scope.params.nganhId) request.input("nganh_id", sql.Int, scope.params.nganhId);
  return request;
}

function applyDateInputs(request, dates) {
  request.input("tu_ngay", sql.Date, dates.tuNgay);
  request.input("den_ngay", sql.Date, dates.denNgay);
  return request;
}

function getDateWhere(columnName) {
  return `
    (@tu_ngay IS NULL OR CAST(${columnName} AS DATE) >= @tu_ngay)
    AND (@den_ngay IS NULL OR CAST(${columnName} AS DATE) <= @den_ngay)
  `;
}

async function queryEquipment(pool, scope, selectSql, groupOrderSql = "") {
  const request = applyScopeInputs(pool.request(), scope);

  const result = await request.query(`
    ${selectSql}
    FROM TrangBiKyThuat tb
    LEFT JOIN Tau t ON tb.tau_id = t.tau_id
    LEFT JOIN HaiDoi hd ON t.hai_doi_id = hd.hai_doi_id
    LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
    ${scope.equipmentJoin}
    WHERE ${scope.equipmentWhere}
    ${groupOrderSql}
  `);

  return result.recordset;
}

async function queryOptionalStatus(pool, tableName, scope, dateColumn, dateRange) {
  if (!(await tableExists(pool, tableName))) return [];

  const hasDetailTable = await tableExists(pool, "ChiTietDeNghiSuaChua");
  if (scope.type === "nhan_vien" && !hasDetailTable) return [];

  const request = applyDateInputs(applyScopeInputs(pool.request(), scope), dateRange);
  let scopeCondition = "1 = 1";

  if (scope.type === "nhan_vien") {
    scopeCondition = `
      EXISTS
      (
        SELECT 1
        FROM ChiTietDeNghiSuaChua ct
        INNER JOIN PhanCongTrangBi pc
          ON ct.trang_bi_id = pc.trang_bi_id
          AND pc.trang_thai = 1
          AND pc.nhan_vien_id = @user_id
        WHERE ct.request_id = dn.request_id
      )
    `;
  } else if (scope.type === "nganh") {
    scopeCondition = hasDetailTable
      ? "(dn.nganh_id = @nganh_id OR tb.nganh_id = @nganh_id)"
      : "dn.nganh_id = @nganh_id";
  } else if (scope.type === "tau") {
    scopeCondition = "dn.tau_id = @tau_id";
  } else if (scope.type === "hai_doi") {
    scopeCondition = "(dn.hai_doi_id = @hai_doi_id OR t.hai_doi_id = @hai_doi_id)";
  }

  const detailApply = hasDetailTable
    ? `
      OUTER APPLY
      (
        SELECT TOP 1 ct.trang_bi_id
        FROM ChiTietDeNghiSuaChua ct
        WHERE ct.request_id = dn.request_id
      ) first_detail
      LEFT JOIN TrangBiKyThuat tb ON first_detail.trang_bi_id = tb.trang_bi_id
    `
    : "";

  const result = await request.query(`
    SELECT ISNULL(src.trang_thai, N'Chưa xác định') AS label, COUNT(DISTINCT src.id) AS value
    FROM
    (
      SELECT dn.request_id AS id, dn.trang_thai
      FROM ${tableName} dn
      LEFT JOIN Tau t ON dn.tau_id = t.tau_id
      LEFT JOIN HaiDoi hd ON dn.hai_doi_id = hd.hai_doi_id
      ${detailApply}
      WHERE ${getDateWhere(`dn.${dateColumn}`)}
      AND (${scopeCondition})
    ) src
    GROUP BY ISNULL(src.trang_thai, N'Chưa xác định')
    ORDER BY value DESC, label ASC
  `);

  return result.recordset;
}

async function queryKeHoachKyThuat(pool, scope, dateRange) {
  const hasPlan = await tableExists(pool, "KeHoachKyThuat");
  if (!hasPlan) return [];

  const hasWork = await tableExists(pool, "CongViecKeHoach");
  const request = applyDateInputs(applyScopeInputs(pool.request(), scope), dateRange);

  let whereScope = "1 = 1";

  if (scope.type !== "toan_don_vi") {
    if (!hasWork) return [];

    if (scope.type === "nhan_vien") {
      whereScope = `
        EXISTS
        (
          SELECT 1
          FROM CongViecKeHoach cv
          INNER JOIN TrangBiKyThuat tb ON cv.nganh_id = tb.nganh_id
          INNER JOIN PhanCongTrangBi pc
            ON tb.trang_bi_id = pc.trang_bi_id
            AND pc.trang_thai = 1
            AND pc.nhan_vien_id = @user_id
          WHERE cv.plan_id = kh.plan_id
        )
      `;
    } else if (scope.type === "nganh") {
      whereScope = "EXISTS (SELECT 1 FROM CongViecKeHoach cv WHERE cv.plan_id = kh.plan_id AND cv.nganh_id = @nganh_id)";
    } else if (scope.type === "tau") {
      whereScope = "EXISTS (SELECT 1 FROM CongViecKeHoach cv WHERE cv.plan_id = kh.plan_id AND cv.tau_id = @tau_id)";
    } else if (scope.type === "hai_doi") {
      whereScope = "EXISTS (SELECT 1 FROM CongViecKeHoach cv WHERE cv.plan_id = kh.plan_id AND cv.hai_doi_id = @hai_doi_id)";
    }
  }

  const result = await request.query(`
    SELECT ISNULL(kh.trang_thai, N'Chưa xác định') AS label, COUNT(*) AS value
    FROM KeHoachKyThuat kh
    WHERE ${getDateWhere("kh.ngay_tao")}
    AND (${whereScope})
    GROUP BY ISNULL(kh.trang_thai, N'Chưa xác định')
    ORDER BY value DESC, label ASC
  `);

  return result.recordset;
}

async function queryKeHoachBaoQuan(pool, scope, dateRange) {
  if (!(await tableExists(pool, "KeHoachBaoQuan"))) return [];

  const hasDetailTable = await tableExists(pool, "ChiTietKeHoachBaoQuan");
  if (scope.type === "nhan_vien" && !hasDetailTable) return [];

  const request = applyDateInputs(applyScopeInputs(pool.request(), scope), dateRange);
  let whereScope = "1 = 1";

  if (scope.type === "nhan_vien") {
    whereScope = `
      EXISTS
      (
        SELECT 1
        FROM ChiTietKeHoachBaoQuan ct
        INNER JOIN PhanCongTrangBi pc
          ON ct.trang_bi_id = pc.trang_bi_id
          AND pc.trang_thai = 1
          AND pc.nhan_vien_id = @user_id
        WHERE ct.plan_id = kh.plan_id
      )
    `;
  } else if (scope.type === "nganh") {
    whereScope = "kh.nganh_id = @nganh_id";
  } else if (scope.type === "tau") {
    whereScope = "kh.tau_id = @tau_id";
  } else if (scope.type === "hai_doi") {
    whereScope = "EXISTS (SELECT 1 FROM Tau t WHERE t.tau_id = kh.tau_id AND t.hai_doi_id = @hai_doi_id)";
  }

  const result = await request.query(`
    SELECT ISNULL(kh.trang_thai, N'Chưa xác định') AS label, COUNT(*) AS value
    FROM KeHoachBaoQuan kh
    WHERE ${getDateWhere("kh.ngay_tao")}
    AND (${whereScope})
    GROUP BY ISNULL(kh.trang_thai, N'Chưa xác định')
    ORDER BY value DESC, label ASC
  `);

  return result.recordset;
}

router.get("/tongquan", async (req, res) => {
  try {
    const pool = await connectDB();
    await ensurePhanCongTable(pool);

    const scope = getScope(req.query);
    const dateRange = {
      tuNgay: formatDateInput(req.query.tu_ngay),
      denNgay: formatDateInput(req.query.den_ngay)
    };

    const totals = await queryEquipment(pool, scope, `
      SELECT
        COUNT(DISTINCT hd.hai_doi_id) AS tong_hai_doi,
        COUNT(DISTINCT t.tau_id) AS tong_tau,
        COUNT(DISTINCT n.nganh_id) AS tong_nganh,
        COUNT(*) AS tong_trang_bi
    `);

    const equipmentByStatus = await queryEquipment(pool, scope, `
      SELECT ISNULL(NULLIF(LTRIM(RTRIM(tb.tinh_trang)), N''), N'Chưa cập nhật') AS label, COUNT(*) AS value
    `, `
      GROUP BY ISNULL(NULLIF(LTRIM(RTRIM(tb.tinh_trang)), N''), N'Chưa cập nhật')
      ORDER BY value DESC, label ASC
    `);

    const equipmentByType = await queryEquipment(pool, scope, `
      SELECT ISNULL(NULLIF(LTRIM(RTRIM(tb.loai_trang_bi)), N''), N'Chưa phân loại') AS label, COUNT(*) AS value
    `, `
      GROUP BY ISNULL(NULLIF(LTRIM(RTRIM(tb.loai_trang_bi)), N''), N'Chưa phân loại')
      ORDER BY value DESC, label ASC
    `);

    const equipmentByOrg = await queryEquipment(pool, scope, `
      SELECT
        ISNULL(hd.ten_hai_doi, N'Chưa xác định') AS ten_hai_doi,
        ISNULL(t.ten_tau, N'Chưa xác định') AS ten_tau,
        ISNULL(n.ten_nganh, N'Chưa xác định') AS ten_nganh,
        COUNT(*) AS tong_so
    `, `
      GROUP BY ISNULL(hd.ten_hai_doi, N'Chưa xác định'), ISNULL(t.ten_tau, N'Chưa xác định'), ISNULL(n.ten_nganh, N'Chưa xác định')
      ORDER BY ten_hai_doi ASC, ten_tau ASC, ten_nganh ASC
    `);

    const inventoryRows = await queryEquipment(pool, scope, `
      SELECT
        ISNULL(NULLIF(LTRIM(RTRIM(tb.loai_trang_bi)), N''), N'CHƯA PHÂN LOẠI') AS nhom_trang_bi,
        ISNULL(NULLIF(LTRIM(RTRIM(tb.ma_trang_bi)), N''), N'Chưa có mã') AS ma_so,
        ISNULL(NULLIF(LTRIM(RTRIM(tb.ten_trang_bi)), N''), N'Chưa có tên') AS ten_trang_bi,
        N'HT' AS don_vi_tinh,
        COUNT(*) AS so_luong_so_sach,
        COUNT(*) AS tong_so_kiem_tra,
        SUM(CASE WHEN LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%tốt%' OR LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%bình thường%' THEN 1 ELSE 0 END) AS cap_1,
        SUM(CASE WHEN LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%bảo dưỡng%' THEN 1 ELSE 0 END) AS cap_2,
        SUM(CASE WHEN LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%hỏng%' OR LOWER(ISNULL(tb.tinh_trang, N'')) LIKE N'%sửa chữa%' THEN 1 ELSE 0 END) AS cap_3,
        0 AS cap_4,
        0 AS cap_5,
        CASE WHEN COUNT(*) > COUNT(*) THEN COUNT(*) - COUNT(*) ELSE 0 END AS thua,
        CASE WHEN COUNT(*) < COUNT(*) THEN COUNT(*) - COUNT(*) ELSE 0 END AS thieu,
        MAX(NULLIF(LTRIM(RTRIM(tb.ghi_chu)), N'')) AS thuyet_minh
    `, `
      GROUP BY
        ISNULL(NULLIF(LTRIM(RTRIM(tb.loai_trang_bi)), N''), N'CHƯA PHÂN LOẠI'),
        ISNULL(NULLIF(LTRIM(RTRIM(tb.ma_trang_bi)), N''), N'Chưa có mã'),
        ISNULL(NULLIF(LTRIM(RTRIM(tb.ten_trang_bi)), N''), N'Chưa có tên')
      ORDER BY nhom_trang_bi ASC, ten_trang_bi ASC
    `);

    const repairByStatus = await queryOptionalStatus(
      pool,
      "DeNghiSuaChua",
      scope,
      "ngay_de_nghi",
      dateRange
    );

    const keHoachKyThuatByStatus = await queryKeHoachKyThuat(pool, scope, dateRange);
    const keHoachBaoQuanByStatus = await queryKeHoachBaoQuan(pool, scope, dateRange);

    res.json({
      scope: {
        type: scope.type,
        title: scope.title,
        description: scope.description
      },
      filters: dateRange,
      totals: totals[0] || {
        tong_hai_doi: 0,
        tong_tau: 0,
        tong_nganh: 0,
        tong_trang_bi: 0
      },
      equipmentByStatus,
      equipmentByType,
      equipmentByOrg,
      repairByStatus,
      keHoachKyThuatByStatus,
      keHoachBaoQuanByStatus,
      inventoryRows
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

module.exports = router;
