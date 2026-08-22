const { sql } = require("../config/db");

const REMINDER_OBJECT_TYPE = "NhacHanKeHoachKyThuat";
const ADMIN_REMINDER_TYPE = "NHAC_HAN_TRINH_DUYET_KHKT";
const APPROVER_REMINDER_TYPE = "NHAC_HAN_PHE_DUYET_KHKT";
const ADMIN_ROLES = new Set(["Admin", "Quản trị viên"]);
const SUBMITTED_STATUSES = new Set([
  "Chờ phê duyệt",
  "Đã phê duyệt",
  "Đã ban hành",
  "Hoàn thành"
]);

const startOfDay = (value) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

const addDays = (value, days) => {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
};

const setDeadlineTime = (value) => {
  const date = startOfDay(value);
  date.setHours(17, 0, 0, 0);
  return date;
};

const setReminderTime = (value) => {
  const date = startOfDay(value);
  date.setHours(7, 0, 0, 0);
  return date;
};

const getMonday = (value) => {
  const date = startOfDay(value);
  const daysSinceMonday = (date.getDay() + 6) % 7;
  return addDays(date, -daysSinceMonday);
};

const toDateKey = (value) => {
  const date = new Date(value);
  return Number(
    `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(
      date.getDate()
    ).padStart(2, "0")}`
  );
};

const formatSqlDate = (value) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
};

const formatDateVN = (value) => {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(value);
};

const getTechnicalPlanReminderSchedule = (referenceDate = new Date()) => {
  const now = new Date(referenceDate);
  if (Number.isNaN(now.getTime())) {
    throw new Error("Ngày tham chiếu nhắc hạn không hợp lệ");
  }

  const currentMonday = getMonday(now);
  const dayOfWeek = now.getDay();
  const targetsNextWeek = [0, 5, 6].includes(dayOfWeek);
  const targetMonday = targetsNextWeek
    ? addDays(currentMonday, 7)
    : currentMonday;
  const targetSunday = addDays(targetMonday, 6);
  const adminReminderStart = setReminderTime(addDays(targetMonday, -3));
  const adminDeadline = setDeadlineTime(adminReminderStart);
  const approvalReminderStart = setReminderTime(addDays(targetMonday, -1));
  const approvalDeadline = setDeadlineTime(approvalReminderStart);

  return {
    now,
    targetMonday,
    targetSunday,
    reminderKey: toDateKey(targetMonday),
    adminReminderStart,
    adminDeadline,
    approvalReminderStart,
    approvalDeadline,
    weekLabel: `${formatDateVN(targetMonday)} - ${formatDateVN(targetSunday)}`
  };
};

const removeReminder = async (pool, userId, reminderType, reminderKey) => {
  await pool.request()
    .input("nguoi_nhan_id", sql.Int, userId)
    .input("loai_thong_bao", sql.NVarChar, reminderType)
    .input("doi_tuong_id", sql.Int, reminderKey)
    .input("doi_tuong_loai", sql.NVarChar, REMINDER_OBJECT_TYPE)
    .query(`
      DELETE FROM ThongBao
      WHERE nguoi_nhan_id = @nguoi_nhan_id
        AND loai_thong_bao = @loai_thong_bao
        AND doi_tuong_id = @doi_tuong_id
        AND doi_tuong_loai = @doi_tuong_loai
    `);
};

const removeStaleReminders = async (pool, userId, reminderKey) => {
  await pool.request()
    .input("nguoi_nhan_id", sql.Int, userId)
    .input("doi_tuong_id", sql.Int, reminderKey)
    .input("doi_tuong_loai", sql.NVarChar, REMINDER_OBJECT_TYPE)
    .query(`
      DELETE FROM ThongBao
      WHERE nguoi_nhan_id = @nguoi_nhan_id
        AND doi_tuong_loai = @doi_tuong_loai
        AND (doi_tuong_id IS NULL OR doi_tuong_id <> @doi_tuong_id)
    `);
};

const upsertReminder = async (
  pool,
  { userId, reminderType, reminderKey, title, content }
) => {
  await pool.request()
    .input("nguoi_nhan_id", sql.Int, userId)
    .input("loai_thong_bao", sql.NVarChar, reminderType)
    .input("tieu_de", sql.NVarChar, title)
    .input("noi_dung", sql.NVarChar, content)
    .input("doi_tuong_id", sql.Int, reminderKey)
    .input("doi_tuong_loai", sql.NVarChar, REMINDER_OBJECT_TYPE)
    .query(`
      MERGE ThongBao WITH (HOLDLOCK) AS target
      USING (
        SELECT
          @nguoi_nhan_id AS nguoi_nhan_id,
          @loai_thong_bao AS loai_thong_bao,
          @doi_tuong_id AS doi_tuong_id,
          @doi_tuong_loai AS doi_tuong_loai
      ) AS source
      ON target.nguoi_nhan_id = source.nguoi_nhan_id
        AND target.loai_thong_bao = source.loai_thong_bao
        AND target.doi_tuong_id = source.doi_tuong_id
        AND target.doi_tuong_loai = source.doi_tuong_loai
      WHEN MATCHED THEN
        UPDATE SET
          tieu_de = @tieu_de,
          noi_dung = @noi_dung,
          da_xem = 0
      WHEN NOT MATCHED THEN
        INSERT (
          nguoi_nhan_id,
          loai_thong_bao,
          tieu_de,
          noi_dung,
          doi_tuong_id,
          doi_tuong_loai,
          da_xem
        )
        VALUES (
          @nguoi_nhan_id,
          @loai_thong_bao,
          @tieu_de,
          @noi_dung,
          @doi_tuong_id,
          @doi_tuong_loai,
          0
        );
    `);
};

const loadTargetPlan = async (pool, schedule) => {
  const result = await pool.request()
    .input("tu_ngay", sql.Date, formatSqlDate(schedule.targetMonday))
    .input("den_ngay", sql.Date, formatSqlDate(schedule.targetSunday))
    .query(`
      SELECT TOP 1 plan_id, ten_ke_hoach, trang_thai, tu_ngay, den_ngay
      FROM KeHoachKyThuat
      WHERE CAST(tu_ngay AS DATE) = @tu_ngay
        AND CAST(den_ngay AS DATE) = @den_ngay
      ORDER BY
        CASE
          WHEN trang_thai = N'Chờ phê duyệt' THEN 0
          WHEN trang_thai IN (N'Đã phê duyệt', N'Đã ban hành', N'Hoàn thành') THEN 1
          ELSE 2
        END,
        plan_id DESC
    `);

  return result.recordset[0] || null;
};

const syncTechnicalPlanReminderForUser = async (
  pool,
  userId,
  referenceDate = new Date()
) => {
  const numericUserId = Number(userId);
  if (!Number.isInteger(numericUserId) || numericUserId <= 0) return;

  const userResult = await pool.request()
    .input("user_id", sql.Int, numericUserId)
    .query(`
      SELECT vt.ten_vai_tro
      FROM NguoiDung nd
      INNER JOIN VaiTro vt ON nd.vai_tro_id = vt.vai_tro_id
      WHERE nd.user_id = @user_id
        AND nd.trang_thai = 1
    `);

  const role = userResult.recordset[0]?.ten_vai_tro;
  if (!ADMIN_ROLES.has(role) && role !== "Lữ đoàn trưởng") return;

  const schedule = getTechnicalPlanReminderSchedule(referenceDate);
  await removeStaleReminders(pool, numericUserId, schedule.reminderKey);
  const plan = await loadTargetPlan(pool, schedule);

  if (ADMIN_ROLES.has(role)) {
    const isSubmitted = SUBMITTED_STATUSES.has(plan?.trang_thai);
    const shouldRemind = schedule.now >= schedule.adminReminderStart && !isSubmitted;

    if (!shouldRemind) {
      await removeReminder(
        pool,
        numericUserId,
        ADMIN_REMINDER_TYPE,
        schedule.reminderKey
      );
      return;
    }

    const isOverdue = schedule.now > schedule.adminDeadline;
    await upsertReminder(pool, {
      userId: numericUserId,
      reminderType: ADMIN_REMINDER_TYPE,
      reminderKey: schedule.reminderKey,
      title: isOverdue
        ? "Quá hạn trình duyệt kế hoạch kỹ thuật"
        : "Hạn trình duyệt kế hoạch kỹ thuật hôm nay",
      content: isOverdue
        ? `Kế hoạch kỹ thuật tuần ${schedule.weekLabel} chưa được trình duyệt. Hạn của Admin là 17:00 thứ Sáu ${formatDateVN(
            schedule.adminDeadline
          )}. Vui lòng hoàn thiện và trình ngay.`
        : `Admin phải hoàn thiện và trình duyệt kế hoạch kỹ thuật tuần ${schedule.weekLabel} trước 17:00 hôm nay.`
    });
    return;
  }

  const shouldRemind =
    plan?.trang_thai === "Chờ phê duyệt" &&
    schedule.now >= schedule.approvalReminderStart;

  if (!shouldRemind) {
    await removeReminder(
      pool,
      numericUserId,
      APPROVER_REMINDER_TYPE,
      schedule.reminderKey
    );
    return;
  }

  const isOverdue = schedule.now > schedule.approvalDeadline;
  await upsertReminder(pool, {
    userId: numericUserId,
    reminderType: APPROVER_REMINDER_TYPE,
    reminderKey: schedule.reminderKey,
    title: isOverdue
      ? "Quá hạn phê duyệt kế hoạch kỹ thuật"
      : "Kế hoạch kỹ thuật cần phê duyệt hôm nay",
    content: isOverdue
      ? `${plan.ten_ke_hoach} vẫn đang chờ phê duyệt. Hạn của Lữ đoàn trưởng là 17:00 Chủ nhật ${formatDateVN(
          schedule.approvalDeadline
        )}. Vui lòng xử lý ngay.`
      : `${plan.ten_ke_hoach} phải được phê duyệt hoặc từ chối trước 17:00 hôm nay.`
  });
};

const getApprovalDeadlineForPlanStart = (planStartDate) => {
  return setDeadlineTime(addDays(startOfDay(planStartDate), -1));
};

module.exports = {
  ADMIN_REMINDER_TYPE,
  APPROVER_REMINDER_TYPE,
  REMINDER_OBJECT_TYPE,
  formatDateVN,
  getApprovalDeadlineForPlanStart,
  getTechnicalPlanReminderSchedule,
  syncTechnicalPlanReminderForUser
};
