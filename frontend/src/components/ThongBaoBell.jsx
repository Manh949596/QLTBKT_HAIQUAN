import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";

async function fetchNotifications(userId) {
  try {
    const res = await axios.get(`http://localhost:3000/api/thongbao/${userId}`, {
      params: { chua_xem: 1 }
    });
    return Array.isArray(res.data)
      ? res.data.filter((item) => !item.da_xem)
      : [];
  } catch {
    return [];
  }
}

const TECHNICAL_PLAN_REMINDER_OBJECT = "NhacHanKeHoachKyThuat";

function ThongBaoBell({
  user,
  onOpenKeHoach,
  onOpenKeHoachBaoQuan,
  onOpenNhatKyMoMay,
  onOpenDeNghiSuaChua,
  onOpenKiemKe,
  onOpenPhieuCongNghe,
  onOpenHistory,
  refreshKey = 0,
  onNotificationStateChange
}) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [rejectDialog, setRejectDialog] = useState(null);
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const wrapperRef = useRef(null);

  const loadNotifications = async () => {
    if (!user?.user_id) return;

    const nextNotifications = await fetchNotifications(user.user_id);
    setNotifications(nextNotifications);
  };

  useEffect(() => {
    if (!user?.user_id) return undefined;

    let cancelled = false;

    const refreshNotifications = () => fetchNotifications(user.user_id).then((nextNotifications) => {
      if (!cancelled) {
        setNotifications(nextNotifications);
      }
    });

    refreshNotifications();
    const refreshInterval = window.setInterval(refreshNotifications, 60000);

    return () => {
      cancelled = true;
      window.clearInterval(refreshInterval);
    };
  }, [refreshKey, user?.user_id]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event) => {
      if (!wrapperRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const unreadCount = useMemo(() => notifications.length, [notifications]);

  const isLuDoanTruong = user?.ten_vai_tro === "Lữ đoàn trưởng";

  const markAsRead = async (item) => {
    if (item.da_xem) return;

    try {
      await axios.put(`http://localhost:3000/api/thongbao/daxem/${item.thong_bao_id}`);
      setNotifications((prev) =>
        prev.map((notification) =>
          notification.thong_bao_id === item.thong_bao_id
            ? { ...notification, da_xem: true }
            : notification
        )
      );
      onNotificationStateChange?.();
    } catch {
      // Giữ UI hiện tại nếu backend chưa cập nhật được.
    }
  };

  const formatDate = (value) => {
    if (!value) return "";
    return new Date(value).toLocaleString("vi-VN");
  };

  const openNotificationTarget = async (item) => {
    await markAsRead(item);
    setNotifications((prev) =>
      prev.filter((notification) => notification.thong_bao_id !== item.thong_bao_id)
    );
    setOpen(false);

    if (
      item.doi_tuong_loai === "KeHoachKyThuat" &&
      item.doi_tuong_id &&
      onOpenKeHoach
    ) {
      onOpenKeHoach?.(item.doi_tuong_id, {
        action: item.loai_thong_bao === "KE_HOACH_TU_CHOI" ? "edit" : null
      });
      return;
    }

    if (
      item.doi_tuong_loai === "KeHoachBaoQuan" &&
      item.doi_tuong_id &&
      onOpenKeHoachBaoQuan
    ) {
      onOpenKeHoachBaoQuan?.(item.doi_tuong_id);
      return;
    }

    if (
      item.doi_tuong_loai === "KeHoachBaoQuanCanLap" &&
      item.doi_tuong_id &&
      onOpenKeHoachBaoQuan
    ) {
      onOpenKeHoachBaoQuan?.(item.doi_tuong_id, {
        type: "technical_source"
      });
      return;
    }

    if (
      item.doi_tuong_loai === "KeHoachBaoQuanTongHop" &&
      item.doi_tuong_id &&
      onOpenKeHoachBaoQuan
    ) {
      onOpenKeHoachBaoQuan?.(item.doi_tuong_id, { type: "tong_hop" });
      return;
    }

    if (
      item.doi_tuong_loai === "NhatKyMoMay" &&
      item.doi_tuong_id &&
      onOpenNhatKyMoMay
    ) {
      onOpenNhatKyMoMay?.(item.doi_tuong_id);
      return;
    }

    if (
      item.doi_tuong_loai === "DeNghiSuaChua" &&
      item.doi_tuong_id &&
      onOpenDeNghiSuaChua
    ) {
      onOpenDeNghiSuaChua?.(item.doi_tuong_id);
      return;
    }

    if (item.doi_tuong_loai === TECHNICAL_PLAN_REMINDER_OBJECT && onOpenKeHoach) {
      onOpenKeHoach?.();
      return;
    }

    if (
      item.doi_tuong_loai === "DotKiemKe" &&
      item.doi_tuong_id &&
      onOpenKiemKe
    ) {
      onOpenKiemKe?.(item.doi_tuong_id);
      return;
    }

    if (
      item.doi_tuong_loai === "PhieuCongNgheThem" &&
      item.doi_tuong_id &&
      onOpenPhieuCongNghe
    ) {
      onOpenPhieuCongNghe?.({ type: "add", id: item.doi_tuong_id });
      return;
    }

    if (
      item.doi_tuong_loai === "PhieuCongNgheSua" &&
      item.doi_tuong_id &&
      onOpenPhieuCongNghe
    ) {
      onOpenPhieuCongNghe?.({ type: "edit", id: item.doi_tuong_id });
      return;
    }

    onOpenHistory?.(item.thong_bao_id);
  };

  const markAllAsRead = async () => {
    if (markingAll || notifications.length === 0) return;
    setMarkingAll(true);
    try {
      await axios.put("http://localhost:3000/api/thongbao/daxem-tatca");
      setNotifications([]);
      onNotificationStateChange?.();
    } catch (err) {
      alert(err.response?.data?.error || "Không thể đánh dấu tất cả thông báo đã xem.");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleApprove = async (e, item) => {
    e.stopPropagation();

    try {
      await axios.put(`http://localhost:3000/api/kehoach/pheduyet/${item.doi_tuong_id}`, {
        nguoi_phe_duyet_id: user.user_id
      });
      await markAsRead(item);
      setNotifications((prev) =>
        prev.filter((notification) => notification.thong_bao_id !== item.thong_bao_id)
      );
      onOpenKeHoach?.(item.doi_tuong_id);
      setOpen(false);
      alert("Đã phê duyệt kế hoạch");
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleReject = (e, item) => {
    e.stopPropagation();
    setOpen(false);
    setRejectDialog({ item, note: "", error: "" });
  };

  const closeRejectDialog = () => {
    if (!rejectSubmitting) setRejectDialog(null);
  };

  const submitReject = async (event) => {
    event.preventDefault();
    if (!rejectDialog?.item || rejectSubmitting) return;

    const note = rejectDialog.note.trim();
    if (!note) {
      setRejectDialog((current) => ({
        ...current,
        error: "Vui lòng nhập lý do từ chối."
      }));
      return;
    }

    setRejectSubmitting(true);
    setRejectDialog((current) => ({ ...current, error: "" }));

    try {
      const item = rejectDialog.item;
      await axios.put(
        `http://localhost:3000/api/kehoach/tuchoi/${item.doi_tuong_id}`,
        { ly_do_tu_choi: note }
      );
      await markAsRead(item);
      setNotifications((prev) =>
        prev.filter((notification) => notification.thong_bao_id !== item.thong_bao_id)
      );
      setRejectDialog(null);
      onOpenKeHoach?.(item.doi_tuong_id);
    } catch (err) {
      setRejectDialog((current) => ({
        ...current,
        error: err.response?.data?.error || err.message
      }));
    } finally {
      setRejectSubmitting(false);
    }
  };

  const canReviewPlan = (item) => {
    return (
      isLuDoanTruong &&
      item.loai_thong_bao === "KE_HOACH_CHO_DUYET" &&
      item.doi_tuong_loai === "KeHoachKyThuat" &&
      item.doi_tuong_id &&
      item.trang_thai_ke_hoach === "Chờ phê duyệt"
    );
  };

  const isExpiredReviewNotification = (item) => {
    return (
      item.loai_thong_bao === "KE_HOACH_CHO_DUYET" &&
      item.trang_thai_ke_hoach &&
      item.trang_thai_ke_hoach !== "Chờ phê duyệt"
    );
  };

  const isTechnicalPlanReminder = (item) => {
    return item.doi_tuong_loai === TECHNICAL_PLAN_REMINDER_OBJECT;
  };

  const isOverdueReminder = (item) => {
    return isTechnicalPlanReminder(item) && item.tieu_de?.startsWith("Quá hạn");
  };

  if (!user?.user_id) return null;

  return (
    <div className="notification-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="notification-btn"
        onClick={() => {
          setOpen((value) => !value);
          loadNotifications();
        }}
        title="Thông báo"
      >
        🔔
        {unreadCount > 0 && (
          <span className="notification-count">{unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="notification-dropdown">
          <div className="notification-dropdown-heading">
            <div>
              <h4>Thông báo chưa xem</h4>
              <small>{unreadCount} thông báo</small>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                disabled={markingAll}
              >
                {markingAll ? "Đang xử lý..." : "Đánh dấu tất cả đã xem"}
              </button>
            )}
          </div>

          {notifications.length > 0 ? (
            <div className="notification-dropdown-list">
              {notifications.map((item) => (
                <div
                  key={item.thong_bao_id}
                  className={`notification-item unread${
                    isTechnicalPlanReminder(item) ? " technical-plan-reminder" : ""
                  }${isOverdueReminder(item) ? " overdue-reminder" : ""}`}
                  onClick={() => openNotificationTarget(item)}
                >
                  <b>{item.tieu_de || item.tieu_de_thong_bao || "Thông báo"}</b>
                  {isTechnicalPlanReminder(item) && (
                    <span className="notification-deadline-label">
                      {isOverdueReminder(item) ? "QUÁ HẠN" : "SẮP ĐẾN HẠN"}
                    </span>
                  )}
                  <p>{item.noi_dung || item.noi_dung_thong_bao || ""}</p>
                  {item.ngay_tao && <p>{formatDate(item.ngay_tao)}</p>}

                  {isExpiredReviewNotification(item) && (
                    <p>Trạng thái hiện tại: {item.trang_thai_ke_hoach}</p>
                  )}

                  {canReviewPlan(item) && (
                    <div className="notification-actions">
                      <button
                        type="button"
                        className="approve-btn"
                        onClick={(e) => handleApprove(e, item)}
                      >
                        Phê duyệt
                      </button>

                      <button
                        type="button"
                        className="reject-btn"
                        onClick={(e) => handleReject(e, item)}
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="notification-empty">
              <span>✓</span>
              <strong>Không có thông báo chưa xem</strong>
              <p>Các thông báo đã xem vẫn được lưu trong lịch sử.</p>
            </div>
          )}

          <button
            type="button"
            className="notification-history-link"
            onClick={() => {
              setOpen(false);
              onOpenHistory?.();
            }}
          >
            Xem lịch sử thông báo
            <span>→</span>
          </button>
        </div>
      )}

      {rejectDialog && (
        <div
          className="notification-reject-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeRejectDialog();
          }}
        >
          <section
            className="notification-reject-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="notification-reject-title"
          >
            <header className="notification-reject-header">
              <span aria-hidden="true">!</span>
              <div>
                <small>PHẢN HỒI KẾ HOẠCH KỸ THUẬT</small>
                <h3 id="notification-reject-title">Từ chối kế hoạch</h3>
              </div>
              <button
                type="button"
                onClick={closeRejectDialog}
                disabled={rejectSubmitting}
                aria-label="Đóng"
              >
                ×
              </button>
            </header>

            <div className="notification-reject-target">
              <strong>{rejectDialog.item.tieu_de || "Kế hoạch chờ phê duyệt"}</strong>
              <small>{rejectDialog.item.noi_dung || "Nhập lý do để gửi phản hồi."}</small>
            </div>

            <form className="notification-reject-form" onSubmit={submitReject}>
              <label htmlFor="notification-reject-note">
                <span>Lý do từ chối <b>Bắt buộc</b></span>
                <textarea
                  id="notification-reject-note"
                  value={rejectDialog.note}
                  onChange={(event) =>
                    setRejectDialog((current) => ({
                      ...current,
                      note: event.target.value,
                      error: ""
                    }))
                  }
                  placeholder="Nhập rõ nội dung cần chỉnh sửa hoặc bổ sung..."
                  maxLength={1000}
                  autoFocus
                  disabled={rejectSubmitting}
                />
              </label>

              <div className="notification-reject-meta">
                <span>Lý do sẽ được gửi đến người lập và Quản trị viên.</span>
                <strong>{rejectDialog.note.length}/1000</strong>
              </div>

              {rejectDialog.error && (
                <div className="notification-reject-error" role="alert">
                  {rejectDialog.error}
                </div>
              )}

              <footer className="notification-reject-actions">
                <button type="button" onClick={closeRejectDialog} disabled={rejectSubmitting}>
                  Hủy
                </button>
                <button
                  type="submit"
                  className="notification-reject-submit"
                  disabled={rejectSubmitting || !rejectDialog.note.trim()}
                >
                  {rejectSubmitting ? "Đang gửi..." : "Từ chối và gửi thông báo"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default ThongBaoBell;
