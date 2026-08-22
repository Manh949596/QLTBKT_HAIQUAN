const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");

const SENT_CAPTAIN_STATUS = "Đã gửi Thuyền trưởng";
const SENT_HAIDOI_STATUS = "Đã gửi Hải đội";
const SENT_ADMIN_STATUS = "Đã gửi Admin";
const SENT_BRIGADE_STATUS = "Đã gửi Lữ đoàn trưởng";
const APPROVED_STATUS = "Đã phê duyệt";
const COMPLETED_STATUS = "Đã sửa chữa xong";
const REJECTED_STATUS = "Từ chối";

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .trim();

const isTruongNganh = (value) => normalizeRole(value).includes("truong nganh");
const isThuyenTruong = (value) => normalizeRole(value).includes("thuyen truong");
const isAdmin = (value) => {
  const role = normalizeRole(value);
  return role === "admin" || role.includes("quan tri");
};
const isHaiDoiApprover = (value) => {
  const role = normalizeRole(value);
  return role.includes("hai doi truong") || role.includes("nghiep vu hai doi");
};
const isLuDoanTruong = (value) => normalizeRole(value).includes("lu doan truong");

async function ensureSchema(pool) {
  await pool.request().query(`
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
        admin_phe_duyet_id INT NULL,
        ngay_admin_duyet DATETIME NULL,
        hai_doi_phe_duyet_id INT NULL,
        ngay_hai_doi_duyet DATETIME NULL,
        lu_doan_phe_duyet_id INT NULL,
        ngay_lu_doan_duyet DATETIME NULL,
        nguoi_tu_choi_id INT NULL,
        ngay_tu_choi DATETIME NULL,
        ly_do_tu_choi NVARCHAR(MAX) NULL,
        nguoi_hoan_thanh_id INT NULL,
        ngay_hoan_thanh DATETIME NULL,
        ket_qua_sua_chua NVARCHAR(MAX) NULL,
        tinh_trang_sau_sua_chua NVARCHAR(100) NULL,
        ghi_chu NVARCHAR(MAX) NULL
      );
    END;

    IF COL_LENGTH('DeNghiSuaChua', 'nguoi_hoan_thanh_id') IS NULL
      ALTER TABLE DeNghiSuaChua ADD nguoi_hoan_thanh_id INT NULL;

    IF COL_LENGTH('DeNghiSuaChua', 'ngay_hoan_thanh') IS NULL
      ALTER TABLE DeNghiSuaChua ADD ngay_hoan_thanh DATETIME NULL;

    IF COL_LENGTH('DeNghiSuaChua', 'ket_qua_sua_chua') IS NULL
      ALTER TABLE DeNghiSuaChua ADD ket_qua_sua_chua NVARCHAR(MAX) NULL;

    IF COL_LENGTH('DeNghiSuaChua', 'tinh_trang_sau_sua_chua') IS NULL
      ALTER TABLE DeNghiSuaChua ADD tinh_trang_sau_sua_chua NVARCHAR(100) NULL;

    IF COL_LENGTH('DeNghiSuaChua', 'admin_phe_duyet_id') IS NULL
      ALTER TABLE DeNghiSuaChua ADD admin_phe_duyet_id INT NULL;

    IF COL_LENGTH('DeNghiSuaChua', 'ngay_admin_duyet') IS NULL
      ALTER TABLE DeNghiSuaChua ADD ngay_admin_duyet DATETIME NULL;

    IF OBJECT_ID('ChiTietDeNghiSuaChua', 'U') IS NULL
    BEGIN
      CREATE TABLE ChiTietDeNghiSuaChua
      (
        detail_id INT IDENTITY(1,1) PRIMARY KEY,
        request_id INT NOT NULL,
        trang_bi_id INT NULL,
        stt INT NOT NULL,
        ten_trang_bi NVARCHAR(255) NOT NULL,
        tinh_trang_ky_thuat NVARCHAR(MAX) NULL,
        noi_dung_kiem_tra NVARCHAR(MAX) NULL,
        yeu_cau_sau_sua_chua NVARCHAR(MAX) NULL,
        FOREIGN KEY (request_id) REFERENCES DeNghiSuaChua(request_id)
      );
    END;

    IF OBJECT_ID('LichSuPheDuyetDeNghiSuaChua', 'U') IS NULL
    BEGIN
      CREATE TABLE LichSuPheDuyetDeNghiSuaChua
      (
        history_id INT IDENTITY(1,1) PRIMARY KEY,
        request_id INT NOT NULL,
        nguoi_thuc_hien_id INT NOT NULL,
        hanh_dong NVARCHAR(100) NOT NULL,
        trang_thai_truoc NVARCHAR(100) NULL,
        trang_thai_sau NVARCHAR(100) NULL,
        ghi_chu NVARCHAR(MAX) NULL,
        ngay_thuc_hien DATETIME NOT NULL DEFAULT GETDATE(),
        FOREIGN KEY (request_id) REFERENCES DeNghiSuaChua(request_id)
      );
    END;

    IF OBJECT_ID('DangKyKetQuaSuaChua', 'U') IS NULL
    BEGIN
      CREATE TABLE DangKyKetQuaSuaChua
      (
        registration_id INT IDENTITY(1,1) PRIMARY KEY,
        request_id INT NOT NULL,
        detail_id INT NOT NULL,
        trang_bi_id INT NULL,
        phan_may NVARCHAR(255) NOT NULL,
        cap_noi_dung_sua_chua NVARCHAR(MAX) NOT NULL,
        noi_don_vi_thuc_hien NVARCHAR(255) NOT NULL,
        thoi_diem_bat_dau DATETIME2(0) NOT NULL,
        thoi_diem_ket_thuc DATETIME2(0) NOT NULL,
        ket_qua_thong_so_chinh NVARCHAR(MAX) NOT NULL,
        tinh_trang_sau_sua_chua NVARCHAR(100) NOT NULL,
        ghi_chu NVARCHAR(MAX) NULL,
        nguoi_dang_ky_id INT NOT NULL,
        ngay_dang_ky DATETIME2(0) NOT NULL DEFAULT GETDATE(),
        CONSTRAINT UQ_DangKyKetQuaSuaChua_Detail UNIQUE (detail_id),
        FOREIGN KEY (request_id) REFERENCES DeNghiSuaChua(request_id),
        FOREIGN KEY (detail_id) REFERENCES ChiTietDeNghiSuaChua(detail_id)
      );
    END;
  `);

  const repairedRequests = await pool.request()
    .input("legacy_status", sql.NVarChar, SENT_BRIGADE_STATUS)
    .input("admin_status", sql.NVarChar, SENT_ADMIN_STATUS)
    .input("hai_doi_status", sql.NVarChar, SENT_HAIDOI_STATUS)
    .query(`
      UPDATE DeNghiSuaChua
      SET trang_thai = @admin_status
      OUTPUT INSERTED.request_id, INSERTED.tieu_de
      WHERE trang_thai = @legacy_status
        AND hai_doi_phe_duyet_id IS NOT NULL
        AND admin_phe_duyet_id IS NULL
        AND lu_doan_phe_duyet_id IS NULL;

      UPDATE ls
      SET
        ls.hanh_dong = N'Hải đội phê duyệt và gửi Admin',
        ls.trang_thai_sau = @admin_status
      FROM LichSuPheDuyetDeNghiSuaChua ls
      INNER JOIN DeNghiSuaChua dn ON dn.request_id = ls.request_id
      WHERE dn.trang_thai = @admin_status
        AND dn.admin_phe_duyet_id IS NULL
        AND dn.lu_doan_phe_duyet_id IS NULL
        AND ls.trang_thai_truoc = @hai_doi_status
        AND ls.trang_thai_sau = @legacy_status;
    `);

  if (repairedRequests.recordset?.length) {
    const adminIds = await findUsers(pool, { roleCheck: isAdmin });

    for (const item of repairedRequests.recordset) {
      await notifyUsers(pool, adminIds, {
        loai: "DE_NGHI_SUA_CHUA_GUI_ADMIN",
        tieuDe: "Đề nghị sửa chữa chờ Admin phê duyệt",
        noiDung: `${item.tieu_de} đã được Hải đội phê duyệt và gửi Admin.`,
        requestId: Number(item.request_id)
      });
    }
  }
}

async function insertNotification(pool, userId, { loai, tieuDe, noiDung, requestId }) {
  await pool.request()
    .input("nguoi_nhan_id", sql.Int, userId)
    .input("loai_thong_bao", sql.NVarChar, loai)
    .input("tieu_de", sql.NVarChar, tieuDe)
    .input("noi_dung", sql.NVarChar, noiDung)
    .input("doi_tuong_id", sql.Int, requestId)
    .input("doi_tuong_loai", sql.NVarChar, "DeNghiSuaChua")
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

async function notifyUsers(pool, userIds, payload) {
  const uniqueUserIds = [...new Set(userIds.filter(Boolean).map(Number))];

  for (const userId of uniqueUserIds) {
    await insertNotification(pool, userId, payload);
  }
}

async function findUsers(pool, { tauId, haiDoiId, roleCheck }) {
  const request = pool.request();
  const whereParts = ["nd.trang_thai = 1"];

  if (tauId) {
    request.input("tau_id", sql.Int, tauId);
    whereParts.push("nd.tau_id = @tau_id");
  }

  if (haiDoiId) {
    request.input("hai_doi_id", sql.Int, haiDoiId);
    whereParts.push("nd.hai_doi_id = @hai_doi_id");
  }

  const result = await request.query(`
    SELECT nd.user_id, vt.ten_vai_tro
    FROM NguoiDung nd
    LEFT JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
    WHERE ${whereParts.join(" AND ")}
  `);

  return result.recordset
    .filter((item) => roleCheck(item.ten_vai_tro))
    .map((item) => Number(item.user_id))
    .filter(Boolean);
}

async function findAssignedTechnicians(pool, requestId) {
  const result = await pool.request()
    .input("request_id", sql.Int, requestId)
    .query(`
      IF OBJECT_ID('PhanCongTrangBi', 'U') IS NULL
      BEGIN
        SELECT CAST(NULL AS INT) AS user_id WHERE 1 = 0;
      END
      ELSE
      BEGIN
        SELECT DISTINCT pc.nhan_vien_id AS user_id
        FROM PhanCongTrangBi pc
        INNER JOIN ChiTietDeNghiSuaChua ct
          ON ct.trang_bi_id = pc.trang_bi_id
        INNER JOIN NguoiDung nd
          ON nd.user_id = pc.nhan_vien_id
        WHERE ct.request_id = @request_id
          AND pc.trang_thai = 1
          AND nd.trang_thai = 1;
      END
    `);

  return result.recordset
    .map((item) => Number(item.user_id))
    .filter(Boolean);
}

async function recordHistory(pool, { requestId, userId, action, previousStatus, nextStatus, note }) {
  await pool.request()
    .input("request_id", sql.Int, requestId)
    .input("nguoi_thuc_hien_id", sql.Int, userId)
    .input("hanh_dong", sql.NVarChar, action)
    .input("trang_thai_truoc", sql.NVarChar, previousStatus || "")
    .input("trang_thai_sau", sql.NVarChar, nextStatus || "")
    .input("ghi_chu", sql.NVarChar, note || "")
    .query(`
      INSERT INTO LichSuPheDuyetDeNghiSuaChua
      (
        request_id,
        nguoi_thuc_hien_id,
        hanh_dong,
        trang_thai_truoc,
        trang_thai_sau,
        ghi_chu
      )
      VALUES
      (
        @request_id,
        @nguoi_thuc_hien_id,
        @hanh_dong,
        @trang_thai_truoc,
        @trang_thai_sau,
        @ghi_chu
      )
    `);
}

async function getRequestInfo(pool, requestId) {
  const result = await pool.request()
    .input("request_id", sql.Int, requestId)
    .query(`
      SELECT
        dn.*,
        nd.ho_ten AS nguoi_de_nghi,
        t.ten_tau,
        t.ky_hieu_tau,
        hd.ten_hai_doi,
        n.ten_nganh
      FROM DeNghiSuaChua dn
      LEFT JOIN NguoiDung nd ON dn.nguoi_de_nghi_id = nd.user_id
      LEFT JOIN Tau t ON dn.tau_id = t.tau_id
      LEFT JOIN HaiDoi hd ON dn.hai_doi_id = hd.hai_doi_id
      LEFT JOIN Nganh n ON dn.nganh_id = n.nganh_id
      WHERE dn.request_id = @request_id
    `);

  return result.recordset[0] || null;
}

async function markRequestEquipmentWaitingRepair(pool, requestId) {
  await pool.request()
    .input("request_id", sql.Int, requestId)
    .input("tinh_trang", sql.NVarChar, "Chờ sửa chữa")
    .query(`
      UPDATE tb
      SET tb.tinh_trang = @tinh_trang
      FROM TrangBiKyThuat tb
      INNER JOIN ChiTietDeNghiSuaChua ct ON tb.trang_bi_id = ct.trang_bi_id
      WHERE ct.request_id = @request_id
    `);
}

async function markRequestEquipmentAfterRepair(pool, requestId, nextStatus) {
  await pool.request()
    .input("request_id", sql.Int, requestId)
    .input("tinh_trang", sql.NVarChar, nextStatus || "Tốt")
    .query(`
      UPDATE tb
      SET tb.tinh_trang = @tinh_trang
      FROM TrangBiKyThuat tb
      INNER JOIN ChiTietDeNghiSuaChua ct ON tb.trang_bi_id = ct.trang_bi_id
      WHERE ct.request_id = @request_id
    `);
}

async function transitionRequest(pool, {
  requestId,
  userId,
  expectedStatus,
  nextStatus,
  action,
  setClause,
  note,
  notification
}) {
  const requestInfo = await getRequestInfo(pool, requestId);

  if (!requestInfo) {
    return { ok: false, statusCode: 404, error: "Không tìm thấy đề nghị sửa chữa" };
  }

  if (requestInfo.trang_thai !== expectedStatus) {
    return {
      ok: false,
      statusCode: 403,
      error: `Chỉ xử lý khi đề nghị đang ở trạng thái "${expectedStatus}"`
    };
  }

  const updateResult = await pool.request()
    .input("request_id", sql.Int, requestId)
    .input("user_id", sql.Int, userId)
    .input("next_status", sql.NVarChar, nextStatus)
    .input("ly_do_tu_choi", sql.NVarChar, note || "")
    .query(`
      UPDATE DeNghiSuaChua
      SET
        trang_thai = @next_status,
        ${setClause}
      WHERE request_id = @request_id
    `);

  if (updateResult.rowsAffected[0] === 0) {
    return { ok: false, statusCode: 404, error: "Không tìm thấy đề nghị sửa chữa" };
  }

  await recordHistory(pool, {
    requestId,
    userId,
    action,
    previousStatus: requestInfo.trang_thai,
    nextStatus,
    note
  });

  if (notification) {
    const recipients = await notification.findRecipients(requestInfo);
    await notifyUsers(pool, recipients, {
      loai: notification.loai,
      tieuDe: notification.tieuDe,
      noiDung: notification.noiDung(requestInfo),
      requestId: Number(requestId)
    });
  }

  return { ok: true };
}

router.get("/trangbi/:trangBiId/mau", async (req, res) => {
  try {
    const { trangBiId } = req.params;
    const pool = await connectDB();
    await ensureSchema(pool);

    const result = await pool.request()
      .input("trang_bi_id", sql.Int, trangBiId)
      .query(`
        SELECT TOP 1
          tb.trang_bi_id,
          tb.ma_trang_bi,
          tb.ten_trang_bi,
          tb.tau_id,
          tb.nganh_id,
          tb.tinh_trang,
          t.hai_doi_id,
          t.ten_tau,
          t.ky_hieu_tau,
          hd.ten_hai_doi,
          n.ten_nganh,
          nk.tinh_trang_ky_thuat,
          nk.hong_hoc_phat_hien
        FROM TrangBiKyThuat tb
        LEFT JOIN Tau t ON tb.tau_id = t.tau_id
        LEFT JOIN HaiDoi hd ON t.hai_doi_id = hd.hai_doi_id
        LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
        OUTER APPLY
        (
          SELECT TOP 1 tinh_trang_ky_thuat, hong_hoc_phat_hien
          FROM NhatKyMoMay nk
          WHERE nk.trang_bi_id = tb.trang_bi_id
          ORDER BY nk.ngay_mo_may DESC, nk.operation_id DESC
        ) nk
        WHERE tb.trang_bi_id = @trang_bi_id
      `);

    const item = result.recordset[0];

    if (!item) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy trang bị"
      });
    }

    res.json({
      ...item,
      tieu_de: `Đề nghị sửa chữa ${item.ma_trang_bi || ""} - ${item.ten_trang_bi || ""}`.trim(),
      ten_trang_bi_de_nghi: item.ten_trang_bi,
      tinh_trang_ky_thuat_de_nghi:
        item.tinh_trang_ky_thuat || item.hong_hoc_phat_hien || item.tinh_trang || "",
      noi_dung_kiem_tra: "Kiểm tra, sửa chữa các chi tiết hỏng",
      yeu_cau_sau_sua_chua: "Hoạt động bình thường"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.get("/", async (req, res) => {
  try {
    const { vai_tro, tau_id, nganh_id, hai_doi_id } = req.query;
    const pool = await connectDB();
    await ensureSchema(pool);
    const request = pool.request();
    const whereParts = [];

    if (isTruongNganh(vai_tro) && nganh_id) {
      request.input("nganh_id", sql.Int, Number(nganh_id));
      whereParts.push("dn.nganh_id = @nganh_id");
    } else if (isThuyenTruong(vai_tro) && tau_id) {
      request.input("tau_id", sql.Int, Number(tau_id));
      whereParts.push("dn.tau_id = @tau_id");
    } else if (isAdmin(vai_tro)) {
      // Admin theo dõi toàn hệ thống và tiếp nhận đề nghị do Thuyền trưởng gửi.
    } else if (isHaiDoiApprover(vai_tro) && hai_doi_id) {
      request.input("hai_doi_id", sql.Int, Number(hai_doi_id));
      whereParts.push("dn.hai_doi_id = @hai_doi_id");
    } else if (!isLuDoanTruong(vai_tro)) {
      whereParts.push("1 = 0");
    }

    const result = await request.query(`
      SELECT
        dn.request_id,
        dn.nguoi_de_nghi_id,
        dn.tau_id,
        dn.hai_doi_id,
        dn.nganh_id,
        dn.tieu_de,
        dn.dia_diem,
        dn.ngay_de_nghi,
        dn.trang_thai,
        dn.ghi_chu,
        nd.ho_ten AS nguoi_de_nghi,
        tt.ho_ten AS thuyen_truong,
        adm.ho_ten AS nguoi_admin_duyet,
        hdduyet.ho_ten AS nguoi_hai_doi_duyet,
        ld.ho_ten AS nguoi_lu_doan_duyet,
        tc.ho_ten AS nguoi_tu_choi,
        t.ten_tau,
        t.ky_hieu_tau,
        hd.ten_hai_doi,
        n.ten_nganh,
        COUNT(ct.detail_id) AS so_chi_tiet
      FROM DeNghiSuaChua dn
      LEFT JOIN ChiTietDeNghiSuaChua ct ON dn.request_id = ct.request_id
      LEFT JOIN NguoiDung nd ON dn.nguoi_de_nghi_id = nd.user_id
      LEFT JOIN NguoiDung tt ON dn.thuyen_truong_id = tt.user_id
      LEFT JOIN NguoiDung adm ON dn.admin_phe_duyet_id = adm.user_id
      LEFT JOIN NguoiDung hdduyet ON dn.hai_doi_phe_duyet_id = hdduyet.user_id
      LEFT JOIN NguoiDung ld ON dn.lu_doan_phe_duyet_id = ld.user_id
      LEFT JOIN NguoiDung tc ON dn.nguoi_tu_choi_id = tc.user_id
      LEFT JOIN Tau t ON dn.tau_id = t.tau_id
      LEFT JOIN HaiDoi hd ON dn.hai_doi_id = hd.hai_doi_id
      LEFT JOIN Nganh n ON dn.nganh_id = n.nganh_id
      ${whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : ""}
      GROUP BY
        dn.request_id,
        dn.nguoi_de_nghi_id,
        dn.tau_id,
        dn.hai_doi_id,
        dn.nganh_id,
        dn.tieu_de,
        dn.dia_diem,
        dn.ngay_de_nghi,
        dn.trang_thai,
        dn.ghi_chu,
        nd.ho_ten,
        tt.ho_ten,
        adm.ho_ten,
        hdduyet.ho_ten,
        ld.ho_ten,
        tc.ho_ten,
        t.ten_tau,
        t.ky_hieu_tau,
        hd.ten_hai_doi,
        n.ten_nganh
      ORDER BY dn.request_id DESC
    `);

    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.get("/trang-bi/:trangBiId/ket-qua", async (req, res) => {
  try {
    const trangBiId = Number(req.params.trangBiId);
    if (!Number.isInteger(trangBiId) || trangBiId <= 0) {
      return res.status(400).json({ success: false, error: "Trang bị không hợp lệ" });
    }

    const pool = await connectDB();
    await ensureSchema(pool);
    const result = await pool.request()
      .input("trang_bi_id", sql.Int, trangBiId)
      .query(`
        SELECT
          kq.*,
          dn.tieu_de,
          dn.ngay_hoan_thanh,
          nd.ho_ten AS nguoi_dang_ky,
          ct.ten_trang_bi
        FROM DangKyKetQuaSuaChua kq
        INNER JOIN DeNghiSuaChua dn ON dn.request_id = kq.request_id
        INNER JOIN ChiTietDeNghiSuaChua ct ON ct.detail_id = kq.detail_id
        LEFT JOIN NguoiDung nd ON nd.user_id = kq.nguoi_dang_ky_id
        WHERE kq.trang_bi_id = @trang_bi_id
        ORDER BY kq.thoi_diem_ket_thuc DESC, kq.registration_id DESC
      `);

    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const pool = await connectDB();
    await ensureSchema(pool);
    const requestInfo = await getRequestInfo(pool, req.params.id);

    if (!requestInfo) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đề nghị sửa chữa"
      });
    }

    const [details, history, repairResults] = await Promise.all([
      pool.request()
        .input("request_id", sql.Int, req.params.id)
        .query(`
          SELECT *
          FROM ChiTietDeNghiSuaChua
          WHERE request_id = @request_id
          ORDER BY stt ASC, detail_id ASC
        `),
      pool.request()
        .input("request_id", sql.Int, req.params.id)
        .query(`
          SELECT
            ls.*,
            nd.ho_ten AS nguoi_thuc_hien
          FROM LichSuPheDuyetDeNghiSuaChua ls
          LEFT JOIN NguoiDung nd ON ls.nguoi_thuc_hien_id = nd.user_id
          WHERE ls.request_id = @request_id
          ORDER BY ls.history_id ASC
        `),
      pool.request()
        .input("request_id", sql.Int, req.params.id)
        .query(`
          SELECT
            kq.*,
            nd.ho_ten AS nguoi_dang_ky,
            ct.ten_trang_bi
          FROM DangKyKetQuaSuaChua kq
          INNER JOIN ChiTietDeNghiSuaChua ct ON ct.detail_id = kq.detail_id
          LEFT JOIN NguoiDung nd ON nd.user_id = kq.nguoi_dang_ky_id
          WHERE kq.request_id = @request_id
          ORDER BY ct.stt ASC, kq.registration_id ASC
        `)
    ]);

    res.json({
      ...requestInfo,
      details: details.recordset,
      history: history.recordset,
      repairResults: repairResults.recordset
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.post("/", async (req, res) => {
  try {
    const {
      nguoi_de_nghi_id,
      trang_bi_id,
      tieu_de,
      dia_diem,
      tinh_trang_ky_thuat,
      noi_dung_kiem_tra,
      yeu_cau_sau_sua_chua,
      ghi_chu
    } = req.body;

    if (!nguoi_de_nghi_id || !trang_bi_id) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng chọn trang bị hỏng và người làm đề nghị"
      });
    }

    const pool = await connectDB();
    await ensureSchema(pool);

    const equipmentResult = await pool.request()
      .input("trang_bi_id", sql.Int, trang_bi_id)
      .query(`
        SELECT
          tb.trang_bi_id,
          tb.ma_trang_bi,
          tb.ten_trang_bi,
          tb.tinh_trang,
          tb.tau_id,
          tb.nganh_id,
          t.hai_doi_id,
          t.ten_tau,
          n.ten_nganh
        FROM TrangBiKyThuat tb
        LEFT JOIN Tau t ON tb.tau_id = t.tau_id
        LEFT JOIN Nganh n ON tb.nganh_id = n.nganh_id
        WHERE tb.trang_bi_id = @trang_bi_id
      `);

    const equipment = equipmentResult.recordset[0];

    if (!equipment) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy trang bị"
      });
    }

    if (equipment.tinh_trang !== "Hỏng") {
      return res.status(400).json({
        success: false,
        error: "Chỉ lập đề nghị sửa chữa cho trang bị đang ở tình trạng Hỏng"
      });
    }

    const pendingResult = await pool.request()
      .input("trang_bi_id", sql.Int, trang_bi_id)
      .query(`
        SELECT TOP 1 dn.request_id, dn.trang_thai
        FROM DeNghiSuaChua dn
        INNER JOIN ChiTietDeNghiSuaChua ct ON dn.request_id = ct.request_id
        WHERE ct.trang_bi_id = @trang_bi_id
          AND dn.trang_thai NOT IN (N'Đã phê duyệt', N'Đã sửa chữa xong', N'Từ chối')
        ORDER BY dn.request_id DESC
      `);

    if (pendingResult.recordset[0]) {
      return res.status(409).json({
        success: false,
        error: `Trang bị này đã có đề nghị sửa chữa đang xử lý: ${pendingResult.recordset[0].trang_thai}`
      });
    }

    const insertResult = await pool.request()
      .input("nguoi_de_nghi_id", sql.Int, nguoi_de_nghi_id)
      .input("tau_id", sql.Int, equipment.tau_id)
      .input("hai_doi_id", sql.Int, equipment.hai_doi_id || null)
      .input("nganh_id", sql.Int, equipment.nganh_id || null)
      .input("tieu_de", sql.NVarChar, tieu_de || `Đề nghị sửa chữa ${equipment.ma_trang_bi || ""} - ${equipment.ten_trang_bi || ""}`)
      .input("dia_diem", sql.NVarChar, dia_diem || "Cà Mau")
      .input("trang_thai", sql.NVarChar, SENT_CAPTAIN_STATUS)
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        INSERT INTO DeNghiSuaChua
        (
          nguoi_de_nghi_id,
          tau_id,
          hai_doi_id,
          nganh_id,
          tieu_de,
          dia_diem,
          trang_thai,
          ghi_chu
        )
        OUTPUT INSERTED.request_id
        VALUES
        (
          @nguoi_de_nghi_id,
          @tau_id,
          @hai_doi_id,
          @nganh_id,
          @tieu_de,
          @dia_diem,
          @trang_thai,
          @ghi_chu
        )
      `);

    const requestId = insertResult.recordset[0]?.request_id;

    await pool.request()
      .input("request_id", sql.Int, requestId)
      .input("trang_bi_id", sql.Int, trang_bi_id)
      .input("stt", sql.Int, 1)
      .input("ten_trang_bi", sql.NVarChar, equipment.ten_trang_bi || "")
      .input("tinh_trang_ky_thuat", sql.NVarChar, tinh_trang_ky_thuat || equipment.tinh_trang || "")
      .input("noi_dung_kiem_tra", sql.NVarChar, noi_dung_kiem_tra || "Kiểm tra, sửa chữa các chi tiết hỏng")
      .input("yeu_cau_sau_sua_chua", sql.NVarChar, yeu_cau_sau_sua_chua || "Hoạt động bình thường")
      .query(`
        INSERT INTO ChiTietDeNghiSuaChua
        (
          request_id,
          trang_bi_id,
          stt,
          ten_trang_bi,
          tinh_trang_ky_thuat,
          noi_dung_kiem_tra,
          yeu_cau_sau_sua_chua
        )
        VALUES
        (
          @request_id,
          @trang_bi_id,
          @stt,
          @ten_trang_bi,
          @tinh_trang_ky_thuat,
          @noi_dung_kiem_tra,
          @yeu_cau_sau_sua_chua
        )
      `);

    await recordHistory(pool, {
      requestId,
      userId: nguoi_de_nghi_id,
      action: "Gửi Thuyền trưởng",
      previousStatus: "",
      nextStatus: SENT_CAPTAIN_STATUS,
      note: ghi_chu || ""
    });

    const captainIds = await findUsers(pool, {
      tauId: equipment.tau_id,
      roleCheck: isThuyenTruong
    });

    await notifyUsers(pool, captainIds, {
      loai: "DE_NGHI_SUA_CHUA_GUI_THUYEN_TRUONG",
      tieuDe: "Đề nghị sửa chữa chờ Thuyền trưởng phê duyệt",
      noiDung: `${equipment.ten_trang_bi} thuộc ${equipment.ten_tau || "tàu"} đã được đề nghị sửa chữa.`,
      requestId
    });

    res.json({
      success: true,
      message: "Đã lập đề nghị sửa chữa và gửi Thuyền trưởng",
      request_id: requestId
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/:id/phe-duyet-thuyen-truong", async (req, res) => {
  try {
    const { nguoi_phe_duyet_id } = req.body;
    const pool = await connectDB();
    await ensureSchema(pool);

    const result = await transitionRequest(pool, {
      requestId: req.params.id,
      userId: nguoi_phe_duyet_id,
      expectedStatus: SENT_CAPTAIN_STATUS,
      nextStatus: SENT_HAIDOI_STATUS,
      action: "Thuyền trưởng gửi Hải đội",
      setClause: "thuyen_truong_id = @user_id, ngay_thuyen_truong_duyet = GETDATE()",
      notification: {
        loai: "DE_NGHI_SUA_CHUA_GUI_HAI_DOI",
        tieuDe: "Đề nghị sửa chữa chờ Hải đội phê duyệt",
        noiDung: (item) => `${item.tieu_de} đã được Thuyền trưởng gửi Hải đội phê duyệt.`,
        findRecipients: (item) => findUsers(pool, {
          haiDoiId: item.hai_doi_id,
          roleCheck: isHaiDoiApprover
        })
      }
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        success: false,
        error: result.error
      });
    }

    res.json({ success: true, message: "Thuyền trưởng đã gửi đề nghị sửa chữa đến Hải đội" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/:id/phe-duyet-hai-doi", async (req, res) => {
  try {
    const { nguoi_phe_duyet_id } = req.body;
    const pool = await connectDB();
    await ensureSchema(pool);

    const result = await transitionRequest(pool, {
      requestId: req.params.id,
      userId: nguoi_phe_duyet_id,
      expectedStatus: SENT_HAIDOI_STATUS,
      nextStatus: SENT_ADMIN_STATUS,
      action: "Hải đội phê duyệt và gửi Admin",
      setClause: "hai_doi_phe_duyet_id = @user_id, ngay_hai_doi_duyet = GETDATE()",
      notification: {
        loai: "DE_NGHI_SUA_CHUA_GUI_ADMIN",
        tieuDe: "Đề nghị sửa chữa chờ Admin phê duyệt",
        noiDung: (item) => `${item.tieu_de} đã được Hải đội phê duyệt và gửi Admin.`,
        findRecipients: () => findUsers(pool, {
          roleCheck: isAdmin
        })
      }
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        success: false,
        error: result.error
      });
    }

    res.json({ success: true, message: "Hải đội đã phê duyệt và gửi đề nghị sửa chữa đến Admin" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/:id/gui-lu-doan", async (req, res) => {
  try {
    const { nguoi_phe_duyet_id } = req.body;
    const pool = await connectDB();
    await ensureSchema(pool);

    const result = await transitionRequest(pool, {
      requestId: req.params.id,
      userId: nguoi_phe_duyet_id,
      expectedStatus: SENT_ADMIN_STATUS,
      nextStatus: SENT_BRIGADE_STATUS,
      action: "Admin phê duyệt và gửi Lữ đoàn trưởng",
      setClause: "admin_phe_duyet_id = @user_id, ngay_admin_duyet = GETDATE()",
      notification: {
        loai: "DE_NGHI_SUA_CHUA_GUI_LU_DOAN",
        tieuDe: "Đề nghị sửa chữa chờ Lữ đoàn trưởng phê duyệt",
        noiDung: (item) => `${item.tieu_de} đã được Admin phê duyệt và gửi Lữ đoàn trưởng phê duyệt cuối cùng.`,
        findRecipients: () => findUsers(pool, {
          roleCheck: isLuDoanTruong
        })
      }
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        success: false,
        error: result.error
      });
    }

    res.json({ success: true, message: "Admin đã phê duyệt và gửi đề nghị sửa chữa đến Lữ đoàn trưởng" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/:id/phe-duyet-lu-doan", async (req, res) => {
  try {
    const { nguoi_phe_duyet_id } = req.body;
    const pool = await connectDB();
    await ensureSchema(pool);

    const result = await transitionRequest(pool, {
      requestId: req.params.id,
      userId: nguoi_phe_duyet_id,
      expectedStatus: SENT_BRIGADE_STATUS,
      nextStatus: APPROVED_STATUS,
      action: "Lữ đoàn trưởng phê duyệt",
      setClause: "lu_doan_phe_duyet_id = @user_id, ngay_lu_doan_duyet = GETDATE()",
      notification: {
        loai: "DE_NGHI_SUA_CHUA_DA_DUYET",
        tieuDe: "Đề nghị sửa chữa đã được phê duyệt",
        noiDung: (item) => `${item.tieu_de} đã được Lữ đoàn trưởng phê duyệt.`,
        findRecipients: (item) => Promise.resolve([
          item.nguoi_de_nghi_id,
          item.thuyen_truong_id,
          item.hai_doi_phe_duyet_id,
          item.admin_phe_duyet_id
        ])
      }
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        success: false,
        error: result.error
      });
    }

    await markRequestEquipmentWaitingRepair(pool, req.params.id);

    res.json({ success: true, message: "Lữ đoàn trưởng đã phê duyệt đề nghị sửa chữa" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/:id/hoan-thanh", async (req, res) => {
  try {
    const {
      nguoi_hoan_thanh_id,
      tinh_trang_sau_sua_chua,
      ket_qua_sua_chua,
      ket_qua_chi_tiet
    } = req.body;
    const userId = Number(nguoi_hoan_thanh_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        error: "Người đăng ký kết quả sửa chữa không hợp lệ"
      });
    }

    const pool = await connectDB();
    await ensureSchema(pool);
    const requestInfo = await getRequestInfo(pool, req.params.id);

    if (!requestInfo) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đề nghị sửa chữa"
      });
    }

    if (requestInfo.trang_thai !== APPROVED_STATUS) {
      return res.status(403).json({
        success: false,
        error: "Chỉ hoàn thành sửa chữa khi đề nghị đã được phê duyệt"
      });
    }

    const detailResult = await pool.request()
      .input("request_id", sql.Int, req.params.id)
      .query(`
        SELECT detail_id, trang_bi_id, ten_trang_bi, noi_dung_kiem_tra
        FROM ChiTietDeNghiSuaChua
        WHERE request_id = @request_id
        ORDER BY stt ASC, detail_id ASC
      `);
    const requestDetails = detailResult.recordset;

    if (requestDetails.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Đề nghị chưa có trang bị để đăng ký kết quả sửa chữa"
      });
    }

    const suppliedResults = Array.isArray(ket_qua_chi_tiet) ? ket_qua_chi_tiet : [];
    const legacyStatus = String(tinh_trang_sau_sua_chua || "").trim();
    const legacyResult = String(ket_qua_sua_chua || "").trim();
    const now = new Date();
    const normalizedResults = suppliedResults.length > 0
      ? suppliedResults.map((item) => ({
          detail_id: Number(item.detail_id),
          trang_bi_id: item.trang_bi_id ? Number(item.trang_bi_id) : null,
          phan_may: String(item.phan_may || "").trim(),
          cap_noi_dung_sua_chua: String(item.cap_noi_dung_sua_chua || "").trim(),
          noi_don_vi_thuc_hien: String(item.noi_don_vi_thuc_hien || "").trim(),
          thoi_diem_bat_dau: new Date(item.thoi_diem_bat_dau),
          thoi_diem_ket_thuc: new Date(item.thoi_diem_ket_thuc),
          ket_qua_thong_so_chinh: String(item.ket_qua_thong_so_chinh || "").trim(),
          tinh_trang_sau_sua_chua: String(item.tinh_trang_sau_sua_chua || "").trim(),
          ghi_chu: String(item.ghi_chu || "").trim()
        }))
      : requestDetails.map((item) => ({
          detail_id: item.detail_id,
          trang_bi_id: item.trang_bi_id,
          phan_may: item.ten_trang_bi,
          cap_noi_dung_sua_chua: item.noi_dung_kiem_tra || legacyResult,
          noi_don_vi_thuc_hien: requestInfo.dia_diem || "Tại đơn vị",
          thoi_diem_bat_dau: now,
          thoi_diem_ket_thuc: now,
          ket_qua_thong_so_chinh: legacyResult,
          tinh_trang_sau_sua_chua: legacyStatus,
          ghi_chu: ""
        }));

    const detailById = new Map(requestDetails.map((item) => [Number(item.detail_id), item]));
    const receivedDetailIds = new Set(normalizedResults.map((item) => item.detail_id));
    const hasInvalidResult = normalizedResults.some((item) => {
      const sourceDetail = detailById.get(item.detail_id);
      return !sourceDetail ||
        item.trang_bi_id !== (sourceDetail.trang_bi_id ? Number(sourceDetail.trang_bi_id) : null) ||
        !item.phan_may ||
        !item.cap_noi_dung_sua_chua ||
        !item.noi_don_vi_thuc_hien ||
        !item.ket_qua_thong_so_chinh ||
        !item.tinh_trang_sau_sua_chua ||
        Number.isNaN(item.thoi_diem_bat_dau.getTime()) ||
        Number.isNaN(item.thoi_diem_ket_thuc.getTime()) ||
        item.thoi_diem_bat_dau > item.thoi_diem_ket_thuc;
    });

    if (
      hasInvalidResult ||
      receivedDetailIds.size !== normalizedResults.length ||
      receivedDetailIds.size !== requestDetails.length
    ) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng đăng ký đầy đủ kết quả hợp lệ cho từng trang bị; thời gian kết thúc không được trước thời gian bắt đầu"
      });
    }

    const distinctStatuses = [...new Set(normalizedResults.map((item) => item.tinh_trang_sau_sua_chua))];
    const nextEquipmentStatus = distinctStatuses.length === 1 ? distinctStatuses[0] : "Theo từng trang bị";
    const repairResult = normalizedResults
      .map((item) => `${item.phan_may}: ${item.ket_qua_thong_so_chinh}`)
      .join("; ");

    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      for (const item of normalizedResults) {
        await new sql.Request(transaction)
          .input("request_id", sql.Int, req.params.id)
          .input("detail_id", sql.Int, item.detail_id)
          .input("trang_bi_id", sql.Int, item.trang_bi_id)
          .input("phan_may", sql.NVarChar(255), item.phan_may)
          .input("cap_noi_dung_sua_chua", sql.NVarChar(sql.MAX), item.cap_noi_dung_sua_chua)
          .input("noi_don_vi_thuc_hien", sql.NVarChar(255), item.noi_don_vi_thuc_hien)
          .input("thoi_diem_bat_dau", sql.DateTime2, item.thoi_diem_bat_dau)
          .input("thoi_diem_ket_thuc", sql.DateTime2, item.thoi_diem_ket_thuc)
          .input("ket_qua_thong_so_chinh", sql.NVarChar(sql.MAX), item.ket_qua_thong_so_chinh)
          .input("tinh_trang_sau_sua_chua", sql.NVarChar(100), item.tinh_trang_sau_sua_chua)
          .input("ghi_chu", sql.NVarChar(sql.MAX), item.ghi_chu || null)
          .input("nguoi_dang_ky_id", sql.Int, userId)
          .query(`
            MERGE DangKyKetQuaSuaChua AS target
            USING (SELECT @detail_id AS detail_id) AS source
              ON target.detail_id = source.detail_id
            WHEN MATCHED THEN
              UPDATE SET
                request_id = @request_id,
                trang_bi_id = @trang_bi_id,
                phan_may = @phan_may,
                cap_noi_dung_sua_chua = @cap_noi_dung_sua_chua,
                noi_don_vi_thuc_hien = @noi_don_vi_thuc_hien,
                thoi_diem_bat_dau = @thoi_diem_bat_dau,
                thoi_diem_ket_thuc = @thoi_diem_ket_thuc,
                ket_qua_thong_so_chinh = @ket_qua_thong_so_chinh,
                tinh_trang_sau_sua_chua = @tinh_trang_sau_sua_chua,
                ghi_chu = @ghi_chu,
                nguoi_dang_ky_id = @nguoi_dang_ky_id,
                ngay_dang_ky = GETDATE()
            WHEN NOT MATCHED THEN
              INSERT
              (
                request_id, detail_id, trang_bi_id, phan_may,
                cap_noi_dung_sua_chua, noi_don_vi_thuc_hien,
                thoi_diem_bat_dau, thoi_diem_ket_thuc,
                ket_qua_thong_so_chinh, tinh_trang_sau_sua_chua,
                ghi_chu, nguoi_dang_ky_id
              )
              VALUES
              (
                @request_id, @detail_id, @trang_bi_id, @phan_may,
                @cap_noi_dung_sua_chua, @noi_don_vi_thuc_hien,
                @thoi_diem_bat_dau, @thoi_diem_ket_thuc,
                @ket_qua_thong_so_chinh, @tinh_trang_sau_sua_chua,
                @ghi_chu, @nguoi_dang_ky_id
              );
          `);

        if (item.trang_bi_id) {
          await new sql.Request(transaction)
            .input("trang_bi_id", sql.Int, item.trang_bi_id)
            .input("tinh_trang", sql.NVarChar, item.tinh_trang_sau_sua_chua)
            .query(`
              UPDATE TrangBiKyThuat
              SET tinh_trang = @tinh_trang
              WHERE trang_bi_id = @trang_bi_id
            `);
        }
      }

      await new sql.Request(transaction)
        .input("request_id", sql.Int, req.params.id)
        .input("nguoi_hoan_thanh_id", sql.Int, userId)
        .input("trang_thai", sql.NVarChar, COMPLETED_STATUS)
        .input("tinh_trang_sau_sua_chua", sql.NVarChar, nextEquipmentStatus)
        .input("ket_qua_sua_chua", sql.NVarChar(sql.MAX), repairResult)
        .query(`
          UPDATE DeNghiSuaChua
          SET
            trang_thai = @trang_thai,
            nguoi_hoan_thanh_id = @nguoi_hoan_thanh_id,
            ngay_hoan_thanh = GETDATE(),
            tinh_trang_sau_sua_chua = @tinh_trang_sau_sua_chua,
            ket_qua_sua_chua = @ket_qua_sua_chua
          WHERE request_id = @request_id
        `);

      await new sql.Request(transaction)
        .input("request_id", sql.Int, req.params.id)
        .input("nguoi_thuc_hien_id", sql.Int, userId)
        .input("trang_thai_truoc", sql.NVarChar, requestInfo.trang_thai)
        .input("trang_thai_sau", sql.NVarChar, COMPLETED_STATUS)
        .input("ghi_chu", sql.NVarChar(sql.MAX), repairResult)
        .query(`
          INSERT INTO LichSuPheDuyetDeNghiSuaChua
          (request_id, nguoi_thuc_hien_id, hanh_dong, trang_thai_truoc, trang_thai_sau, ghi_chu)
          VALUES
          (@request_id, @nguoi_thuc_hien_id, N'Hoàn thành sửa chữa và đăng ký kết quả', @trang_thai_truoc, @trang_thai_sau, @ghi_chu)
        `);

      await transaction.commit();
    } catch (transactionError) {
      await transaction.rollback();
      throw transactionError;
    }

    const [assignedTechnicianIds, captainIds, haiDoiIds, adminIds] = await Promise.all([
      findAssignedTechnicians(pool, req.params.id),
      findUsers(pool, {
        tauId: requestInfo.tau_id,
        roleCheck: isThuyenTruong
      }),
      findUsers(pool, {
        haiDoiId: requestInfo.hai_doi_id,
        roleCheck: isHaiDoiApprover
      }),
      findUsers(pool, { roleCheck: isAdmin })
    ]);

    await notifyUsers(pool, [
      ...assignedTechnicianIds,
      ...captainIds,
      ...haiDoiIds,
      ...adminIds,
      requestInfo.thuyen_truong_id,
      requestInfo.hai_doi_phe_duyet_id
    ], {
      loai: "DE_NGHI_SUA_CHUA_HOAN_THANH",
      tieuDe: "Đã hoàn thành sửa chữa trang bị",
      noiDung: `${requestInfo.tieu_de} đã hoàn thành sửa chữa. Tình trạng sau sửa chữa: ${nextEquipmentStatus}. Kết quả: ${repairResult}`,
      requestId: Number(req.params.id)
    });

    res.json({
      success: true,
      message: "Đã đăng ký kết quả và xác nhận hoàn thành sửa chữa"
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put("/:id/tu-choi", async (req, res) => {
  try {
    const { nguoi_tu_choi_id, ly_do_tu_choi } = req.body;
    const pool = await connectDB();
    await ensureSchema(pool);

    const requestInfo = await getRequestInfo(pool, req.params.id);

    if (!requestInfo) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy đề nghị sửa chữa"
      });
    }

    if ([APPROVED_STATUS, REJECTED_STATUS].includes(requestInfo.trang_thai)) {
      return res.status(403).json({
        success: false,
        error: "Đề nghị này đã kết thúc, không thể từ chối"
      });
    }

    await pool.request()
      .input("request_id", sql.Int, req.params.id)
      .input("nguoi_tu_choi_id", sql.Int, nguoi_tu_choi_id)
      .input("trang_thai", sql.NVarChar, REJECTED_STATUS)
      .input("ly_do_tu_choi", sql.NVarChar, ly_do_tu_choi || "")
      .query(`
        UPDATE DeNghiSuaChua
        SET
          trang_thai = @trang_thai,
          nguoi_tu_choi_id = @nguoi_tu_choi_id,
          ngay_tu_choi = GETDATE(),
          ly_do_tu_choi = @ly_do_tu_choi
        WHERE request_id = @request_id
      `);

    await recordHistory(pool, {
      requestId: req.params.id,
      userId: nguoi_tu_choi_id,
      action: "Từ chối",
      previousStatus: requestInfo.trang_thai,
      nextStatus: REJECTED_STATUS,
      note: ly_do_tu_choi || ""
    });

    await notifyUsers(pool, [
      requestInfo.nguoi_de_nghi_id,
      requestInfo.thuyen_truong_id,
      requestInfo.hai_doi_phe_duyet_id,
      requestInfo.admin_phe_duyet_id
    ], {
      loai: "DE_NGHI_SUA_CHUA_TU_CHOI",
      tieuDe: "Đề nghị sửa chữa bị từ chối",
      noiDung: `${requestInfo.tieu_de} đã bị từ chối${ly_do_tu_choi ? `: ${ly_do_tu_choi}` : "."}`,
      requestId: Number(req.params.id)
    });

    res.json({
      success: true,
      message: "Đã từ chối đề nghị sửa chữa"
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
