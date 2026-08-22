const { sql } = require("../config/db");

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

const AUDIENCE_PROFILES = {
  nhan_vien_ky_thuat: {
    key: "nhan_vien_ky_thuat",
    title: "Bàn làm việc kỹ thuật cá nhân",
    description: "Ưu tiên trang bị được phân công, công việc phải hoàn thành và hỏng hóc cần xử lý.",
    readinessTitle: "Trang bị được phân công"
  },
  truong_nganh: {
    key: "truong_nganh",
    title: "Điều hành ngành kỹ thuật",
    description: "Theo dõi sức khỏe trang bị, tiến độ bảo quản và phân công nhân lực trong ngành.",
    readinessTitle: "Mức sẵn sàng theo loại trang bị"
  },
  thuyen_truong: {
    key: "thuyen_truong",
    title: "Tổng quan kỹ thuật của tàu",
    description: "Tập trung mức sẵn sàng theo ngành, hồ sơ chờ duyệt và các điểm bất thường cần chỉ huy.",
    readinessTitle: "Mức sẵn sàng theo ngành"
  },
  hai_doi: {
    key: "hai_doi",
    title: "Giám sát kỹ thuật hải đội",
    description: "So sánh các tàu, theo dõi tiến độ, hồ sơ chờ duyệt và tồn đọng sửa chữa.",
    readinessTitle: "Mức sẵn sàng theo tàu"
  },
  lu_doan: {
    key: "lu_doan",
    title: "Tổng quan chỉ huy lữ đoàn",
    description: "Tổng hợp theo hải đội, nhấn mạnh trang bị hỏng, tồn đọng và nội dung cần quyết định.",
    readinessTitle: "Mức sẵn sàng theo hải đội"
  },
  quan_tri: {
    key: "quan_tri",
    title: "Kiểm soát dữ liệu hệ thống",
    description: "Theo dõi chất lượng dữ liệu, phân công và cấu trúc đơn vị; không thay thế báo cáo chỉ huy.",
    readinessTitle: "Chất lượng dữ liệu theo đơn vị"
  }
};

function getAudienceKey(roleName) {
  const role = normalizeText(roleName);

  if (role.includes("nhan vien ky thuat")) return "nhan_vien_ky_thuat";
  if (role.includes("truong nganh")) return "truong_nganh";
  if (role.includes("thuyen truong")) return "thuyen_truong";
  if (role.includes("hai doi")) return "hai_doi";
  if (role.includes("lu doan")) return "lu_doan";
  return "quan_tri";
}

function requirePositiveId(value, fieldName, roleName) {
  const numberValue = Number(value);
  if (!Number.isInteger(numberValue) || numberValue <= 0) {
    const error = new Error(`Tài khoản ${roleName} chưa được gắn ${fieldName}.`);
    error.status = 403;
    throw error;
  }
  return numberValue;
}

function getReportScope(user) {
  const audienceKey = getAudienceKey(user.ten_vai_tro);
  const roleName = user.ten_vai_tro || "không xác định";

  if (audienceKey === "nhan_vien_ky_thuat") {
    const userId = requirePositiveId(user.user_id, "người dùng", roleName);
    return {
      type: "nhan_vien",
      title: "Trang bị được phân công",
      detail: [user.ten_hai_doi, user.ten_tau, user.ten_nganh].filter(Boolean).join(" - "),
      params: {
        userId,
        haiDoiId: user.hai_doi_id || null,
        tauId: user.tau_id || null,
        nganhId: user.nganh_id || null
      },
      equipmentJoin: `
        INNER JOIN
        (
          SELECT DISTINCT trang_bi_id
          FROM PhanCongTrangBi
          WHERE trang_thai = 1 AND nhan_vien_id = @user_id
        ) pc_scope ON pc_scope.trang_bi_id = tb.trang_bi_id
      `,
      equipmentWhere: "1 = 1"
    };
  }

  if (audienceKey === "truong_nganh") {
    const nganhId = requirePositiveId(user.nganh_id, "ngành", roleName);
    return {
      type: "nganh",
      title: "Ngành phụ trách",
      detail: [user.ten_hai_doi, user.ten_tau, user.ten_nganh].filter(Boolean).join(" - "),
      params: {
        haiDoiId: user.hai_doi_id || null,
        tauId: user.tau_id || null,
        nganhId
      },
      equipmentJoin: "",
      equipmentWhere: "tb.nganh_id = @nganh_id"
    };
  }

  if (audienceKey === "thuyen_truong") {
    const tauId = requirePositiveId(user.tau_id, "tàu", roleName);
    return {
      type: "tau",
      title: "Tàu phụ trách",
      detail: [user.ten_hai_doi, user.ten_tau].filter(Boolean).join(" - "),
      params: {
        haiDoiId: user.hai_doi_id || null,
        tauId
      },
      equipmentJoin: "",
      equipmentWhere: "tb.tau_id = @tau_id"
    };
  }

  if (audienceKey === "hai_doi") {
    const haiDoiId = requirePositiveId(user.hai_doi_id, "hải đội", roleName);
    return {
      type: "hai_doi",
      title: "Hải đội phụ trách",
      detail: user.ten_hai_doi || "",
      params: { haiDoiId },
      equipmentJoin: "",
      equipmentWhere: "t.hai_doi_id = @hai_doi_id"
    };
  }

  return {
    type: "toan_don_vi",
    title: audienceKey === "lu_doan" ? "Toàn lữ đoàn" : "Toàn hệ thống",
    detail: user.ten_lu_doan || "Lữ đoàn 175",
    params: {},
    equipmentJoin: "",
    equipmentWhere: "1 = 1"
  };
}

function applyScopeInputs(request, scope) {
  if (scope.params.userId) request.input("user_id", sql.Int, scope.params.userId);
  if (scope.params.haiDoiId) request.input("hai_doi_id", sql.Int, scope.params.haiDoiId);
  if (scope.params.tauId) request.input("tau_id", sql.Int, scope.params.tauId);
  if (scope.params.nganhId) request.input("nganh_id", sql.Int, scope.params.nganhId);
  return request;
}

function getRepairScopeCondition(scope, alias = "dn") {
  if (scope.type === "nhan_vien") {
    return `EXISTS (
      SELECT 1
      FROM ChiTietDeNghiSuaChua ct_scope
      INNER JOIN PhanCongTrangBi pc_scope
        ON pc_scope.trang_bi_id = ct_scope.trang_bi_id
       AND pc_scope.trang_thai = 1
       AND pc_scope.nhan_vien_id = @user_id
      WHERE ct_scope.request_id = ${alias}.request_id
    )`;
  }
  if (scope.type === "nganh") return `${alias}.nganh_id = @nganh_id`;
  if (scope.type === "tau") return `${alias}.tau_id = @tau_id`;
  if (scope.type === "hai_doi") return `${alias}.hai_doi_id = @hai_doi_id`;
  return "1 = 1";
}

function getMaintenanceScopeCondition(scope, alias = "kh") {
  if (scope.type === "nhan_vien") {
    return `EXISTS (
      SELECT 1
      FROM ChiTietKeHoachBaoQuan ct_scope
      INNER JOIN PhanCongTrangBi pc_scope
        ON pc_scope.trang_bi_id = ct_scope.trang_bi_id
       AND pc_scope.trang_thai = 1
       AND pc_scope.nhan_vien_id = @user_id
      WHERE ct_scope.plan_id = ${alias}.plan_id
    )`;
  }
  if (scope.type === "nganh") return `${alias}.nganh_id = @nganh_id`;
  if (scope.type === "tau") return `${alias}.tau_id = @tau_id`;
  if (scope.type === "hai_doi") {
    return `EXISTS (
      SELECT 1 FROM Tau t_scope
      WHERE t_scope.tau_id = ${alias}.tau_id
        AND t_scope.hai_doi_id = @hai_doi_id
    )`;
  }
  return "1 = 1";
}

function getInventoryScopeCondition(scope, alias = "dk") {
  if (scope.type === "nhan_vien") {
    return `EXISTS (
      SELECT 1
      FROM KiemKePhanCong kkpc_scope
      WHERE kkpc_scope.dot_kiem_ke_id = ${alias}.dot_kiem_ke_id
        AND kkpc_scope.nhan_vien_id = @user_id
    )`;
  }
  if (scope.type === "nganh") {
    return `EXISTS (
      SELECT 1
      FROM KiemKePhanCong kkpc_scope
      INNER JOIN TrangBiKyThuat tb_scope
        ON tb_scope.trang_bi_id = kkpc_scope.trang_bi_id
      WHERE kkpc_scope.dot_kiem_ke_id = ${alias}.dot_kiem_ke_id
        AND tb_scope.nganh_id = @nganh_id
    )`;
  }
  if (scope.type === "tau") {
    return `EXISTS (
      SELECT 1
      FROM KiemKePhanCong kkpc_scope
      INNER JOIN TrangBiKyThuat tb_scope
        ON tb_scope.trang_bi_id = kkpc_scope.trang_bi_id
      WHERE kkpc_scope.dot_kiem_ke_id = ${alias}.dot_kiem_ke_id
        AND tb_scope.tau_id = @tau_id
    )`;
  }
  if (scope.type === "hai_doi") {
    return `EXISTS (
      SELECT 1
      FROM KiemKePhanCong kkpc_scope
      INNER JOIN TrangBiKyThuat tb_scope
        ON tb_scope.trang_bi_id = kkpc_scope.trang_bi_id
      INNER JOIN Tau t_scope ON t_scope.tau_id = tb_scope.tau_id
      WHERE kkpc_scope.dot_kiem_ke_id = ${alias}.dot_kiem_ke_id
        AND t_scope.hai_doi_id = @hai_doi_id
    )`;
  }
  return "1 = 1";
}

module.exports = {
  AUDIENCE_PROFILES,
  applyScopeInputs,
  getAudienceKey,
  getInventoryScopeCondition,
  getMaintenanceScopeCondition,
  getRepairScopeCondition,
  getReportScope,
  normalizeText
};
