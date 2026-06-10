import { useEffect, useMemo, useState } from "react";
import axios from "axios";

function ThongBaoBell({ user, onOpenKeHoach }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    if (!user?.user_id) return;
    loadNotifications();
  }, [user?.user_id]);

  const loadNotifications = async () => {
    try {
      const res = await axios.get(`http://localhost:3000/api/thongbao/${user.user_id}`);
      setNotifications(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setNotifications([]);
    }
  };

  const unreadCount = useMemo(() => {
    return notifications.filter((item) => !item.da_xem).length;
  }, [notifications]);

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
    } catch (err) {
      // Giữ UI hiện tại nếu backend chưa cập nhật được.
    }
  };

  const formatDate = (value) => {
    if (!value) return "";
    return new Date(value).toLocaleString("vi-VN");
  };

  const openNotificationTarget = async (item) => {
    await markAsRead(item);

    if (item.doi_tuong_loai === "KeHoachKyThuat" && item.doi_tuong_id) {
      onOpenKeHoach?.(item.doi_tuong_id, {
        action: item.loai_thong_bao === "KE_HOACH_TU_CHOI" ? "edit" : null
      });
      setOpen(false);
    }
  };

  const handleApprove = async (e, item) => {
    e.stopPropagation();

    try {
      await axios.put(`http://localhost:3000/api/kehoach/pheduyet/${item.doi_tuong_id}`, {
        nguoi_phe_duyet_id: user.user_id
      });
      await markAsRead(item);
      await loadNotifications();
      onOpenKeHoach?.(item.doi_tuong_id);
      setOpen(false);
      alert("Đã phê duyệt kế hoạch");
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleReject = async (e, item) => {
    e.stopPropagation();

    try {
      await axios.put(`http://localhost:3000/api/kehoach/tuchoi/${item.doi_tuong_id}`);
      await markAsRead(item);
      await loadNotifications();
      onOpenKeHoach?.(item.doi_tuong_id);
      setOpen(false);
      alert("Đã từ chối kế hoạch");
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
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

  if (!user?.user_id) return null;

  return (
    <div className="notification-wrapper">
      <button
        type="button"
        className="notification-btn"
        onClick={() => setOpen((value) => !value)}
        title="Thông báo"
      >
        🔔
        {unreadCount > 0 && (
          <span className="notification-count">{unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="notification-dropdown">
          <h4>Thông báo</h4>

          {notifications.length > 0 ? (
            notifications.map((item) => (
              <div
                key={item.thong_bao_id}
                className="notification-item"
                onClick={() => openNotificationTarget(item)}
              >
                <b>{item.tieu_de || item.tieu_de_thong_bao || "Thông báo"}</b>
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
            ))
          ) : (
            <div className="notification-item">
              <p>Chưa có thông báo</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ThongBaoBell;
