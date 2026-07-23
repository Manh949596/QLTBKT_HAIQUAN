import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";

async function fetchNotifications(userId) {
  try {
    const res = await axios.get(`http://localhost:3000/api/thongbao/${userId}`);
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

function ThongBaoBell({
  user,
  onOpenKeHoach,
  onOpenKeHoachBaoQuan,
  onOpenNhatKyMoMay,
  onOpenDeNghiSuaChua
}) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const wrapperRef = useRef(null);

  const loadNotifications = async () => {
    if (!user?.user_id) return;

    const nextNotifications = await fetchNotifications(user.user_id);
    setNotifications(nextNotifications);
  };

  useEffect(() => {
    if (!user?.user_id) return undefined;

    let cancelled = false;

    fetchNotifications(user.user_id).then((nextNotifications) => {
      if (!cancelled) {
        setNotifications(nextNotifications);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user?.user_id]);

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

    if (item.doi_tuong_loai === "KeHoachKyThuat" && item.doi_tuong_id) {
      onOpenKeHoach?.(item.doi_tuong_id, {
        action: item.loai_thong_bao === "KE_HOACH_TU_CHOI" ? "edit" : null
      });
    }

    if (item.doi_tuong_loai === "KeHoachBaoQuan" && item.doi_tuong_id) {
      onOpenKeHoachBaoQuan?.(item.doi_tuong_id);
    }

    if (item.doi_tuong_loai === "KeHoachBaoQuanTongHop" && item.doi_tuong_id) {
      onOpenKeHoachBaoQuan?.(item.doi_tuong_id, { type: "tong_hop" });
    }

    if (item.doi_tuong_loai === "NhatKyMoMay" && item.doi_tuong_id) {
      onOpenNhatKyMoMay?.(item.doi_tuong_id);
    }

    if (item.doi_tuong_loai === "DeNghiSuaChua" && item.doi_tuong_id) {
      onOpenDeNghiSuaChua?.(item.doi_tuong_id);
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

  const handleReject = async (e, item) => {
    e.stopPropagation();

    try {
      await axios.put(`http://localhost:3000/api/kehoach/tuchoi/${item.doi_tuong_id}`);
      await markAsRead(item);
      setNotifications((prev) =>
        prev.filter((notification) => notification.thong_bao_id !== item.thong_bao_id)
      );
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
