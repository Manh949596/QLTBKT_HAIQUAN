const { sql } = require("../config/db");
const { getAudienceKey } = require("./report-scope");

const OBJECT_TYPE = "DotKiemKe";
const WARNING_TYPE = "KIEM_KE_SAP_HET_HAN";
const OVERDUE_TYPE = "KIEM_KE_QUA_HAN";

function applyUserInputs(request, user) {
  request.input("current_user_id", sql.Int, user.user_id);
  request.input("current_hai_doi_id", sql.Int, user.hai_doi_id || null);
  request.input("current_tau_id", sql.Int, user.tau_id || null);
  request.input("current_nganh_id", sql.Int, user.nganh_id || null);
  return request;
}

function getPendingCondition(audienceKey) {
  if (audienceKey === "nhan_vien_ky_thuat") {
    return `EXISTS (
      SELECT 1 FROM KiemKePhanCong pc
      WHERE pc.dot_kiem_ke_id = dk.dot_kiem_ke_id
        AND pc.nhan_vien_id = @current_user_id
    ) AND NOT EXISTS (
      SELECT 1 FROM KiemKeGuiCap gc
      WHERE gc.dot_kiem_ke_id = dk.dot_kiem_ke_id
        AND gc.cap_gui = N'Kỹ thuật viên'
        AND gc.ma_doi_tuong = CONCAT(N'USER:', @current_user_id)
    )`;
  }
  if (audienceKey === "truong_nganh") {
    return `EXISTS (
      SELECT 1
      FROM KiemKePhanCong pc
      INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = pc.trang_bi_id
      WHERE pc.dot_kiem_ke_id = dk.dot_kiem_ke_id
        AND tb.nganh_id = @current_nganh_id
    ) AND NOT EXISTS (
      SELECT 1 FROM KiemKeGuiCap gc
      WHERE gc.dot_kiem_ke_id = dk.dot_kiem_ke_id
        AND gc.cap_gui = N'Ngành'
        AND gc.ma_doi_tuong = CONCAT(N'NGANH:', @current_nganh_id)
    )`;
  }
  if (audienceKey === "thuyen_truong") {
    return `EXISTS (
      SELECT 1
      FROM KiemKePhanCong pc
      INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = pc.trang_bi_id
      WHERE pc.dot_kiem_ke_id = dk.dot_kiem_ke_id
        AND tb.tau_id = @current_tau_id
    ) AND NOT EXISTS (
      SELECT 1 FROM KiemKeGuiCap gc
      WHERE gc.dot_kiem_ke_id = dk.dot_kiem_ke_id
        AND gc.cap_gui = N'Tàu'
        AND gc.ma_doi_tuong = CONCAT(N'TAU:', @current_tau_id)
    )`;
  }
  if (audienceKey === "hai_doi") {
    return `EXISTS (
      SELECT 1
      FROM KiemKePhanCong pc
      INNER JOIN TrangBiKyThuat tb ON tb.trang_bi_id = pc.trang_bi_id
      INNER JOIN Tau t ON t.tau_id = tb.tau_id
      WHERE pc.dot_kiem_ke_id = dk.dot_kiem_ke_id
        AND t.hai_doi_id = @current_hai_doi_id
    ) AND NOT EXISTS (
      SELECT 1 FROM KiemKeGuiCap gc
      WHERE gc.dot_kiem_ke_id = dk.dot_kiem_ke_id
        AND gc.cap_gui = N'Hải đội'
        AND gc.ma_doi_tuong = CONCAT(N'HAI_DOI:', @current_hai_doi_id)
    )`;
  }
  return audienceKey === "quan_tri" ? "1 = 1" : "1 = 0";
}

function formatDateVN(value) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date(value));
}

async function removeNotification(pool, notificationId) {
  await pool.request()
    .input("thong_bao_id", sql.Int, notificationId)
    .query("DELETE FROM ThongBao WHERE thong_bao_id = @thong_bao_id");
}

async function upsertReminder(pool, userId, reminder) {
  await pool.request()
    .input("nguoi_nhan_id", sql.Int, userId)
    .input("loai_thong_bao", sql.NVarChar, reminder.type)
    .input("tieu_de", sql.NVarChar, reminder.title)
    .input("noi_dung", sql.NVarChar, reminder.content)
    .input("doi_tuong_id", sql.Int, reminder.sessionId)
    .input("doi_tuong_loai", sql.NVarChar, OBJECT_TYPE)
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
        UPDATE SET tieu_de = @tieu_de, noi_dung = @noi_dung
      WHEN NOT MATCHED THEN
        INSERT (
          nguoi_nhan_id, loai_thong_bao, tieu_de, noi_dung,
          doi_tuong_id, doi_tuong_loai, da_xem
        )
        VALUES (
          @nguoi_nhan_id, @loai_thong_bao, @tieu_de, @noi_dung,
          @doi_tuong_id, @doi_tuong_loai, 0
        );
    `);
}

async function syncInventoryDeadlineRemindersForUser(pool, user) {
  const userId = Number(user?.user_id);
  if (!Number.isInteger(userId) || userId <= 0) return;

  const audienceKey = getAudienceKey(user.ten_vai_tro);
  const pendingCondition = getPendingCondition(audienceKey);
  const sessions = await applyUserInputs(pool.request(), user).query(`
    SELECT
      dk.dot_kiem_ke_id,
      dk.ma_dot,
      dk.ten_dot,
      dk.han_hoan_thanh,
      DATEDIFF(DAY, CAST(GETDATE() AS DATE), dk.han_hoan_thanh) AS so_ngay_con_lai
    FROM DotKiemKe dk
    WHERE dk.trang_thai = N'Đang kiểm kê'
      AND dk.han_hoan_thanh IS NOT NULL
      AND dk.han_hoan_thanh <= DATEADD(DAY, 3, CAST(GETDATE() AS DATE))
      AND (${pendingCondition})
  `);

  const desired = new Map(
    sessions.recordset.map((session) => {
      const remainingDays = Number(session.so_ngay_con_lai);
      const overdue = remainingDays < 0;
      const type = overdue ? OVERDUE_TYPE : WARNING_TYPE;
      const deadline = formatDateVN(session.han_hoan_thanh);
      const title = overdue
        ? `Kiểm kê quá hạn: ${session.ma_dot}`
        : `Kiểm kê sắp hết hạn: ${session.ma_dot}`;
      const content = overdue
        ? `Đợt ${session.ten_dot} đã quá hạn ${Math.abs(remainingDays)} ngày (hạn ${deadline}). Bạn vẫn có thể hoàn thành và gửi kết quả.`
        : remainingDays === 0
          ? `Đợt ${session.ten_dot} hết hạn hôm nay (${deadline}). Vui lòng hoàn thành phần việc được giao.`
          : `Đợt ${session.ten_dot} còn ${remainingDays} ngày, hạn ${deadline}. Vui lòng hoàn thành phần việc được giao.`;

      return [session.dot_kiem_ke_id, {
        sessionId: session.dot_kiem_ke_id,
        type,
        title,
        content
      }];
    })
  );

  const existing = await pool.request()
    .input("nguoi_nhan_id", sql.Int, userId)
    .input("doi_tuong_loai", sql.NVarChar, OBJECT_TYPE)
    .query(`
      SELECT thong_bao_id, loai_thong_bao, doi_tuong_id
      FROM ThongBao
      WHERE nguoi_nhan_id = @nguoi_nhan_id
        AND doi_tuong_loai = @doi_tuong_loai
        AND loai_thong_bao IN (N'${WARNING_TYPE}', N'${OVERDUE_TYPE}')
    `);

  for (const notification of existing.recordset) {
    const reminder = desired.get(notification.doi_tuong_id);
    if (!reminder || reminder.type !== notification.loai_thong_bao) {
      await removeNotification(pool, notification.thong_bao_id);
    }
  }

  for (const reminder of desired.values()) {
    await upsertReminder(pool, userId, reminder);
  }
}

module.exports = { syncInventoryDeadlineRemindersForUser };
