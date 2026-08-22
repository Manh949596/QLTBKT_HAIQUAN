const express = require("express");
const router = express.Router();

const { connectDB, sql } = require("../config/db");
const { requireSession } = require("../middleware/auth-session");
const {
  buildNextWeekSchedule
} = require("../services/technical-plan-scheduler");
const {
  formatDateVN,
  getApprovalDeadlineForPlanStart
} = require("../services/technical-plan-reminders");

const EDITABLE_PLAN_STATUSES = ["Soạn thảo", "Từ chối"];

const requirePlanAdmin = (req, res, next) => {
  if (!["Admin", "Quản trị viên"].includes(req.user?.ten_vai_tro)) {
    return res.status(403).json({
      success: false,
      error: "Chỉ Quản trị viên/Admin mới được sửa nội dung kế hoạch"
    });
  }

  return next();
};

const getPlanStatus = async (pool, planId) => {
  const result = await pool.request()
    .input("plan_id", sql.Int, planId)
    .query(`
      SELECT trang_thai
      FROM KeHoachKyThuat
      WHERE plan_id = @plan_id
    `);

  return result.recordset[0]?.trang_thai || null;
};

const sendPlanLockedResponse = (res, status) => {
  if (!status) {
    return res.status(404).json({
      success: false,
      error: "Không tìm thấy kế hoạch"
    });
  }

  return res.status(409).json({
    success: false,
    error: `Kế hoạch đang ở trạng thái "${status}", không thể sửa nội dung`
  });
};

const normalizeTime = (value) => {
  if (!value) return null;

  const time = String(value).trim();

  if (/^\d{2}:\d{2}$/.test(time)) {
    return `${time}:00`;
  }

  if (/^\d{2}:\d{2}:\d{2}$/.test(time)) {
    return time;
  }

  return null;
};

const toIdArray = (value) => {
  if (!value) return [];

  const values = Array.isArray(value) ? value : [value];

  return values
    .map((item) => Number(item))
    .filter((item) => Number.isInteger(item) && item > 0);
};

/*
|--------------------------------------------------------------------------
| LẤY DANH SÁCH KẾ HOẠCH
|--------------------------------------------------------------------------
*/
router.get("/", requireSession, async (req, res) => {
  try {
    const pool = await connectDB();
    const isAdmin = ["Admin", "Quản trị viên"].includes(req.user?.ten_vai_tro);
    const isLuDoanTruong = req.user?.ten_vai_tro === "Lữ đoàn trưởng";

    const result = await pool.request()
      .input("is_admin", sql.Bit, isAdmin)
      .input("is_lu_doan_truong", sql.Bit, isLuDoanTruong)
      .query(`
      SELECT 
        kh.plan_id,
        kh.ten_ke_hoach,
        kh.loai_ke_hoach,
        kh.tu_ngay,
        kh.den_ngay,
        kh.cap_lap,
        kh.trang_thai,
        kh.ghi_chu,
        kh.ngay_tao,
        kh.ngay_phe_duyet,
        kh.ngay_ban_hanh,
        nd.ho_ten AS nguoi_lap,
        pd.ho_ten AS nguoi_phe_duyet
      FROM KeHoachKyThuat kh
      LEFT JOIN NguoiDung nd ON kh.nguoi_lap_id = nd.user_id
      LEFT JOIN NguoiDung pd ON kh.nguoi_phe_duyet_id = pd.user_id
      WHERE
        @is_admin = 1
        OR (
          @is_lu_doan_truong = 1
          AND kh.trang_thai IN (N'Chờ phê duyệt', N'Đã phê duyệt')
        )
        OR (
          @is_admin = 0
          AND @is_lu_doan_truong = 0
          AND kh.trang_thai IN (N'Đã ban hành', N'Hoàn thành')
        )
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

/*
|--------------------------------------------------------------------------
| THÊM KẾ HOẠCH
|--------------------------------------------------------------------------
*/
router.post("/", async (req, res) => {
  try {
    const {
      nguoi_lap_id,
      ten_ke_hoach,
      loai_ke_hoach,
      tu_ngay,
      den_ngay,
      cap_lap,
      ghi_chu
    } = req.body;

    const pool = await connectDB();

    await pool.request()
      .input("nguoi_lap_id", sql.Int, nguoi_lap_id)
      .input("ten_ke_hoach", sql.NVarChar, ten_ke_hoach)
      .input("loai_ke_hoach", sql.NVarChar, loai_ke_hoach || "Kế hoạch tuần")
      .input("tu_ngay", sql.Date, tu_ngay)
      .input("den_ngay", sql.Date, den_ngay)
      .input("cap_lap", sql.NVarChar, cap_lap || "ADMIN")
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        INSERT INTO KeHoachKyThuat
        (
          nguoi_lap_id,
          ten_ke_hoach,
          loai_ke_hoach,
          tu_ngay,
          den_ngay,
          cap_lap,
          trang_thai,
          ghi_chu
        )
        VALUES
        (
          @nguoi_lap_id,
          @ten_ke_hoach,
          @loai_ke_hoach,
          @tu_ngay,
          @den_ngay,
          @cap_lap,
          N'Soạn thảo',
          @ghi_chu
        )
      `);

    res.json({
      success: true,
      message: "Thêm kế hoạch thành công"
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
|--------------------------------------------------------------------------
| TỰ ĐỘNG TẠO KẾ HOẠCH KỸ THUẬT CHO TUẦN KẾ TIẾP
|--------------------------------------------------------------------------
*/
router.post("/tao-tu-dong", async (req, res) => {
  let transaction;

  try {
    const nguoiLapId = Number(req.body.nguoi_lap_id);

    if (!Number.isInteger(nguoiLapId) || nguoiLapId <= 0) {
      return res.status(400).json({
        success: false,
        error: "Người lập kế hoạch không hợp lệ"
      });
    }

    const schedules = [buildNextWeekSchedule()];

    const pool = await connectDB();
    transaction = new sql.Transaction(pool);
    await transaction.begin();

    const createdPlans = [];
    const skippedPlans = [];

    for (const schedule of schedules) {
      const existingResult = await new sql.Request(transaction)
        .input("tu_ngay", sql.Date, schedule.tu_ngay)
        .input("den_ngay", sql.Date, schedule.den_ngay)
        .query(`
          SELECT TOP 1 plan_id, ten_ke_hoach
          FROM KeHoachKyThuat WITH (UPDLOCK, HOLDLOCK)
          WHERE tu_ngay = @tu_ngay
          AND den_ngay = @den_ngay
        `);

      if (existingResult.recordset.length > 0) {
        skippedPlans.push({
          ...schedule,
          existing_plan_id: existingResult.recordset[0].plan_id,
          existing_plan_name: existingResult.recordset[0].ten_ke_hoach
        });
        continue;
      }

      const planResult = await new sql.Request(transaction)
        .input("nguoi_lap_id", sql.Int, nguoiLapId)
        .input("ten_ke_hoach", sql.NVarChar, schedule.ten_ke_hoach)
        .input("loai_ke_hoach", sql.NVarChar, schedule.loai_ke_hoach)
        .input("tu_ngay", sql.Date, schedule.tu_ngay)
        .input("den_ngay", sql.Date, schedule.den_ngay)
        .input("cap_lap", sql.NVarChar, "ADMIN")
        .input("ghi_chu", sql.NVarChar, schedule.ghi_chu)
        .query(`
          INSERT INTO KeHoachKyThuat
          (
            nguoi_lap_id,
            ten_ke_hoach,
            loai_ke_hoach,
            tu_ngay,
            den_ngay,
            cap_lap,
            trang_thai,
            ghi_chu
          )
          OUTPUT INSERTED.plan_id
          VALUES
          (
            @nguoi_lap_id,
            @ten_ke_hoach,
            @loai_ke_hoach,
            @tu_ngay,
            @den_ngay,
            @cap_lap,
            N'Soạn thảo',
            @ghi_chu
          )
        `);

      const planId = planResult.recordset[0].plan_id;

      for (const task of schedule.tasks) {
        await new sql.Request(transaction)
          .input("plan_id", sql.Int, planId)
          .input("ngay_thuc_hien", sql.Date, task.ngay_thuc_hien)
          .input(
            "noi_dung_cong_viec",
            sql.NVarChar,
            task.noi_dung_cong_viec
          )
          .input(
            "thanh_phan_tham_gia",
            sql.NVarChar,
            task.thanh_phan_tham_gia
          )
          .input("so_gio", sql.NVarChar, task.so_gio)
          .input("thu_2", sql.NVarChar, task.thu_2)
          .input("thu_3", sql.NVarChar, task.thu_3)
          .input("thu_4", sql.NVarChar, task.thu_4)
          .input("thu_5", sql.NVarChar, task.thu_5)
          .input("thu_6", sql.NVarChar, task.thu_6)
          .input("thu_7", sql.NVarChar, task.thu_7)
          .input("dia_diem", sql.NVarChar, task.dia_diem)
          .input(
            "bien_phap_tien_hanh",
            sql.NVarChar,
            task.bien_phap_tien_hanh
          )
          .input("ghi_chu", sql.NVarChar, task.ghi_chu)
          .query(`
            INSERT INTO CongViecKeHoach
            (
              plan_id,
              ngay_thuc_hien,
              noi_dung_cong_viec,
              thanh_phan_tham_gia,
              so_gio,
              thu_2,
              thu_3,
              thu_4,
              thu_5,
              thu_6,
              thu_7,
              dia_diem,
              bien_phap_tien_hanh,
              ghi_chu
            )
            VALUES
            (
              @plan_id,
              @ngay_thuc_hien,
              @noi_dung_cong_viec,
              @thanh_phan_tham_gia,
              @so_gio,
              @thu_2,
              @thu_3,
              @thu_4,
              @thu_5,
              @thu_6,
              @thu_7,
              @dia_diem,
              @bien_phap_tien_hanh,
              @ghi_chu
            )
          `);
      }

      createdPlans.push({
        plan_id: planId,
        ...schedule
      });
    }

    await transaction.commit();

    res.json({
      success: true,
      message:
        createdPlans.length > 0
          ? `Đã tạo kế hoạch cho tuần kế tiếp (${createdPlans[0].tu_ngay} đến ${createdPlans[0].den_ngay}).`
          : `Tuần kế tiếp đã có kế hoạch "${skippedPlans[0].existing_plan_name}", hệ thống giữ nguyên dữ liệu hiện có.`,
      created_count: createdPlans.length,
      skipped_count: skippedPlans.length,
      created_plans: createdPlans,
      skipped_plans: skippedPlans
    });
  } catch (err) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch {
        // Giao dịch có thể đã tự rollback khi mất kết nối.
      }
    }

    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
|--------------------------------------------------------------------------
| SỬA KẾ HOẠCH
|--------------------------------------------------------------------------
*/
router.put("/:id", requireSession, requirePlanAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const {
      ten_ke_hoach,
      loai_ke_hoach,
      tu_ngay,
      den_ngay,
      cap_lap,
      ghi_chu
    } = req.body;

    const pool = await connectDB();
    const planStatus = await getPlanStatus(pool, id);

    if (!EDITABLE_PLAN_STATUSES.includes(planStatus)) {
      return sendPlanLockedResponse(res, planStatus);
    }

    const updateResult = await pool.request()
      .input("plan_id", sql.Int, id)
      .input("ten_ke_hoach", sql.NVarChar, ten_ke_hoach)
      .input("loai_ke_hoach", sql.NVarChar, loai_ke_hoach || "Kế hoạch tuần")
      .input("tu_ngay", sql.Date, tu_ngay)
      .input("den_ngay", sql.Date, den_ngay)
      .input("cap_lap", sql.NVarChar, cap_lap || "ADMIN")
      .input("ghi_chu", sql.NVarChar, ghi_chu || "")
      .query(`
        UPDATE KeHoachKyThuat
        SET
          ten_ke_hoach = @ten_ke_hoach,
          loai_ke_hoach = @loai_ke_hoach,
          tu_ngay = @tu_ngay,
          den_ngay = @den_ngay,
          cap_lap = @cap_lap,
          ghi_chu = @ghi_chu
        WHERE plan_id = @plan_id
          AND trang_thai IN (N'Soạn thảo', N'Từ chối')
      `);

    if (updateResult.rowsAffected[0] === 0) {
      return sendPlanLockedResponse(res, await getPlanStatus(pool, id));
    }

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

/*
|--------------------------------------------------------------------------
| TRÌNH PHÊ DUYỆT
|--------------------------------------------------------------------------
*/
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await connectDB();

    const planStatus = await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        SELECT trang_thai
        FROM KeHoachKyThuat
        WHERE plan_id = @plan_id
      `);

    if (planStatus.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy kế hoạch"
      });
    }

    if (!EDITABLE_PLAN_STATUSES.includes(planStatus.recordset[0].trang_thai)) {
      return res.status(403).json({
        success: false,
        error: "Chỉ được xóa kế hoạch chưa trình duyệt hoặc đã bị từ chối"
      });
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        DELETE FROM ThongBao
        WHERE doi_tuong_loai = N'KeHoachKyThuat'
        AND doi_tuong_id = @plan_id;

        DELETE FROM CongViecKeHoach
        WHERE plan_id = @plan_id;

        DELETE FROM KeHoachKyThuat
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

router.put("/trinhduyet/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const pool = await connectDB();

    await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        UPDATE KeHoachKyThuat
        SET trang_thai = N'Chờ phê duyệt'
        WHERE plan_id = @plan_id
      `);

    const planResult = await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        SELECT ten_ke_hoach, nguoi_lap_id, tu_ngay
        FROM KeHoachKyThuat
        WHERE plan_id = @plan_id
      `);

    if (planResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy kế hoạch kỹ thuật."
      });
    }

    const tenKeHoach =
      planResult.recordset[0]?.ten_ke_hoach || "Kế hoạch kỹ thuật";
    const approvalDeadline = getApprovalDeadlineForPlanStart(
      planResult.recordset[0].tu_ngay
    );

    const luDoanTruong = await pool.request().query(`
      SELECT DISTINCT nd.user_id, vt.ten_vai_tro
      FROM NguoiDung nd
      LEFT JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
      WHERE nd.trang_thai = 1
      AND vt.ten_vai_tro = N'Lữ đoàn trưởng'
    `);

    for (const item of luDoanTruong.recordset) {
      await pool.request()
        .input("nguoi_nhan_id", sql.Int, item.user_id)
        .input("loai_thong_bao", sql.NVarChar, "KE_HOACH_CHO_DUYET")
        .input("tieu_de", sql.NVarChar, "Kế hoạch chờ phê duyệt")
        .input(
          "noi_dung",
          sql.NVarChar,
          `${tenKeHoach} đã được trình lên Lữ đoàn trưởng phê duyệt. Hạn xử lý trước 17:00 Chủ nhật ${formatDateVN(approvalDeadline)}.`
        )
        .input("doi_tuong_id", sql.Int, id)
        .input("doi_tuong_loai", sql.NVarChar, "KeHoachKyThuat")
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

    res.json({
      success: true,
      message: `Đã trình phê duyệt và gửi thông báo cho ${luDoanTruong.recordset.length} Lữ đoàn trưởng`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
|--------------------------------------------------------------------------
| PHÊ DUYỆT KẾ HOẠCH
|--------------------------------------------------------------------------
*/
// Phê duyệt kế hoạch - chỉ Lữ đoàn trưởng được duyệt
router.put("/pheduyet/:id", requireSession, async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user?.ten_vai_tro !== "Lữ đoàn trưởng") {
      return res.status(403).json({
        success: false,
        error: "Chỉ Lữ đoàn trưởng mới được phê duyệt kế hoạch"
      });
    }

    const nguoiPheDuyetId = req.user.user_id;

    const pool = await connectDB();

    const planStatus = await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        SELECT trang_thai
        FROM KeHoachKyThuat
        WHERE plan_id = @plan_id
      `);

    if (planStatus.recordset[0]?.trang_thai !== "Chờ phê duyệt") {
      return res.status(409).json({
        success: false,
        error: "Kế hoạch này không còn ở trạng thái chờ phê duyệt"
      });
    }

    await pool.request()
      .input("plan_id", sql.Int, id)
      .input("nguoi_phe_duyet_id", sql.Int, nguoiPheDuyetId)
      .query(`
        UPDATE KeHoachKyThuat
        SET
          nguoi_phe_duyet_id = @nguoi_phe_duyet_id,
          trang_thai = N'Đã phê duyệt',
          ngay_phe_duyet = GETDATE()
        WHERE plan_id = @plan_id
      `);

    const planResult = await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        SELECT ten_ke_hoach
        FROM KeHoachKyThuat
        WHERE plan_id = @plan_id
      `);

    const tenKeHoach =
      planResult.recordset[0]?.ten_ke_hoach || "Kế hoạch kỹ thuật";

    const adminUsers = await pool.request().query(`
      SELECT DISTINCT nd.user_id
      FROM NguoiDung nd
      INNER JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
      WHERE nd.trang_thai = 1
        AND vt.ten_vai_tro IN (N'Quản trị viên', N'Admin')
    `);

    for (const item of adminUsers.recordset) {
      await pool.request()
        .input("nguoi_nhan_id", sql.Int, item.user_id)
        .input("loai_thong_bao", sql.NVarChar, "KE_HOACH_DA_PHE_DUYET")
        .input("tieu_de", sql.NVarChar, "Kế hoạch đã được phê duyệt")
        .input(
          "noi_dung",
          sql.NVarChar,
          `${tenKeHoach} đã được Lữ đoàn trưởng phê duyệt. Admin cần kiểm tra và ban hành kế hoạch xuống các đơn vị.`
        )
        .input("doi_tuong_id", sql.Int, id)
        .input("doi_tuong_loai", sql.NVarChar, "KeHoachKyThuat")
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

    res.json({
      success: true,
      message: `Phê duyệt thành công. Đã gửi thông báo cho ${adminUsers.recordset.length} Admin.`
    });

  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
|--------------------------------------------------------------------------
| TỪ CHỐI KẾ HOẠCH
|--------------------------------------------------------------------------
*/
router.put("/tuchoi/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const rejectionNote = String(req.body?.ly_do_tu_choi || "").trim().slice(0, 1000);

    if (!rejectionNote) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng nhập ghi chú hoặc lý do từ chối kế hoạch."
      });
    }

    const pool = await connectDB();

    await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        UPDATE KeHoachKyThuat
        SET trang_thai = N'Từ chối'
        WHERE plan_id = @plan_id
      `);

    const planResult = await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        SELECT ten_ke_hoach
        FROM KeHoachKyThuat
        WHERE plan_id = @plan_id
      `);

    const tenKeHoach =
      planResult.recordset[0]?.ten_ke_hoach || "Kế hoạch kỹ thuật";

    const nguoiLapId = planResult.recordset[0]?.nguoi_lap_id;
    const recipientRequest = pool.request();
    recipientRequest.input("nguoi_lap_id", sql.Int, nguoiLapId || null);

    const adminUsers = await recipientRequest.query(`
      SELECT DISTINCT user_id
      FROM NguoiDung
      WHERE trang_thai = 1
        AND (vai_tro_id = 1 OR user_id = @nguoi_lap_id)
    `);

    for (const item of adminUsers.recordset) {
      await pool.request()
        .input("nguoi_nhan_id", sql.Int, item.user_id)
        .input("loai_thong_bao", sql.NVarChar, "KE_HOACH_TU_CHOI")
        .input("tieu_de", sql.NVarChar, "Kế hoạch bị từ chối")
        .input(
          "noi_dung",
          sql.NVarChar,
          `${tenKeHoach} đã bị Lữ đoàn trưởng từ chối. Ghi chú: ${rejectionNote}. Bấm vào thông báo để sửa và trình duyệt lại.`
        )
        .input("doi_tuong_id", sql.Int, id)
        .input("doi_tuong_loai", sql.NVarChar, "KeHoachKyThuat")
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

    res.json({
      success: true,
      message: `Đã từ chối kế hoạch và gửi thông báo kèm ghi chú cho ${adminUsers.recordset.length} người nhận.`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
|--------------------------------------------------------------------------
| BAN HÀNH KẾ HOẠCH
|--------------------------------------------------------------------------
*/
router.put("/banhanh/:id", requireSession, async (req, res) => {
  try {
    const { id } = req.params;

    if (!["Admin", "Quản trị viên"].includes(req.user?.ten_vai_tro)) {
      return res.status(403).json({
        success: false,
        error: "Chỉ Quản trị viên/Admin mới được ban hành kế hoạch"
      });
    }

    const pool = await connectDB();

    const planResult = await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        SELECT ten_ke_hoach, trang_thai
        FROM KeHoachKyThuat
        WHERE plan_id = @plan_id
      `);

    if (planResult.recordset.length === 0) {
      return res.status(404).json({
        success: false,
        error: "Không tìm thấy kế hoạch kỹ thuật"
      });
    }

    const plan = planResult.recordset[0];
    if (plan.trang_thai !== "Đã phê duyệt") {
      return res.status(409).json({
        success: false,
        error: "Chỉ được ban hành kế hoạch đã được Lữ đoàn trưởng phê duyệt"
      });
    }

    const updateResult = await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        UPDATE KeHoachKyThuat
        SET
          trang_thai = N'Đã ban hành',
          ngay_ban_hanh = GETDATE()
        WHERE plan_id = @plan_id
          AND trang_thai = N'Đã phê duyệt'
      `);

    if (updateResult.rowsAffected[0] === 0) {
      return res.status(409).json({
        success: false,
        error: "Trạng thái kế hoạch đã thay đổi, không thể ban hành"
      });
    }

    const unitUsers = await pool.request().query(`
      SELECT DISTINCT nd.user_id, vt.ten_vai_tro
      FROM NguoiDung nd
      INNER JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
      WHERE nd.trang_thai = 1
        AND vt.ten_vai_tro IN (
          N'Nghiệp vụ hải đội',
          N'Thuyền trưởng',
          N'Trưởng ngành',
          N'Nhân viên kỹ thuật'
        )
    `);

    for (const item of unitUsers.recordset) {
      const shouldCreateMaintenancePlan = item.ten_vai_tro === "Trưởng ngành";

      await pool.request()
        .input("nguoi_nhan_id", sql.Int, item.user_id)
        .input(
          "loai_thong_bao",
          sql.NVarChar,
          shouldCreateMaintenancePlan
            ? "KE_HOACH_BAO_QUAN_CAN_LAP"
            : "KE_HOACH_DA_BAN_HANH"
        )
        .input(
          "tieu_de",
          sql.NVarChar,
          shouldCreateMaintenancePlan
            ? "Cần lập kế hoạch BQĐP-KSDK"
            : "Kế hoạch kỹ thuật đã ban hành"
        )
        .input(
          "noi_dung",
          sql.NVarChar,
          shouldCreateMaintenancePlan
            ? `${plan.ten_ke_hoach} đã được ban hành. Trưởng ngành cần lập kế hoạch BQĐP-KSDK cho một ngày thuộc tuần này.`
            : `${plan.ten_ke_hoach} đã được Admin ban hành xuống các đơn vị.`
        )
        .input("doi_tuong_id", sql.Int, id)
        .input(
          "doi_tuong_loai",
          sql.NVarChar,
          shouldCreateMaintenancePlan
            ? "KeHoachBaoQuanCanLap"
            : "KeHoachKyThuat"
        )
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

    res.json({
      success: true,
      message: `Đã ban hành kế hoạch và gửi thông báo cho ${unitUsers.recordset.length} người dùng cấp dưới.`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
|--------------------------------------------------------------------------
| LẤY CÔNG VIỆC TRONG KẾ HOẠCH
|--------------------------------------------------------------------------
*/
router.get("/:id/congviec", async (req, res) => {
  try {
    const { id } = req.params;

    const pool = await connectDB();

    const result = await pool.request()
      .input("plan_id", sql.Int, id)
      .query(`
        SELECT 
          cv.cong_viec_id,
          cv.plan_id,

          cv.ngay_thuc_hien,
          cv.gio_bat_dau,
          cv.gio_ket_thuc,

          cv.noi_dung_cong_viec,
          cv.thanh_phan_tham_gia,

          cv.so_gio,
          cv.thu_2,
          cv.thu_3,
          cv.thu_4,
          cv.thu_5,
          cv.thu_6,
          cv.thu_7,

          cv.dia_diem,
          cv.bien_phap_tien_hanh,
          cv.trang_thai,
          cv.ghi_chu,

          cv.hai_doi_id,
          cv.tau_id,
          cv.nganh_id,
          cv.nguoi_phu_trach_id,

          hd.ten_hai_doi,
          t.ten_tau,
          n.ten_nganh,
          CASE
            WHEN cv.nguoi_phu_trach_id IS NULL
              AND cv.ngay_thuc_hien IS NOT NULL
              AND cv.bien_phap_tien_hanh = N'TT tổ chức thực hiện cho tàu'
            THEN N'Thuyền trưởng các tàu'
            ELSE nd.ho_ten
          END AS nguoi_phu_trach
        FROM CongViecKeHoach cv
        LEFT JOIN HaiDoi hd ON cv.hai_doi_id = hd.hai_doi_id
        LEFT JOIN Tau t ON cv.tau_id = t.tau_id
        LEFT JOIN Nganh n ON cv.nganh_id = n.nganh_id
        LEFT JOIN NguoiDung nd ON cv.nguoi_phu_trach_id = nd.user_id
        WHERE cv.plan_id = @plan_id
        ORDER BY cv.cong_viec_id ASC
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
|--------------------------------------------------------------------------
| THÊM CÔNG VIỆC VÀO KẾ HOẠCH
|--------------------------------------------------------------------------
*/
router.post("/:id/congviec", requireSession, requirePlanAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const {
      ngay_thuc_hien,
      gio_bat_dau,
      gio_ket_thuc,

      noi_dung_cong_viec,
      thanh_phan_tham_gia,

      so_gio,
      thu_2,
      thu_3,
      thu_4,
      thu_5,
      thu_6,
      thu_7,

      dia_diem,
      bien_phap_tien_hanh,
      ghi_chu,

      hai_doi_id,
      hai_doi_ids,
      tau_id,
      tau_ids,
      nganh_id,
      nganh_ids,
      nguoi_phu_trach_id
    } = req.body;

    if (!String(noi_dung_cong_viec || "").trim()) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng nhập nội dung công việc"
      });
    }

    const pool = await connectDB();

    const planStatus = await getPlanStatus(pool, id);

    if (!EDITABLE_PLAN_STATUSES.includes(planStatus)) {
      return sendPlanLockedResponse(res, planStatus);
    }

    const gioBatDau = normalizeTime(gio_bat_dau);
    const gioKetThuc = normalizeTime(gio_ket_thuc);

    const selectedHaiDoiIds = [
      ...new Set([
        ...toIdArray(hai_doi_ids),
        ...toIdArray(hai_doi_id)
      ])
    ];

    const selectedTauIds = [
      ...new Set([
        ...toIdArray(tau_ids),
        ...toIdArray(tau_id)
      ])
    ];

    const selectedNganhIds = [
      ...new Set([
        ...toIdArray(nganh_ids),
        ...toIdArray(nganh_id)
      ])
    ];

    let targets = [];

    if (selectedNganhIds.length > 0) {
      const result = await pool.request().query(`
        SELECT 
          n.nganh_id,
          n.tau_id,
          t.hai_doi_id
        FROM Nganh n
        LEFT JOIN Tau t ON n.tau_id = t.tau_id
        WHERE n.nganh_id IN (${selectedNganhIds.join(",")})
      `);

      targets = result.recordset.map((item) => ({
        hai_doi_id: item.hai_doi_id,
        tau_id: item.tau_id,
        nganh_id: item.nganh_id
      }));
    } else if (selectedTauIds.length > 0) {
      const result = await pool.request().query(`
        SELECT 
          n.nganh_id,
          n.tau_id,
          t.hai_doi_id
        FROM Nganh n
        LEFT JOIN Tau t ON n.tau_id = t.tau_id
        WHERE n.tau_id IN (${selectedTauIds.join(",")})
        ORDER BY n.tau_id, n.nganh_id
      `);

      if (result.recordset.length > 0) {
        targets = result.recordset.map((item) => ({
          hai_doi_id: item.hai_doi_id,
          tau_id: item.tau_id,
          nganh_id: item.nganh_id
        }));
      } else {
        const tauResult = await pool.request().query(`
          SELECT tau_id, hai_doi_id
          FROM Tau
          WHERE tau_id IN (${selectedTauIds.join(",")})
        `);

        targets = tauResult.recordset.map((item) => ({
          hai_doi_id: item.hai_doi_id,
          tau_id: item.tau_id,
          nganh_id: null
        }));
      }
    } else if (selectedHaiDoiIds.length > 0) {
      targets = selectedHaiDoiIds.map((targetId) => ({
        hai_doi_id: targetId,
        tau_id: null,
        nganh_id: null
      }));
    } else {
      targets = [
        {
          hai_doi_id: null,
          tau_id: null,
          nganh_id: null
        }
      ];
    }

    for (const target of targets) {
      await pool.request()
        .input("plan_id", sql.Int, id)

        .input("ngay_thuc_hien", sql.Date, ngay_thuc_hien || null)
        .input("gio_bat_dau", sql.VarChar(8), gioBatDau)
        .input("gio_ket_thuc", sql.VarChar(8), gioKetThuc)

        .input("noi_dung_cong_viec", sql.NVarChar, String(noi_dung_cong_viec).trim())
        .input("thanh_phan_tham_gia", sql.NVarChar, thanh_phan_tham_gia || "")

        .input("so_gio", sql.NVarChar, so_gio || "")
        .input("thu_2", sql.NVarChar, thu_2 || "")
        .input("thu_3", sql.NVarChar, thu_3 || "")
        .input("thu_4", sql.NVarChar, thu_4 || "")
        .input("thu_5", sql.NVarChar, thu_5 || "")
        .input("thu_6", sql.NVarChar, thu_6 || "")
        .input("thu_7", sql.NVarChar, thu_7 || "")

        .input("dia_diem", sql.NVarChar, dia_diem || "")
        .input("bien_phap_tien_hanh", sql.NVarChar, bien_phap_tien_hanh || "")
        .input("ghi_chu", sql.NVarChar, ghi_chu || "")

        .input("hai_doi_id", sql.Int, target.hai_doi_id || null)
        .input("tau_id", sql.Int, target.tau_id || null)
        .input("nganh_id", sql.Int, target.nganh_id || null)
        .input(
          "nguoi_phu_trach_id",
          sql.Int,
           Number(nguoi_phu_trach_id) > 0 ? Number(nguoi_phu_trach_id) : null
        )
        .query(`
          INSERT INTO CongViecKeHoach
          (
            plan_id,

            ngay_thuc_hien,
            gio_bat_dau,
            gio_ket_thuc,

            noi_dung_cong_viec,
            thanh_phan_tham_gia,

            so_gio,
            thu_2,
            thu_3,
            thu_4,
            thu_5,
            thu_6,
            thu_7,

            dia_diem,
            bien_phap_tien_hanh,
            ghi_chu,

            hai_doi_id,
            tau_id,
            nganh_id,
            nguoi_phu_trach_id
          )
          VALUES
          (
            @plan_id,

            @ngay_thuc_hien,
            @gio_bat_dau,
            @gio_ket_thuc,

            @noi_dung_cong_viec,
            @thanh_phan_tham_gia,

            @so_gio,
            @thu_2,
            @thu_3,
            @thu_4,
            @thu_5,
            @thu_6,
            @thu_7,

            @dia_diem,
            @bien_phap_tien_hanh,
            @ghi_chu,

            @hai_doi_id,
            @tau_id,
            @nganh_id,
            @nguoi_phu_trach_id
          )
        `);
    }

    res.json({
      success: true,
      message: `Thêm ${targets.length} công việc thành công`
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/*
|--------------------------------------------------------------------------
| SỬA CÔNG VIỆC TRONG KẾ HOẠCH
|--------------------------------------------------------------------------
*/
router.put(
  "/:id/congviec/:congViecId",
  requireSession,
  requirePlanAdmin,
  async (req, res) => {
    try {
      const { id, congViecId } = req.params;
      const {
        noi_dung_cong_viec,
        thanh_phan_tham_gia,
        nguoi_phu_trach_id,
        so_gio,
        thu_2,
        thu_3,
        thu_4,
        thu_5,
        thu_6,
        thu_7,
        dia_diem,
        bien_phap_tien_hanh,
        ghi_chu
      } = req.body;

      if (!String(noi_dung_cong_viec || "").trim()) {
        return res.status(400).json({
          success: false,
          error: "Vui lòng nhập nội dung công việc"
        });
      }

      const pool = await connectDB();
      const planStatus = await getPlanStatus(pool, id);

      if (!EDITABLE_PLAN_STATUSES.includes(planStatus)) {
        return sendPlanLockedResponse(res, planStatus);
      }

      const result = await pool.request()
        .input("plan_id", sql.Int, id)
        .input("cong_viec_id", sql.Int, congViecId)
        .input("noi_dung_cong_viec", sql.NVarChar, String(noi_dung_cong_viec).trim())
        .input("thanh_phan_tham_gia", sql.NVarChar, thanh_phan_tham_gia || "")
        .input(
          "nguoi_phu_trach_id",
          sql.Int,
          Number(nguoi_phu_trach_id) > 0 ? Number(nguoi_phu_trach_id) : null
        )
        .input("so_gio", sql.NVarChar, so_gio || "")
        .input("thu_2", sql.NVarChar, thu_2 || "")
        .input("thu_3", sql.NVarChar, thu_3 || "")
        .input("thu_4", sql.NVarChar, thu_4 || "")
        .input("thu_5", sql.NVarChar, thu_5 || "")
        .input("thu_6", sql.NVarChar, thu_6 || "")
        .input("thu_7", sql.NVarChar, thu_7 || "")
        .input("dia_diem", sql.NVarChar, dia_diem || "")
        .input("bien_phap_tien_hanh", sql.NVarChar, bien_phap_tien_hanh || "")
        .input("ghi_chu", sql.NVarChar, ghi_chu || "")
        .query(`
          UPDATE CongViecKeHoach
          SET
            noi_dung_cong_viec = @noi_dung_cong_viec,
            thanh_phan_tham_gia = @thanh_phan_tham_gia,
            nguoi_phu_trach_id = @nguoi_phu_trach_id,
            so_gio = @so_gio,
            thu_2 = @thu_2,
            thu_3 = @thu_3,
            thu_4 = @thu_4,
            thu_5 = @thu_5,
            thu_6 = @thu_6,
            thu_7 = @thu_7,
            dia_diem = @dia_diem,
            bien_phap_tien_hanh = @bien_phap_tien_hanh,
            ghi_chu = @ghi_chu
          WHERE cong_viec_id = @cong_viec_id
            AND plan_id = @plan_id
            AND EXISTS (
              SELECT 1
              FROM KeHoachKyThuat
              WHERE plan_id = @plan_id
                AND trang_thai IN (N'Soạn thảo', N'Từ chối')
            )
        `);

      if (result.rowsAffected[0] === 0) {
        const currentStatus = await getPlanStatus(pool, id);
        if (!EDITABLE_PLAN_STATUSES.includes(currentStatus)) {
          return sendPlanLockedResponse(res, currentStatus);
        }

        return res.status(404).json({
          success: false,
          error: "Không tìm thấy công việc trong kế hoạch"
        });
      }

      return res.json({
        success: true,
        message: "Cập nhật công việc thành công"
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: err.message
      });
    }
  }
);

/*
|--------------------------------------------------------------------------
| XÓA CÔNG VIỆC TRONG KẾ HOẠCH
|--------------------------------------------------------------------------
*/
router.delete(
  "/:id/congviec/:congViecId",
  requireSession,
  requirePlanAdmin,
  async (req, res) => {
    try {
      const { id, congViecId } = req.params;
      const pool = await connectDB();
      const planStatus = await getPlanStatus(pool, id);

      if (!EDITABLE_PLAN_STATUSES.includes(planStatus)) {
        return sendPlanLockedResponse(res, planStatus);
      }

      const result = await pool.request()
        .input("plan_id", sql.Int, id)
        .input("cong_viec_id", sql.Int, congViecId)
        .query(`
          DELETE FROM CongViecKeHoach
          WHERE cong_viec_id = @cong_viec_id
            AND plan_id = @plan_id
            AND EXISTS (
              SELECT 1
              FROM KeHoachKyThuat
              WHERE plan_id = @plan_id
                AND trang_thai IN (N'Soạn thảo', N'Từ chối')
            )
        `);

      if (result.rowsAffected[0] === 0) {
        const currentStatus = await getPlanStatus(pool, id);
        if (!EDITABLE_PLAN_STATUSES.includes(currentStatus)) {
          return sendPlanLockedResponse(res, currentStatus);
        }

        return res.status(404).json({
          success: false,
          error: "Không tìm thấy công việc trong kế hoạch"
        });
      }

      return res.json({
        success: true,
        message: "Xóa công việc thành công"
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: err.message
      });
    }
  }
);

module.exports = router;
