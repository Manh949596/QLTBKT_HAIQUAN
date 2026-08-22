import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./LichSuThongBao.css";

const API_URL = "http://localhost:3000/api/thongbao";

const TYPE_LABELS = {
  KE_HOACH_CHO_DUYET: "Kế hoạch chờ duyệt",
  KE_HOACH_DA_BAN_HANH: "Kế hoạch đã ban hành",
  KE_HOACH_TU_CHOI: "Kế hoạch bị từ chối",
  KIEM_KE_CHO_TONG_HOP: "Kiểm kê chờ tổng hợp",
  KIEM_KE_MOI: "Đợt kiểm kê mới",
  NHAC_HAN_KIEM_KE: "Nhắc hạn kiểm kê",
  NHAC_HAN_KE_HOACH: "Nhắc hạn kế hoạch",
  DE_NGHI_SUA_CHUA: "Đề nghị sửa chữa"
};

const RELATED_OBJECTS = new Set([
  "KeHoachKyThuat",
  "KeHoachBaoQuan",
  "KeHoachBaoQuanCanLap",
  "KeHoachBaoQuanTongHop",
  "NhatKyMoMay",
  "DeNghiSuaChua",
  "NhacHanKeHoachKyThuat",
  "DotKiemKe",
  "PhieuCongNgheThem",
  "PhieuCongNgheSua"
]);

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      })
    : "-";

const formatType = (value) => {
  if (!value) return "Thông báo hệ thống";
  if (TYPE_LABELS[value]) return TYPE_LABELS[value];
  return value
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

function LichSuThongBao({
  user,
  focusNotificationId,
  onFocusHandled,
  onOpenRelated,
  onNotificationStateChange
}) {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [summary, setSummary] = useState({ total: 0, unread: 0, read: 0 });
  const [types, setTypes] = useState([]);
  const [filters, setFilters] = useState({
    status: "all",
    search: "",
    type: "",
    fromDate: "",
    toDate: ""
  });
  const [searchDraft, setSearchDraft] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user?.user_id) return undefined;
    let cancelled = false;

    const loadHistory = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      setError("");
      try {
        const response = await axios.get(`${API_URL}/lich-su/${user.user_id}`, {
          params: {
            page,
            page_size: 10,
            trang_thai: filters.status,
            tim_kiem: filters.search,
            loai: filters.type,
            tu_ngay: filters.fromDate || undefined,
            den_ngay: filters.toDate || undefined
          }
        });
        if (cancelled) return;
        const nextItems = response.data.items || [];
        setItems(nextItems);
        setSummary(response.data.summary || { total: 0, unread: 0, read: 0 });
        setTypes(response.data.types || []);
        setPagination(
          response.data.pagination || { page: 1, total: 0, total_pages: 1 }
        );
        setSelected((current) => {
          if (current) {
            const refreshed = nextItems.find(
              (item) => item.thong_bao_id === current.thong_bao_id
            );
            if (refreshed) return { ...refreshed, da_xem: current.da_xem };
          }
          return nextItems[0] || null;
        });
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError.response?.data?.error || "Không thể tải lịch sử thông báo."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [filters, page, user?.user_id]);

  const setReadState = useCallback(
    async (item, read) => {
      if (!item || Boolean(item.da_xem) === read) return item;
      setUpdating(true);
      setError("");
      try {
        await axios.put(
          `${API_URL}/${read ? "daxem" : "chuaxem"}/${item.thong_bao_id}`
        );
        const updated = { ...item, da_xem: read };
        setItems((current) =>
          current.map((notification) =>
            notification.thong_bao_id === item.thong_bao_id
              ? updated
              : notification
          )
        );
        setSelected((current) =>
          current?.thong_bao_id === item.thong_bao_id ? updated : current
        );
        setSummary((current) => ({
          ...current,
          unread: Math.max(0, current.unread + (read ? -1 : 1)),
          read: Math.max(0, current.read + (read ? 1 : -1))
        }));
        onNotificationStateChange?.();
        return updated;
      } catch (requestError) {
        setError(
          requestError.response?.data?.error || "Không thể cập nhật trạng thái thông báo."
        );
        return item;
      } finally {
        setUpdating(false);
      }
    },
    [onNotificationStateChange]
  );

  useEffect(() => {
    const notificationId = Number(focusNotificationId);
    if (!notificationId) return;

    let cancelled = false;
    axios
      .get(`${API_URL}/chi-tiet/${notificationId}`)
      .then(async (response) => {
        if (cancelled) return;
        setSelected(response.data);
        if (!response.data.da_xem) {
          await setReadState(response.data, true);
        }
        onFocusHandled?.();
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(
            requestError.response?.data?.error || "Không thể mở chi tiết thông báo."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [focusNotificationId, onFocusHandled, setReadState]);

  const visibleRange = useMemo(() => {
    if (pagination.total === 0) return "0 thông báo";
    const start = (pagination.page - 1) * 10 + 1;
    const end = Math.min(pagination.page * 10, pagination.total);
    return `${start}–${end} / ${pagination.total} thông báo`;
  }, [pagination]);

  const selectNotification = async (item) => {
    setSelected(item);
    const updatedItem = item.da_xem ? item : await setReadState(item, true);

    if (RELATED_OBJECTS.has(updatedItem.doi_tuong_loai) && onOpenRelated) {
      onOpenRelated(updatedItem);
    }
  };

  const applySearch = (event) => {
    event.preventDefault();
    setPage(1);
    setFilters((current) => ({ ...current, search: searchDraft.trim() }));
  };

  const changeFilter = (field, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [field]: value }));
  };

  const clearFilters = () => {
    setSearchDraft("");
    setPage(1);
    setFilters({ status: "all", search: "", type: "", fromDate: "", toDate: "" });
  };

  return (
    <section className="notification-history-page">
      <header className="notification-history-header">
        <div>
          <span>LỊCH SỬ HỆ THỐNG</span>
          <h2>Lịch sử thông báo</h2>
          <p>Tra cứu các thông báo đã nhận và mở nội dung nghiệp vụ liên quan.</p>
        </div>
        <div className="notification-history-summary">
          <div><strong>{summary.total}</strong><span>Tổng cộng</span></div>
          <div className="unread"><strong>{summary.unread}</strong><span>Chưa xem</span></div>
          <div><strong>{summary.read}</strong><span>Đã xem</span></div>
        </div>
      </header>

      <div className="notification-history-tabs" role="tablist">
        {[
          ["all", "Tất cả", summary.total],
          ["unread", "Chưa xem", summary.unread],
          ["read", "Đã xem", summary.read]
        ].map(([value, label, count]) => (
          <button
            type="button"
            role="tab"
            aria-selected={filters.status === value}
            className={filters.status === value ? "active" : ""}
            key={value}
            onClick={() => changeFilter("status", value)}
          >
            {label} <span>{count}</span>
          </button>
        ))}
      </div>

      <form className="notification-history-filters" onSubmit={applySearch}>
        <label className="notification-search-field">
          <span>Tìm kiếm</span>
          <div>
            <input
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="Tiêu đề hoặc nội dung thông báo"
            />
            <button type="submit">Tìm</button>
          </div>
        </label>
        <label>
          <span>Loại thông báo</span>
          <select value={filters.type} onChange={(event) => changeFilter("type", event.target.value)}>
            <option value="">Tất cả loại</option>
            {types.map((type) => <option key={type} value={type}>{formatType(type)}</option>)}
          </select>
        </label>
        <label>
          <span>Từ ngày</span>
          <input type="date" value={filters.fromDate} onChange={(event) => changeFilter("fromDate", event.target.value)} />
        </label>
        <label>
          <span>Đến ngày</span>
          <input type="date" value={filters.toDate} onChange={(event) => changeFilter("toDate", event.target.value)} />
        </label>
        <button type="button" className="notification-clear-filter" onClick={clearFilters}>Xóa lọc</button>
      </form>

      {error && <div className="notification-history-error" role="alert">{error}</div>}

      <div className="notification-history-workspace">
        <div className="notification-history-list-panel">
          <div className="notification-history-list-heading">
            <strong>Danh sách thông báo</strong>
            <span>{visibleRange}</span>
          </div>

          <div className="notification-history-list">
            {loading ? (
              <div className="notification-history-placeholder">Đang tải thông báo...</div>
            ) : items.length === 0 ? (
              <div className="notification-history-placeholder">
                Không có thông báo phù hợp bộ lọc.
              </div>
            ) : (
              items.map((item) => (
                <button
                  type="button"
                  key={item.thong_bao_id}
                  className={`${selected?.thong_bao_id === item.thong_bao_id ? "active " : ""}${item.da_xem ? "read" : "unread"}`}
                  onClick={() => selectNotification(item)}
                >
                  <span className="notification-list-dot" />
                  <span className="notification-list-copy">
                    <strong>{item.tieu_de || "Thông báo"}</strong>
                    <small>{formatType(item.loai_thong_bao)}</small>
                    <p>{item.noi_dung || "Không có nội dung."}</p>
                    <time>{formatDateTime(item.ngay_tao)}</time>
                  </span>
                </button>
              ))
            )}
          </div>

          <footer className="notification-history-pagination">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Trước</button>
            <span>Trang {pagination.page} / {pagination.total_pages}</span>
            <button type="button" disabled={page >= pagination.total_pages || loading} onClick={() => setPage((current) => current + 1)}>Sau</button>
          </footer>
        </div>

        <article className="notification-detail-panel">
          {selected ? (
            <>
              <header>
                <div>
                  <span className={`notification-read-status ${selected.da_xem ? "read" : "unread"}`}>
                    {selected.da_xem ? "Đã xem" : "Chưa xem"}
                  </span>
                  <small>{formatType(selected.loai_thong_bao)}</small>
                </div>
                <time>{formatDateTime(selected.ngay_tao)}</time>
              </header>

              <div className="notification-detail-content">
                <h3>{selected.tieu_de || "Thông báo"}</h3>
                <p>{selected.noi_dung || "Thông báo này không có nội dung chi tiết."}</p>

                <dl>
                  <div><dt>Mã thông báo</dt><dd>#{selected.thong_bao_id}</dd></div>
                  <div><dt>Loại đối tượng</dt><dd>{selected.doi_tuong_loai || "Hệ thống"}</dd></div>
                  {selected.doi_tuong_id && <div><dt>Mã đối tượng</dt><dd>{selected.doi_tuong_id}</dd></div>}
                  {selected.trang_thai_doi_tuong && <div><dt>Trạng thái hiện tại</dt><dd>{selected.trang_thai_doi_tuong}</dd></div>}
                </dl>
              </div>

              <footer>
                <button
                  type="button"
                  className="notification-toggle-read"
                  disabled={updating}
                  onClick={() => setReadState(selected, !selected.da_xem)}
                >
                  {selected.da_xem ? "Đánh dấu chưa xem" : "Đánh dấu đã xem"}
                </button>
                {RELATED_OBJECTS.has(selected.doi_tuong_loai) && (
                  <button
                    type="button"
                    className="notification-open-related"
                    onClick={() => onOpenRelated?.(selected)}
                  >
                    Xem nội dung liên quan
                  </button>
                )}
              </footer>
            </>
          ) : (
            <div className="notification-detail-empty">
              <span>🔔</span>
              <strong>Chọn một thông báo</strong>
              <p>Nội dung chi tiết sẽ hiển thị tại đây.</p>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}

export default LichSuThongBao;
