const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");
const { getTrangBiAccess } = require("./trangbi-access");

const DRAFT_STATUS = "Nháp";
const SENT_CAPTAIN_STATUS = "Đã gửi Thuyền trưởng";
const CAPTAIN_APPROVED_STATUS = "Thuyền trưởng đã duyệt";
const SENT_HAIDOI_STATUS = "Đã gửi Hải đội";
const APPROVED_STATUS = "Đã phê duyệt";
const REJECTED_STATUS = "Từ chối";

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

const isTruongNganh = (value) => normalizeRole(value).includes("truong nganh");
const isNhanVienKyThuat = (value) => normalizeRole(value).includes("nhan vien ky thuat");
const isThuyenTruong = (value) => normalizeRole(value).includes("thuyen truong");
const isHaiDoiApprover = (value) => {
  const role = normalizeRole(value);
  return role.includes("hai doi truong") || role.includes("nghiep vu hai doi");
};

const getPlanStatus = async (pool, planId) => {
  const result = await pool.request()
    .input("plan_id", sql.Int, planId)
    .query(`
      SELECT trang_thai
      FROM KeHoachBaoQuan
      WHERE plan_id = @plan_id
    `);

  return result.recordset[0]?.trang_thai || null;
};

const ensureDraftPlan = async (pool, planId) => {
  const status = await getPlanStatus(pool, planId);

  if (!status) {
    return {
      ok: false,
      statusCode: 404,
      error: "Không tìm thấy kế hoạch"
    };
  }

  if (status !== DRAFT_STATUS) {
    return {
      ok: false,
      statusCode: 403,
      error: "Chỉ được thao tác khi kế hoạch còn ở trạng thái Nháp"
    };
  }

  return { ok: true };
};

const getPlanInfo = async (pool, planId) => {
  const result = await pool.request()
    .input("plan_id", sql.Int, planId)
    .query(`
      SELECT
        kh.plan_id,
        kh.nguoi_lap_id,
        kh.tau_id,
        kh.nganh_id,
        kh.ten_ke_hoach,
        kh.dot_ke_hoach,
        kh.loai_ke_hoach,
        kh.tu_ngay,
        kh.den_ngay,
        kh.trang_thai,
        kh.tong_hop_id,
        t.ten_tau,
        t.hai_doi_id,
        n.ten_nganh
      FROM KeHoachBaoQuan kh
      LEFT JOIN Tau t ON kh.tau_id = t.tau_id
      LEFT JOIN Nganh n ON kh.nganh_id = n.nganh_id
      WHERE kh.plan_id = @plan_id
    `);

  return result.recordset[0] || null;
};

const findUsersForNotification = async (pool, { tauId, haiDoiId, roleCheck, excludeIds = [] }) => {
  const request = pool.request();
  const whereParts = [];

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
    ${whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : ""}
  `);

  const excluded = new Set(excludeIds.filter(Boolean).map(Number));
  return result.recordset
    .filter((item) => roleCheck(item.ten_vai_tro))
    .map((item) => Number(item.user_id))
    .filter((userId) => userId && !excluded.has(userId));
};

const insertNotification = async (
  pool,
  userId,
  { loai, tieuDe, noiDung, planId, doiTuongLoai = "KeHoachBaoQuan" }
) => {
  await pool.request()
    .input("nguoi_nhan_id", sql.Int, userId)
    .input("loai_thong_bao", sql.NVarChar, loai)
    .input("tieu_de", sql.NVarChar, tieuDe)
    .input("noi_dung", sql.NVarChar, noiDung)
    .input("doi_tuong_id", sql.Int, planId)
    .input("doi_tuong_loai", sql.NVarChar, doiTuongLoai)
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
};

const notifyUsers = async (pool, userIds, payload) => {
  const uniqueUserIds = [...new Set(userIds.filter(Boolean).map(Number))];

  for (const userId of uniqueUserIds) {
    await insertNotification(pool, userId, payload);
  }
};

const ensureTongHopSchema = async (pool) => {
  await pool.request().query(`
    IF OBJECT_ID('KeHoachBaoQuanTongHop', 'U') IS NULL
    BEGIN
      CREATE TABLE KeHoachBaoQuanTongHop
      (
        tong_hop_id INT IDENTITY(1,1) PRIMARY KEY,
        tau_id INT NOT NULL,
        ten_ke_hoach NVARCHAR(255) NOT NULL,
        loai_ke_hoach NVARCHAR(100) NOT NULL,
        dot_ke_hoach NVARCHAR(255) NULL,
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

    IF COL_LENGTH('KeHoachBaoQuan', 'tong_hop_id') IS NULL
    BEGIN
      ALTER TABLE KeHoachBaoQuan ADD tong_hop_id INT NULL;
    END;

    IF COL_LENGTH('KeHoachBaoQuan', 'dot_ke_hoach') IS NULL
    BEGIN
      ALTER TABLE KeHoachBaoQuan ADD dot_ke_hoach NVARCHAR(255) NULL;
    END;

    IF COL_LENGTH('KeHoachBaoQuanTongHop', 'dot_ke_hoach') IS NULL
    BEGIN
      ALTER TABLE KeHoachBaoQuanTongHop ADD dot_ke_hoach NVARCHAR(255) NULL;
    END;
  `);

  await pool.request().query(`
    UPDATE KeHoachBaoQuan
    SET dot_ke_hoach = ten_ke_hoach
    WHERE dot_ke_hoach IS NULL OR LTRIM(RTRIM(dot_ke_hoach)) = '';
  `);

  await pool.request().query(`
    UPDATE KeHoachBaoQuanTongHop
    SET dot_ke_hoach = ten_ke_hoach
    WHERE dot_ke_hoach IS NULL OR LTRIM(RTRIM(dot_ke_hoach)) = '';
  `);
};

const getTongHopInfo = async (pool, tongHopId) => {
  await ensureTongHopSchema(pool);

  const result = await pool.request()
    .input("tong_hop_id", sql.Int, tongHopId)
    .query(`
      SELECT
        th.tong_hop_id,
        th.tau_id,
        th.ten_ke_hoach,
        th.dot_ke_hoach,
        th.loai_ke_hoach,
        th.tu_ngay,
        th.den_ngay,
        th.trang_thai,
        th.thuyen_truong_id,
        th.ngay_gui,
        th.nguoi_phe_duyet_id,
        th.ngay_phe_duyet,
        th.ghi_chu,
        t.ten_tau,
        t.hai_doi_id
      FROM KeHoachBaoQuanTongHop th
      LEFT JOIN Tau t ON th.tau_id = t.tau_id
      WHERE th.tong_hop_id = @tong_hop_id
    `);

  return result.recordset[0] || null;
};

const createTongHopForGroup = async (
  pool,
  { tauId, dotKeHoach, loaiKeHoach, tuNgay, denNgay, thuyenTruongId }
) => {
  await ensureTongHopSchema(pool);
  const normalizedDotKeHoach = String(dotKeHoach || "").trim();

  if (!normalizedDotKeHoach) {
    return {
      ok: false,
      statusCode: 400,
      error: "Vui lòng chọn đợt kế hoạch để tổng hợp"
    };
  }

  const plansResult = await pool.request()
    .input("tau_id", sql.Int, tauId)
    .input("dot_ke_hoach", sql.NVarChar, normalizedDotKeHoach)
    .input("loai_ke_hoach", sql.NVarChar, loaiKeHoach)
    .input("tu_ngay", sql.Date, tuNgay)
    .input("den_ngay", sql.Date, denNgay)
    .input("trang_thai", sql.NVarChar, CAPTAIN_APPROVED_STATUS)
    .query(`
      SELECT
        kh.plan_id,
        kh.nguoi_lap_id,
        kh.ten_ke_hoach,
        kh.dot_ke_hoach,
        kh.loai_ke_hoach,
        kh.tu_ngay,
        kh.den_ngay,
        kh.tau_id,
        kh.nganh_id,
        t.ten_tau,
        t.hai_doi_id,
        n.ten_nganh
      FROM KeHoachBaoQuan kh
      LEFT JOIN Tau t ON kh.tau_id = t.tau_id
      LEFT JOIN Nganh n ON kh.nganh_id = n.nganh_id
      WHERE kh.tau_id = @tau_id
        AND kh.dot_ke_hoach = @dot_ke_hoach
        AND kh.loai_ke_hoach = @loai_ke_hoach
        AND kh.tu_ngay = @tu_ngay
        AND kh.den_ngay = @den_ngay
        AND kh.trang_thai = @trang_thai
        AND kh.tong_hop_id IS NULL
      ORDER BY n.ten_nganh, kh.plan_id
    `);

  const plans = plansResult.recordset;

  if (plans.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      error: "Không có kế hoạch ngành nào đã được Thuyền trưởng duyệt để tổng hợp"
    };
  }

  const firstPlan = plans[0];
  const tenTau = firstPlan.ten_tau || `tàu ${firstPlan.tau_id}`;
  const tenKeHoach = `Tổng hợp ${normalizedDotKeHoach} - ${tenTau}`;
  const danhSachNganh = plans.map((item) => item.ten_nganh).filter(Boolean).join(", ");

  const insertResult = await pool.request()
    .input("tau_id", sql.Int, tauId)
    .input("ten_ke_hoach", sql.NVarChar, tenKeHoach)
    .input("dot_ke_hoach", sql.NVarChar, normalizedDotKeHoach)
    .input("loai_ke_hoach", sql.NVarChar, loaiKeHoach)
    .input("tu_ngay", sql.Date, tuNgay)
    .input("den_ngay", sql.Date, denNgay)
    .input("trang_thai", sql.NVarChar, SENT_HAIDOI_STATUS)
    .input("thuyen_truong_id", sql.Int, thuyenTruongId || null)
    .input("ghi_chu", sql.NVarChar, danhSachNganh ? `Tổng hợp các ngành: ${danhSachNganh}` : "")
    .query(`
      INSERT INTO KeHoachBaoQuanTongHop
      (
        tau_id,
        ten_ke_hoach,
        dot_ke_hoach,
        loai_ke_hoach,
        tu_ngay,
        den_ngay,
        trang_thai,
        thuyen_truong_id,
        ngay_gui,
        ghi_chu
      )
      OUTPUT INSERTED.tong_hop_id
      VALUES
      (
        @tau_id,
        @ten_ke_hoach,
        @dot_ke_hoach,
        @loai_ke_hoach,
        @tu_ngay,
        @den_ngay,
        @trang_thai,
        @thuyen_truong_id,
        GETDATE(),
        @ghi_chu
      )
    `);

  const tongHopId = insertResult.recordset[0]?.tong_hop_id;

  await pool.request()
    .input("tau_id", sql.Int, tauId)
    .input("dot_ke_hoach", sql.NVarChar, normalizedDotKeHoach)
    .input("loai_ke_hoach", sql.NVarChar, loaiKeHoach)
    .input("tu_ngay", sql.Date, tuNgay)
    .input("den_ngay", sql.Date, denNgay)
    .input("current_status", sql.NVarChar, CAPTAIN_APPROVED_STATUS)
    .input("next_status", sql.NVarChar, SENT_HAIDOI_STATUS)
    .input("tong_hop_id", sql.Int, tongHopId)
    .query(`
      UPDATE KeHoachBaoQuan
      SET
        trang_thai = @next_status,
        tong_hop_id = @tong_hop_id
      WHERE tau_id = @tau_id
        AND dot_ke_hoach = @dot_ke_hoach
        AND loai_ke_hoach = @loai_ke_hoach
        AND tu_ngay = @tu_ngay
        AND den_ngay = @den_ngay
        AND trang_thai = @current_status
        AND tong_hop_id IS NULL
    `);

  const haiDoiApproverIds = await findUsersForNotification(pool, {
    haiDoiId: firstPlan.hai_doi_id,
    roleCheck: isHaiDoiApprover
  });

  await notifyUsers(pool, haiDoiApproverIds, {
    loai: "BQDP_KSDK_GUI_HAI_DOI",
    tieuDe: "Kế hoạch BQĐP-KSĐK tổng hợp chờ Hải đội phê duyệt",
    noiDung: `${tenKeHoach} đã được Thuyền trưởng tổng hợp từ ${plans.length} ngành và gửi Hải đội.`,
    planId: Number(tongHopId),
    doiTuongLoai: "KeHoachBaoQuanTongHop"
  });

  return {
    ok: true,
    tongHopId,
    plans,
    tenKeHoach
  };
};

const validateTrangBiBelongsToPlan = async (pool, planId, trangBiId) => {
  const result = await pool.request()
    .input("plan_id", sql.Int, planId)
    .input("trang_bi_id", sql.Int, trangBiId)
    .query(`
      SELECT tb.trang_bi_id
      FROM KeHoachBaoQuan kh
      INNER JOIN TrangBiKyThuat tb
        ON tb.trang_bi_id = @trang_bi_id
        AND tb.nganh_id = kh.nganh_id
      WHERE kh.plan_id = @plan_id
    `);

  return result.recordset.length > 0;
};

router.get("/", async (req, res) => {
  try {
    const { vai_tro, tau_id, nganh_id, hai_doi_id } = req.query;
    const pool = await connectDB();
    await ensureTongHopSchema(pool);
    const request = pool.request();

    let whereClause = "";

    if ((isTruongNganh(vai_tro) || isNhanVienKyThuat(vai_tro)) && nganh_id) {
      request.input("nganh_id", sql.Int, Number(nganh_id));
      whereClause = "WHERE kh.nganh_id = @nganh_id";
    } else if (isThuyenTruong(vai_tro) && tau_id) {
      request.input("tau_id", sql.Int, Number(tau_id));
      whereClause = "WHERE kh.tau_id = @tau_id";
    } else if (isHaiDoiApprover(vai_tro) && hai_doi_id) {
      const result = await pool.request()
        .input("hai_doi_id", sql.Int, Number(hai_doi_id))
        .query(`
          SELECT
            th.tong_hop_id AS plan_id,
            th.tong_hop_id,
            CAST(1 AS bit) AS is_tong_hop,
            th.thuyen_truong_id AS nguoi_lap_id,
            th.tau_id,
            CAST(NULL AS int) AS nganh_id,
            th.ten_ke_hoach,
            th.dot_ke_hoach,
            th.loai_ke_hoach,
            th.tu_ngay,
            th.den_ngay,
            th.trang_thai,
            th.ngay_gui AS ngay_tao,
            th.nguoi_phe_duyet_id,
            th.ngay_phe_duyet,
            th.ghi_chu,
            tt.ho_ten AS nguoi_lap,
            pd.ho_ten AS nguoi_phe_duyet,
            t.ten_tau,
            t.ky_hieu_tau,
            STUFF((
              SELECT ', ' + n2.ten_nganh
              FROM KeHoachBaoQuan kh2
              LEFT JOIN Nganh n2 ON kh2.nganh_id = n2.nganh_id
              WHERE kh2.tong_hop_id = th.tong_hop_id
              ORDER BY n2.ten_nganh
              FOR XML PATH(''), TYPE
            ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS ten_nganh,
            hd.ten_hai_doi,
            COUNT(DISTINCT kh.plan_id) AS so_ke_hoach_nganh,
            COUNT(ct.detail_id) AS so_chi_tiet
          FROM KeHoachBaoQuanTongHop th
          LEFT JOIN Tau t ON th.tau_id = t.tau_id
          LEFT JOIN HaiDoi hd ON t.hai_doi_id = hd.hai_doi_id
          LEFT JOIN NguoiDung tt ON th.thuyen_truong_id = tt.user_id
          LEFT JOIN NguoiDung pd ON th.nguoi_phe_duyet_id = pd.user_id
          LEFT JOIN KeHoachBaoQuan kh ON th.tong_hop_id = kh.tong_hop_id
          LEFT JOIN ChiTietKeHoachBaoQuan ct ON kh.plan_id = ct.plan_id
          WHERE t.hai_doi_id = @hai_doi_id
          GROUP BY
            th.tong_hop_id,
            th.thuyen_truong_id,
            th.tau_id,
            th.ten_ke_hoach,
            th.dot_ke_hoach,
            th.loai_ke_hoach,
            th.tu_ngay,
            th.den_ngay,
            th.trang_thai,
            th.ngay_gui,
            th.nguoi_phe_duyet_id,
            th.ngay_phe_duyet,
            th.ghi_chu,
            tt.ho_ten,
            pd.ho_ten,
            t.ten_tau,
            t.ky_hieu_tau,
            hd.ten_hai_doi
          ORDER BY th.tong_hop_id DESC
        `);

      return res.json(result.recordset);
    }

    const result = await request.query(`
      SELECT
        kh.plan_id,
        kh.nguoi_lap_id,
        kh.tau_id,
        kh.nganh_id,
        kh.ten_ke_hoach,
        kh.dot_ke_hoach,
        kh.loai_ke_hoach,
        kh.tu_ngay,
        kh.den_ngay,
        kh.trang_thai,
        kh.ngay_tao,
        kh.nguoi_phe_duyet_id,
        kh.ngay_phe_duyet,
        kh.tong_hop_id,
        CAST(0 AS bit) AS is_tong_hop,
        kh.ghi_chu,
        nd.ho_ten AS nguoi_lap,
        pd.ho_ten AS nguoi_phe_duyet,
        t.ten_tau,
        t.ky_hieu_tau,
        n.ten_nganh,
        hd.ten_hai_doi,
        COUNT(ct.detail_id) AS so_chi_tiet
      FROM KeHoachBaoQuan kh
      LEFT JOIN NguoiDung nd ON kh.nguoi_lap_id = nd.user_id
      LEFT JOIN NguoiDung pd ON kh.nguoi_phe_duyet_id = pd.user_id
      LEFT JOIN Tau t ON kh.tau_id = t.tau_id
      LEFT JOIN Nganh n ON kh.nganh_id = n.nganh_id
      LEFT JOIN HaiDoi hd ON t.hai_doi_id = hd.hai_doi_id
      LEFT JOIN ChiTietKeHoachBaoQuan ct ON kh.plan_id = ct.plan_id
      ${whereClause}
      GROUP BY
        kh.plan_id,
        kh.nguoi_lap_id,
        kh.tau_id,
        kh.nganh_id,
        kh.ten_ke_hoach,
        kh.dot_ke_hoach,
        kh.loai_ke_hoach,
        kh.tu_ngay,
        kh.den_ngay,
        kh.trang_thai,
        kh.ngay_tao,
        kh.nguoi_phe_duyet_id,
        kh.ngay_phe_duyet,
        kh.tong_hop_id,
        kh.ghi_chu,
        nd.ho_ten,
        pd.ho_ten,
        t.ten_tau,
        t.ky_hieu_tau,
        n.ten_nganh,
        hd.ten_hai_doi
      ORDER BY kh.plan_id DESC
    `);

    res.json(result.recordset);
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
      nguoi_lap_id,
      tau_id,
      nganh_id,
      ten_ke_hoach,
      dot_ke_hoach,
      loai_ke_hoach,
      tu_ngay,
      den_ngay,
      ghi_chu
    } = req.body;

    if (!nguoi_lap_id || !tau_id || !nganh_id || !ten_ke_hoach || !tu_ngay || !den_ngay) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng nhập đầy đủ người lập, tàu, ngành, tên kế hoạch và thời gian"
      });
    }

    const pool = await connectDB();
    await ensureTongHopSchema(pool);
    const normalizedDotKeHoach = String(dot_ke_hoach || ten_ke_hoach).trim();

    const result = await pool.request()
      .input("nguoi_lap_id", sql.Int, nguoi_lap_id)
      .input("tau_id", sql.Int, tau_id)
      .input("nganh_id", sql.Int, nganh_id)
      .input("ten_ke_hoach", sql.NVarChar, ten_ke_hoach)
      .input("dot_ke_hoach", sql.NVarChar, normalizedDotKeHoach)
      .input("loai_ke_hoach", sql.NVarChar, loai_ke_hoach || "Tuần")
      .input("tu_ngay", sql.Date, tu_ngay)
      .input("den_ngay", sql.Date, den_ngay)
      .input("trang_thai", sql.NVarChar, DRAFT_STATUS)
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        INSERT INTO KeHoachBaoQuan
        (
          nguoi_lap_id,
          tau_id,
          nganh_id,
          ten_ke_hoach,
          dot_ke_hoach,
          loai_ke_hoach,
          tu_ngay,
          den_ngay,
          trang_thai,
          ngay_tao,
          ghi_chu
        )
        OUTPUT INSERTED.plan_id
        VALUES
        (
          @nguoi_lap_id,
          @tau_id,
          @nganh_id,
          @ten_ke_hoach,
          @dot_ke_hoach,
          @loai_ke_hoach,
          @tu_ngay,
          @den_ngay,
          @trang_thai,
          GETDATE(),
          @ghi_chu
        )
      `);

    res.json({
      success: true,
      message: "Tạo kế hoạch BQĐP và KSĐK thành công",
      plan_id: result.recordset[0]?.plan_id
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      ten_ke_hoach,
      dot_ke_hoach,
      loai_ke_hoach,
      tu_ngay,
      den_ngay,
      ghi_chu
    } = req.body;

    const pool = await connectDB();
    await ensureTongHopSchema(pool);
    const draftCheck = await ensureDraftPlan(pool, id);

    if (!draftCheck.ok) {
      return res.status(draftCheck.statusCode).json({
        success: false,
        error: draftCheck.error
      });
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .input("ten_ke_hoach", sql.NVarChar, ten_ke_hoach)
      .input("dot_ke_hoach", sql.NVarChar, String(dot_ke_hoach || ten_ke_hoach).trim())
      .input("loai_ke_hoach", sql.NVarChar, loai_ke_hoach || "Tuần")
      .input("tu_ngay", sql.Date, tu_ngay)
      .input("den_ngay", sql.Date, den_ngay)
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        UPDATE KeHoachBaoQuan
        SET
          ten_ke_hoach = @ten_ke_hoach,
          dot_ke_hoach = @dot_ke_hoach,
          loai_ke_hoach = @loai_ke_hoach,
          tu_ngay = @tu_ngay,
          den_ngay = @den_ngay,
          ghi_chu = @ghi_chu
        WHERE plan_id = @plan_id
      `);

    res.json({
      success: true,
      message: "Cập nhật kế hoạch thành công"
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
    const draftCheck = await ensureDraftPlan(pool, id);

    if (!draftCheck.ok) {
      return res.status(draftCheck.statusCode).json({
        success: false,
        error: draftCheck.error
      });
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        DELETE FROM ChiTietKeHoachBaoQuan
        WHERE plan_id = @plan_id;

        DELETE FROM KeHoachBaoQuan
        WHERE plan_id = @plan_id;
      `);

    res.json({
      success: true,
      message: "Xóa kế hoạch thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/gui-thuyen-truong/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await connectDB();
    const draftCheck = await ensureDraftPlan(pool, id);

    if (!draftCheck.ok) {
      return res.status(draftCheck.statusCode).json({
        success: false,
        error: draftCheck.error
      });
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .input("trang_thai", sql.NVarChar, SENT_CAPTAIN_STATUS)
      .query(`
        UPDATE KeHoachBaoQuan
        SET trang_thai = @trang_thai
        WHERE plan_id = @plan_id
      `);

    const planInfo = await getPlanInfo(pool, id);
    if (planInfo) {
      const captainIds = await findUsersForNotification(pool, {
        tauId: planInfo.tau_id,
        roleCheck: isThuyenTruong,
        excludeIds: [planInfo.nguoi_lap_id]
      });

      await notifyUsers(pool, captainIds, {
        loai: "BQDP_KSDK_GUI_THUYEN_TRUONG",
        tieuDe: "Kế hoạch BQĐP-KSĐK mới",
        noiDung: `${planInfo.ten_ke_hoach} của ${planInfo.ten_nganh || "ngành"} đã được gửi lên Thuyền trưởng kiểm tra, phê duyệt.`,
        planId: Number(id)
      });
    }

    res.json({
      success: true,
      message: "Đã gửi kế hoạch lên Thuyền trưởng"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/phe-duyet-thuyen-truong/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await connectDB();
    const status = await getPlanStatus(pool, id);

    if (!status) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy kế hoạch"
      });
    }

    if (status !== SENT_CAPTAIN_STATUS) {
      return res.status(403).json({
        success: false,
        error: "Chỉ phê duyệt khi kế hoạch đã gửi Thuyền trưởng"
      });
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .input("trang_thai", sql.NVarChar, CAPTAIN_APPROVED_STATUS)
      .query(`
        UPDATE KeHoachBaoQuan
        SET trang_thai = @trang_thai
        WHERE plan_id = @plan_id
      `);

    const planInfo = await getPlanInfo(pool, id);
    if (planInfo?.nguoi_lap_id) {
      await notifyUsers(pool, [planInfo.nguoi_lap_id], {
        loai: "BQDP_KSDK_THUYEN_TRUONG_DUYET",
        tieuDe: "Kế hoạch BQĐP-KSĐK đã được Thuyền trưởng duyệt",
        noiDung: `${planInfo.ten_ke_hoach} đã được Thuyền trưởng phê duyệt. Kế hoạch đang chờ tổng hợp gửi Hải đội.`,
        planId: Number(id)
      });
    }

    res.json({
      success: true,
      message: "Thuyền trưởng đã phê duyệt kế hoạch"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/tu-choi-thuyen-truong/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await connectDB();
    const status = await getPlanStatus(pool, id);

    if (!status) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy kế hoạch"
      });
    }

    if (status !== SENT_CAPTAIN_STATUS) {
      return res.status(403).json({
        success: false,
        error: "Chỉ từ chối khi kế hoạch đã gửi Thuyền trưởng"
      });
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .input("trang_thai", sql.NVarChar, REJECTED_STATUS)
      .query(`
        UPDATE KeHoachBaoQuan
        SET trang_thai = @trang_thai
        WHERE plan_id = @plan_id
      `);

    const planInfo = await getPlanInfo(pool, id);
    if (planInfo?.nguoi_lap_id) {
      await notifyUsers(pool, [planInfo.nguoi_lap_id], {
        loai: "BQDP_KSDK_THUYEN_TRUONG_TU_CHOI",
        tieuDe: "Kế hoạch BQĐP-KSĐK bị Thuyền trưởng từ chối",
        noiDung: `${planInfo.ten_ke_hoach} đã bị Thuyền trưởng từ chối. Bấm vào thông báo để xem lại kế hoạch.`,
        planId: Number(id)
      });
    }

    res.json({
      success: true,
      message: "Thuyền trưởng đã từ chối kế hoạch"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.post("/tong-hop-gui-hai-doi", async (req, res) => {
  try {
    const { tau_id, dot_ke_hoach, loai_ke_hoach, tu_ngay, den_ngay, thuyen_truong_id } = req.body;

    if (!tau_id || !dot_ke_hoach || !loai_ke_hoach || !tu_ngay || !den_ngay) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng chọn đúng tàu, đợt kế hoạch, chu kỳ và thời gian để tổng hợp"
      });
    }

    const pool = await connectDB();
    const result = await createTongHopForGroup(pool, {
      tauId: Number(tau_id),
      dotKeHoach: dot_ke_hoach,
      loaiKeHoach: loai_ke_hoach,
      tuNgay: tu_ngay,
      denNgay: den_ngay,
      thuyenTruongId: thuyen_truong_id ? Number(thuyen_truong_id) : null
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        success: false,
        error: result.error
      });
    }

    res.json({
      success: true,
      message: `Đã tổng hợp ${result.plans.length} kế hoạch ngành và gửi Hải đội`,
      tong_hop_id: result.tongHopId
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/gui-hai-doi/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { thuyen_truong_id } = req.body;
    const pool = await connectDB();
    const status = await getPlanStatus(pool, id);

    if (!status) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy kế hoạch"
      });
    }

    if (status !== CAPTAIN_APPROVED_STATUS) {
      return res.status(403).json({
        success: false,
        error: "Chỉ gửi Hải đội khi kế hoạch đã được Thuyền trưởng phê duyệt"
      });
    }

    const groupPlanInfo = await getPlanInfo(pool, id);
    const result = await createTongHopForGroup(pool, {
      tauId: Number(groupPlanInfo.tau_id),
      dotKeHoach: groupPlanInfo.dot_ke_hoach,
      loaiKeHoach: groupPlanInfo.loai_ke_hoach,
      tuNgay: groupPlanInfo.tu_ngay,
      denNgay: groupPlanInfo.den_ngay,
      thuyenTruongId: thuyen_truong_id ? Number(thuyen_truong_id) : null
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        success: false,
        error: result.error
      });
    }

    return res.json({
      success: true,
      message: `Đã tổng hợp ${result.plans.length} kế hoạch ngành và gửi Hải đội`,
      tong_hop_id: result.tongHopId
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/tong-hop/:id/phe-duyet", async (req, res) => {
  try {
    const { id } = req.params;
    const { nguoi_phe_duyet_id } = req.body;
    const pool = await connectDB();
    const tongHopInfo = await getTongHopInfo(pool, id);

    if (!tongHopInfo) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy bản tổng hợp"
      });
    }

    if (tongHopInfo.trang_thai !== SENT_HAIDOI_STATUS) {
      return res.status(403).json({
        success: false,
        error: "Chỉ phê duyệt bản tổng hợp đã gửi Hải đội"
      });
    }

    await pool.request()
      .input("tong_hop_id", sql.Int, id)
      .input("nguoi_phe_duyet_id", sql.Int, nguoi_phe_duyet_id)
      .input("trang_thai", sql.NVarChar, APPROVED_STATUS)
      .query(`
        UPDATE KeHoachBaoQuanTongHop
        SET
          trang_thai = @trang_thai,
          nguoi_phe_duyet_id = @nguoi_phe_duyet_id,
          ngay_phe_duyet = GETDATE()
        WHERE tong_hop_id = @tong_hop_id;

        UPDATE KeHoachBaoQuan
        SET
          trang_thai = @trang_thai,
          nguoi_phe_duyet_id = @nguoi_phe_duyet_id,
          ngay_phe_duyet = GETDATE()
        WHERE tong_hop_id = @tong_hop_id;
      `);

    const childPlans = await pool.request()
      .input("tong_hop_id", sql.Int, id)
      .query(`
        SELECT plan_id, nguoi_lap_id
        FROM KeHoachBaoQuan
        WHERE tong_hop_id = @tong_hop_id
      `);

    const captainIds = await findUsersForNotification(pool, {
      tauId: tongHopInfo.tau_id,
      roleCheck: isThuyenTruong
    });

    await notifyUsers(pool, captainIds, {
      loai: "BQDP_KSDK_HAI_DOI_DUYET",
      tieuDe: "Kế hoạch BQĐP-KSĐK tổng hợp đã được Hải đội phê duyệt",
      noiDung: `${tongHopInfo.ten_ke_hoach} đã được Hải đội phê duyệt.`,
      planId: Number(id),
      doiTuongLoai: "KeHoachBaoQuanTongHop"
    });

    for (const childPlan of childPlans.recordset) {
      await notifyUsers(pool, [childPlan.nguoi_lap_id], {
        loai: "BQDP_KSDK_HAI_DOI_DUYET",
        tieuDe: "Kế hoạch BQĐP-KSĐK đã được Hải đội phê duyệt",
        noiDung: `${tongHopInfo.ten_ke_hoach} đã được Hải đội phê duyệt trong bản tổng hợp của tàu.`,
        planId: Number(childPlan.plan_id)
      });
    }

    res.json({
      success: true,
      message: "Phê duyệt bản tổng hợp thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/tong-hop/:id/tu-choi", async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await connectDB();
    const tongHopInfo = await getTongHopInfo(pool, id);

    if (!tongHopInfo) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy bản tổng hợp"
      });
    }

    if (tongHopInfo.trang_thai !== SENT_HAIDOI_STATUS) {
      return res.status(403).json({
        success: false,
        error: "Chỉ từ chối bản tổng hợp đã gửi Hải đội"
      });
    }

    await pool.request()
      .input("tong_hop_id", sql.Int, id)
      .input("trang_thai", sql.NVarChar, REJECTED_STATUS)
      .query(`
        UPDATE KeHoachBaoQuanTongHop
        SET trang_thai = @trang_thai
        WHERE tong_hop_id = @tong_hop_id;

        UPDATE KeHoachBaoQuan
        SET trang_thai = @trang_thai
        WHERE tong_hop_id = @tong_hop_id;
      `);

    const childPlans = await pool.request()
      .input("tong_hop_id", sql.Int, id)
      .query(`
        SELECT plan_id, nguoi_lap_id
        FROM KeHoachBaoQuan
        WHERE tong_hop_id = @tong_hop_id
      `);

    const captainIds = await findUsersForNotification(pool, {
      tauId: tongHopInfo.tau_id,
      roleCheck: isThuyenTruong
    });

    await notifyUsers(pool, captainIds, {
      loai: "BQDP_KSDK_HAI_DOI_TU_CHOI",
      tieuDe: "Kế hoạch BQĐP-KSĐK tổng hợp bị Hải đội từ chối",
      noiDung: `${tongHopInfo.ten_ke_hoach} đã bị Hải đội từ chối.`,
      planId: Number(id),
      doiTuongLoai: "KeHoachBaoQuanTongHop"
    });

    for (const childPlan of childPlans.recordset) {
      await notifyUsers(pool, [childPlan.nguoi_lap_id], {
        loai: "BQDP_KSDK_HAI_DOI_TU_CHOI",
        tieuDe: "Kế hoạch BQĐP-KSĐK bị Hải đội từ chối",
        noiDung: `${tongHopInfo.ten_ke_hoach} đã bị Hải đội từ chối trong bản tổng hợp của tàu.`,
        planId: Number(childPlan.plan_id)
      });
    }

    res.json({
      success: true,
      message: "Đã từ chối bản tổng hợp"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/phe-duyet/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { nguoi_phe_duyet_id } = req.body;
    const pool = await connectDB();
    const status = await getPlanStatus(pool, id);

    if (!status) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy kế hoạch"
      });
    }

    if (status !== SENT_HAIDOI_STATUS) {
      return res.status(403).json({
        success: false,
        error: "Chỉ phê duyệt kế hoạch đã gửi Hải đội"
      });
    }

    const planForApproval = await getPlanInfo(pool, id);
    if (planForApproval?.tong_hop_id) {
      return res.status(403).json({
        success: false,
        error: "Kế hoạch này thuộc bản tổng hợp, vui lòng phê duyệt bản tổng hợp"
      });
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .input("nguoi_phe_duyet_id", sql.Int, nguoi_phe_duyet_id)
      .input("trang_thai", sql.NVarChar, APPROVED_STATUS)
      .query(`
        UPDATE KeHoachBaoQuan
        SET
          trang_thai = @trang_thai,
          nguoi_phe_duyet_id = @nguoi_phe_duyet_id,
          ngay_phe_duyet = GETDATE()
        WHERE plan_id = @plan_id
      `);

    const planInfo = await getPlanInfo(pool, id);
    if (planInfo) {
      const captainIds = await findUsersForNotification(pool, {
        tauId: planInfo.tau_id,
        roleCheck: isThuyenTruong
      });

      await notifyUsers(pool, [planInfo.nguoi_lap_id, ...captainIds], {
        loai: "BQDP_KSDK_HAI_DOI_DUYET",
        tieuDe: "Kế hoạch BQĐP-KSĐK đã được Hải đội phê duyệt",
        noiDung: `${planInfo.ten_ke_hoach} đã được Hải đội phê duyệt.`,
        planId: Number(id)
      });
    }

    res.json({
      success: true,
      message: "Phê duyệt kế hoạch thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/tu-choi/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await connectDB();
    const status = await getPlanStatus(pool, id);

    if (!status) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy kế hoạch"
      });
    }

    if (status !== SENT_HAIDOI_STATUS) {
      return res.status(403).json({
        success: false,
        error: "Chỉ từ chối kế hoạch đã gửi Hải đội"
      });
    }

    const planForReject = await getPlanInfo(pool, id);
    if (planForReject?.tong_hop_id) {
      return res.status(403).json({
        success: false,
        error: "Kế hoạch này thuộc bản tổng hợp, vui lòng từ chối bản tổng hợp"
      });
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .input("trang_thai", sql.NVarChar, REJECTED_STATUS)
      .query(`
        UPDATE KeHoachBaoQuan
        SET trang_thai = @trang_thai
        WHERE plan_id = @plan_id
      `);

    const planInfo = await getPlanInfo(pool, id);
    if (planInfo) {
      const captainIds = await findUsersForNotification(pool, {
        tauId: planInfo.tau_id,
        roleCheck: isThuyenTruong
      });

      await notifyUsers(pool, [planInfo.nguoi_lap_id, ...captainIds], {
        loai: "BQDP_KSDK_HAI_DOI_TU_CHOI",
        tieuDe: "Kế hoạch BQĐP-KSĐK bị Hải đội từ chối",
        noiDung: `${planInfo.ten_ke_hoach} đã bị Hải đội từ chối. Bấm vào thông báo để xem lại kế hoạch.`,
        planId: Number(id)
      });
    }

    res.json({
      success: true,
      message: "Đã từ chối kế hoạch"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.get("/tong-hop/:id/chitiet", async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await connectDB();
    await ensureTongHopSchema(pool);

    const result = await pool.request()
      .input("tong_hop_id", sql.Int, id)
      .query(`
        SELECT
          ct.detail_id,
          ct.plan_id,
          kh.plan_id AS source_plan_id,
          kh.ten_ke_hoach AS ten_ke_hoach_nganh,
          kh.nguoi_lap_id,
          nd.ho_ten AS nguoi_lap,
          kh.nganh_id,
          n.ten_nganh,
          ct.trang_bi_id,
          ct.stt,
          ct.noi_dung_cong_viec,
          ct.phuong_phap_thuc_hien,
          ct.du_tinh_so_nguoi,
          ct.du_tinh_thoi_gian,
          ct.thuc_te_so_nguoi,
          ct.thuc_te_thoi_gian,
          ct.ket_qua,
          ct.ghi_chu,
          tb.ma_trang_bi,
          tb.ten_trang_bi,
          tb.loai_trang_bi
        FROM KeHoachBaoQuan kh
        INNER JOIN ChiTietKeHoachBaoQuan ct ON kh.plan_id = ct.plan_id
        LEFT JOIN Nganh n ON kh.nganh_id = n.nganh_id
        LEFT JOIN NguoiDung nd ON kh.nguoi_lap_id = nd.user_id
        LEFT JOIN TrangBiKyThuat tb ON ct.trang_bi_id = tb.trang_bi_id
        WHERE kh.tong_hop_id = @tong_hop_id
        ORDER BY n.ten_nganh ASC, tb.ten_trang_bi ASC, ct.stt ASC, ct.detail_id ASC
      `);

    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.get("/:id/chitiet", async (req, res) => {
  try {
    const { id } = req.params;
    const { user_id, vai_tro } = req.query;
    const pool = await connectDB();
    const request = pool.request().input("plan_id", sql.Int, id);
    let accessJoin = "";
    let accessWhere = "";

    if (isNhanVienKyThuat(vai_tro) && user_id) {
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
            FOREIGN KEY (trang_bi_id)
              REFERENCES TrangBiKyThuat(trang_bi_id),
            FOREIGN KEY (nhan_vien_id)
              REFERENCES NguoiDung(user_id),
            FOREIGN KEY (nguoi_phan_cong_id)
              REFERENCES NguoiDung(user_id)
          )
        END
      `);
      request.input("user_id", sql.Int, Number(user_id));
      accessJoin = `
        INNER JOIN PhanCongTrangBi pc
          ON ct.trang_bi_id = pc.trang_bi_id
          AND pc.nhan_vien_id = @user_id
          AND pc.trang_thai = 1
      `;
    }

    const result = await request.query(`
        SELECT
          ct.detail_id,
          ct.plan_id,
          ct.trang_bi_id,
          ct.stt,
          ct.noi_dung_cong_viec,
          ct.phuong_phap_thuc_hien,
          ct.du_tinh_so_nguoi,
          ct.du_tinh_thoi_gian,
          ct.thuc_te_so_nguoi,
          ct.thuc_te_thoi_gian,
          ct.ket_qua,
          ct.ghi_chu,
          tb.ma_trang_bi,
          tb.ten_trang_bi,
          tb.loai_trang_bi
        FROM ChiTietKeHoachBaoQuan ct
        ${accessJoin}
        LEFT JOIN TrangBiKyThuat tb ON ct.trang_bi_id = tb.trang_bi_id
        WHERE ct.plan_id = @plan_id
        ${accessWhere}
        ORDER BY ct.stt ASC, ct.detail_id ASC
      `);

    res.json(result.recordset);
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
      trang_bi_id,
      stt,
      noi_dung_cong_viec,
      phuong_phap_thuc_hien,
      du_tinh_so_nguoi,
      du_tinh_thoi_gian,
      thuc_te_so_nguoi,
      thuc_te_thoi_gian,
      ket_qua,
      ghi_chu
    } = req.body;

    if (!trang_bi_id || !noi_dung_cong_viec) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng chọn trang bị và nhập nội dung công việc"
      });
    }

    const pool = await connectDB();
    const draftCheck = await ensureDraftPlan(pool, id);

    if (!draftCheck.ok) {
      return res.status(draftCheck.statusCode).json({
        success: false,
        error: draftCheck.error
      });
    }

    const isValidEquipment = await validateTrangBiBelongsToPlan(pool, id, trang_bi_id);

    if (!isValidEquipment) {
      return res.status(403).json({
        success: false,
        error: "Chỉ được thêm trang bị thuộc ngành của kế hoạch"
      });
    }

    let nextStt = stt;

    if (!nextStt) {
      const maxResult = await pool.request()
        .input("plan_id", sql.Int, id)
        .query(`
          SELECT ISNULL(MAX(stt), 0) + 1 AS next_stt
          FROM ChiTietKeHoachBaoQuan
          WHERE plan_id = @plan_id
        `);

      nextStt = maxResult.recordset[0]?.next_stt || 1;
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .input("trang_bi_id", sql.Int, trang_bi_id)
      .input("stt", sql.Int, nextStt)
      .input("noi_dung_cong_viec", sql.NVarChar, noi_dung_cong_viec)
      .input("phuong_phap_thuc_hien", sql.NVarChar, phuong_phap_thuc_hien || "")
      .input("du_tinh_so_nguoi", sql.Int, du_tinh_so_nguoi || null)
      .input("du_tinh_thoi_gian", sql.NVarChar, du_tinh_thoi_gian || "")
      .input("thuc_te_so_nguoi", sql.Int, thuc_te_so_nguoi || null)
      .input("thuc_te_thoi_gian", sql.NVarChar, thuc_te_thoi_gian || "")
      .input("ket_qua", sql.NVarChar, ket_qua || "")
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        INSERT INTO ChiTietKeHoachBaoQuan
        (
          plan_id,
          trang_bi_id,
          stt,
          noi_dung_cong_viec,
          phuong_phap_thuc_hien,
          du_tinh_so_nguoi,
          du_tinh_thoi_gian,
          thuc_te_so_nguoi,
          thuc_te_thoi_gian,
          ket_qua,
          ghi_chu
        )
        VALUES
        (
          @plan_id,
          @trang_bi_id,
          @stt,
          @noi_dung_cong_viec,
          @phuong_phap_thuc_hien,
          @du_tinh_so_nguoi,
          @du_tinh_thoi_gian,
          @thuc_te_so_nguoi,
          @thuc_te_thoi_gian,
          @ket_qua,
          @ghi_chu
        )
      `);

    res.json({
      success: true,
      message: "Thêm chi tiết kế hoạch thành công"
    });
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
      trang_bi_id,
      stt,
      noi_dung_cong_viec,
      phuong_phap_thuc_hien,
      du_tinh_so_nguoi,
      du_tinh_thoi_gian,
      thuc_te_so_nguoi,
      thuc_te_thoi_gian,
      ket_qua,
      ghi_chu
    } = req.body;

    const pool = await connectDB();

    const detailResult = await pool.request()
      .input("detail_id", sql.Int, detailId)
      .query(`
        SELECT plan_id
        FROM ChiTietKeHoachBaoQuan
        WHERE detail_id = @detail_id
      `);

    const planId = detailResult.recordset[0]?.plan_id;

    if (!planId) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy chi tiết kế hoạch"
      });
    }

    const draftCheck = await ensureDraftPlan(pool, planId);

    if (!draftCheck.ok) {
      return res.status(draftCheck.statusCode).json({
        success: false,
        error: draftCheck.error
      });
    }

    const isValidEquipment = await validateTrangBiBelongsToPlan(pool, planId, trang_bi_id);

    if (!isValidEquipment) {
      return res.status(403).json({
        success: false,
        error: "Chỉ được chọn trang bị thuộc ngành của kế hoạch"
      });
    }

    await pool.request()
      .input("detail_id", sql.Int, detailId)
      .input("trang_bi_id", sql.Int, trang_bi_id)
      .input("stt", sql.Int, stt || 1)
      .input("noi_dung_cong_viec", sql.NVarChar, noi_dung_cong_viec)
      .input("phuong_phap_thuc_hien", sql.NVarChar, phuong_phap_thuc_hien || "")
      .input("du_tinh_so_nguoi", sql.Int, du_tinh_so_nguoi || null)
      .input("du_tinh_thoi_gian", sql.NVarChar, du_tinh_thoi_gian || "")
      .input("thuc_te_so_nguoi", sql.Int, thuc_te_so_nguoi || null)
      .input("thuc_te_thoi_gian", sql.NVarChar, thuc_te_thoi_gian || "")
      .input("ket_qua", sql.NVarChar, ket_qua || "")
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        UPDATE ChiTietKeHoachBaoQuan
        SET
          trang_bi_id = @trang_bi_id,
          stt = @stt,
          noi_dung_cong_viec = @noi_dung_cong_viec,
          phuong_phap_thuc_hien = @phuong_phap_thuc_hien,
          du_tinh_so_nguoi = @du_tinh_so_nguoi,
          du_tinh_thoi_gian = @du_tinh_thoi_gian,
          thuc_te_so_nguoi = @thuc_te_so_nguoi,
          thuc_te_thoi_gian = @thuc_te_thoi_gian,
          ket_qua = @ket_qua,
          ghi_chu = @ghi_chu
        WHERE detail_id = @detail_id
      `);

    res.json({
      success: true,
      message: "Cập nhật chi tiết kế hoạch thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

router.put("/chitiet/:detailId/ket-qua", async (req, res) => {
  try {
    const { detailId } = req.params;
    const {
      thuc_te_so_nguoi,
      thuc_te_thoi_gian,
      ket_qua,
      ghi_chu,
      user_id
    } = req.body;
    const actualPeople = Number(thuc_te_so_nguoi);
    const actualTime = String(thuc_te_thoi_gian ?? "").trim();
    const resultText = String(ket_qua ?? "").trim();

    if (!Number.isInteger(actualPeople) || actualPeople <= 0 || !actualTime || !resultText) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng nhập đủ Thực tế số người, Thực tế thời gian và Kết quả trước khi lưu"
      });
    }

    const pool = await connectDB();

    const detailResult = await pool.request()
      .input("detail_id", sql.Int, detailId)
      .query(`
        SELECT
          ct.detail_id,
          ct.trang_bi_id,
          kh.trang_thai
        FROM ChiTietKeHoachBaoQuan ct
        INNER JOIN KeHoachBaoQuan kh ON ct.plan_id = kh.plan_id
        WHERE ct.detail_id = @detail_id
      `);

    const detail = detailResult.recordset[0];

    if (!detail) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy chi tiết kế hoạch"
      });
    }

    if (detail.trang_thai !== APPROVED_STATUS) {
      return res.status(403).json({
        success: false,
        error: "Chỉ nhập kết quả khi kế hoạch đã được phê duyệt"
      });
    }

    if (user_id) {
      const access = await getTrangBiAccess(pool, Number(user_id), detail.trang_bi_id);

      if (!access.allowed) {
        return res.status(access.status || 403).json({
          success: false,
          error: access.error || "Bạn không có quyền nhập kết quả cho trang bị này"
        });
      }
    }

    await pool.request()
      .input("detail_id", sql.Int, detailId)
      .input("thuc_te_so_nguoi", sql.Int, actualPeople)
      .input("thuc_te_thoi_gian", sql.NVarChar, actualTime)
      .input("ket_qua", sql.NVarChar, resultText)
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        UPDATE ChiTietKeHoachBaoQuan
        SET
          thuc_te_so_nguoi = @thuc_te_so_nguoi,
          thuc_te_thoi_gian = @thuc_te_thoi_gian,
          ket_qua = @ket_qua,
          ghi_chu = @ghi_chu
        WHERE detail_id = @detail_id
      `);

    res.json({
      success: true,
      message: "Cập nhật kết quả bảo dưỡng sửa chữa thành công"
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

    const detailResult = await pool.request()
      .input("detail_id", sql.Int, detailId)
      .query(`
        SELECT plan_id
        FROM ChiTietKeHoachBaoQuan
        WHERE detail_id = @detail_id
      `);

    const planId = detailResult.recordset[0]?.plan_id;

    if (!planId) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy chi tiết kế hoạch"
      });
    }

    const draftCheck = await ensureDraftPlan(pool, planId);

    if (!draftCheck.ok) {
      return res.status(draftCheck.statusCode).json({
        success: false,
        error: draftCheck.error
      });
    }

    await pool.request()
      .input("detail_id", sql.Int, detailId)
      .query(`
        DELETE FROM ChiTietKeHoachBaoQuan
        WHERE detail_id = @detail_id
      `);

    res.json({
      success: true,
      message: "Xóa chi tiết kế hoạch thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

module.exports = router;
