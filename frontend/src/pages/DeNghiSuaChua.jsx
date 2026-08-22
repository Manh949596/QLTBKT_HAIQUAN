import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./DeNghiSuaChua.css";

const API_URL = "http://localhost:3000/api/dennghisuachua";
const ITEMS_PER_PAGE = 6;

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

const formatDateVN = (value) => {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("vi-VN");
};

const formatDateTimeVN = (value) => {
  if (!value) return "-";
  return new Date(value).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
};

const getStatusClass = (status) => {
  switch (status) {
    case SENT_CAPTAIN_STATUS:
      return "repair-status sent-captain";
    case SENT_HAIDOI_STATUS:
      return "repair-status sent-haidoi";
    case SENT_ADMIN_STATUS:
      return "repair-status sent-admin";
    case SENT_BRIGADE_STATUS:
      return "repair-status sent-brigade";
    case APPROVED_STATUS:
      return "repair-status approved";
    case COMPLETED_STATUS:
      return "repair-status completed";
    case REJECTED_STATUS:
      return "repair-status rejected";
    default:
      return "repair-status";
  }
};

function DeNghiSuaChua({ user, focusRequestId, onFocusHandled, onOpenRepairResult }) {
  const [requests, setRequests] = useState([]);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [rejectDialog, setRejectDialog] = useState(null);
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [completeDialog, setCompleteDialog] = useState(null);
  const [completeSubmitting, setCompleteSubmitting] = useState(false);
  const [actionNotice, setActionNotice] = useState("");

  const role = normalizeRole(user?.ten_vai_tro);
  const isThuyenTruong = role.includes("thuyen truong");
  const isTruongNganh = role.includes("truong nganh");
  const isTechnicalStaff = role.includes("nhan vien ky thuat");
  const isAdmin = role === "admin" || role.includes("quan tri");
  const isHaiDoiApprover = role.includes("hai doi truong") || role.includes("nghiep vu hai doi");
  const isLuDoanTruong = role.includes("lu doan truong");
  const pageDescription = isTruongNganh
    ? "Lập và theo dõi đề nghị sửa chữa trang bị của ngành."
    : isTechnicalStaff
      ? "Theo dõi đề nghị sửa chữa liên quan đến trang bị được phân công."
      : isThuyenTruong
        ? "Xem xét đề nghị sửa chữa từ các ngành trên tàu."
        : isAdmin
          ? "Phê duyệt đề nghị đã qua Hải đội và gửi Lữ đoàn trưởng phê duyệt cuối cùng."
          : isHaiDoiApprover
            ? "Phê duyệt đề nghị từ Thuyền trưởng và gửi Admin."
          : isLuDoanTruong
            ? "Phê duyệt đề nghị sửa chữa đã được Admin trình."
            : "Theo dõi tình trạng và kết quả đề nghị sửa chữa.";

  const loadRequests = useCallback(async () => {
    if (!user?.user_id) return;

    setLoading(true);
    try {
      const res = await axios.get(API_URL, {
        params: {
          user_id: user.user_id,
          vai_tro: user.ten_vai_tro,
          tau_id: user.tau_id,
          nganh_id: user.nganh_id,
          hai_doi_id: user.hai_doi_id
        }
      });
      setRequests(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      alert("Lỗi tải đề nghị sửa chữa: " + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  }, [user]);

  const loadDetail = useCallback(async (requestId) => {
    if (!requestId) return;

    setDetailLoading(true);
    try {
      const res = await axios.get(`${API_URL}/${requestId}`);
      setSelectedRequest(res.data);
    } catch (err) {
      alert("Không thể mở đề nghị sửa chữa: " + (err.response?.data?.error || err.message));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadRequests();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadRequests]);

  useEffect(() => {
    if (!focusRequestId) return;

    const timer = window.setTimeout(() => {
      loadDetail(focusRequestId);
      onFocusHandled?.();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [focusRequestId, loadDetail, onFocusHandled]);

  const filteredRequests = useMemo(() => {
    const keyword = search.toLowerCase().trim();
    const roleScopedRequests = isAdmin
      ? requests.filter((item) => ![SENT_CAPTAIN_STATUS, SENT_HAIDOI_STATUS].includes(item.trang_thai))
      : isLuDoanTruong
        ? requests.filter((item) => [SENT_BRIGADE_STATUS, APPROVED_STATUS, REJECTED_STATUS].includes(item.trang_thai))
        : requests;

    if (!keyword) return roleScopedRequests;

    return roleScopedRequests.filter((item) =>
      [
        item.tieu_de,
        item.trang_thai,
        item.nguoi_de_nghi,
        item.ten_tau,
        item.ky_hieu_tau,
        item.ten_hai_doi,
        item.ten_nganh
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [requests, search, isAdmin, isLuDoanTruong]);

  const totalPages = Math.ceil(filteredRequests.length / ITEMS_PER_PAGE) || 1;
  const firstIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const currentRequests = filteredRequests.slice(firstIndex, firstIndex + ITEMS_PER_PAGE);

  const updateStatus = async (request, type) => {
    if (type === "reject") {
      setActionNotice("");
      setRejectDialog({
        request,
        reason: "",
        error: ""
      });
      return;
    }

    if (type === "complete") {
      setActionNotice("");
      try {
        const fullRequest = Array.isArray(request.details)
          ? request
          : (await axios.get(`${API_URL}/${request.request_id}`)).data;

        if (!fullRequest.details?.length) {
          alert("Đề nghị chưa có trang bị để đăng ký kết quả sửa chữa.");
          return;
        }

        onOpenRepairResult?.(fullRequest);
      } catch (err) {
        alert("Không thể mở biểu mẫu kết quả sửa chữa: " + (err.response?.data?.error || err.message));
      }
      return;
    }

    let url = "";
    let confirmText = "";
    let payload = { nguoi_phe_duyet_id: user.user_id };

    if (type === "approve" && isThuyenTruong && request.trang_thai === SENT_CAPTAIN_STATUS) {
      url = `${API_URL}/${request.request_id}/phe-duyet-thuyen-truong`;
      confirmText = "Thuyền trưởng gửi đề nghị sửa chữa này đến Hải đội phê duyệt?";
    } else if (type === "approve" && isHaiDoiApprover && request.trang_thai === SENT_HAIDOI_STATUS) {
      url = `${API_URL}/${request.request_id}/phe-duyet-hai-doi`;
      confirmText = "Hải đội phê duyệt và gửi đề nghị sửa chữa này đến Admin?";
    } else if (type === "approve" && isAdmin && request.trang_thai === SENT_ADMIN_STATUS) {
      url = `${API_URL}/${request.request_id}/gui-lu-doan`;
      confirmText = "Admin phê duyệt và gửi đề nghị này đến Lữ đoàn trưởng phê duyệt cuối cùng?";
    } else if (type === "approve" && isLuDoanTruong && request.trang_thai === SENT_BRIGADE_STATUS) {
      url = `${API_URL}/${request.request_id}/phe-duyet-lu-doan`;
      confirmText = "Lữ đoàn trưởng phê duyệt đề nghị sửa chữa này?";
    }

    if (!url || !window.confirm(confirmText)) return;

    try {
      const res = await axios.put(url, payload);
      alert(res.data.message || "Cập nhật trạng thái thành công");
      await loadRequests();
      await loadDetail(request.request_id);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const closeRejectDialog = () => {
    if (rejectSubmitting) return;
    setRejectDialog(null);
  };

  const submitReject = async (event) => {
    event.preventDefault();
    if (!rejectDialog?.request) return;

    const reason = rejectDialog.reason.trim();
    if (!reason) {
      setRejectDialog((current) => ({
        ...current,
        error: "Vui lòng nhập lý do từ chối trước khi xác nhận."
      }));
      return;
    }

    setRejectSubmitting(true);
    setRejectDialog((current) => ({ ...current, error: "" }));

    try {
      const request = rejectDialog.request;
      const res = await axios.put(`${API_URL}/${request.request_id}/tu-choi`, {
        nguoi_tu_choi_id: user.user_id,
        ly_do_tu_choi: reason
      });

      await loadRequests();
      await loadDetail(request.request_id);
      setRejectDialog(null);
      setActionNotice(res.data.message || "Đã từ chối đề nghị sửa chữa và ghi nhận lý do.");
    } catch (err) {
      setRejectDialog((current) => ({
        ...current,
        error: err.response?.data?.error || err.message
      }));
    } finally {
      setRejectSubmitting(false);
    }
  };

  const closeCompleteDialog = () => {
    if (completeSubmitting) return;
    setCompleteDialog(null);
  };

  const updateCompleteResult = (index, field, value) => {
    setCompleteDialog((current) => ({
      ...current,
      error: "",
      results: current.results.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    }));
  };

  const submitComplete = async (event) => {
    event.preventDefault();
    if (!completeDialog?.request) return;

    const normalizedResults = completeDialog.results.map((item) => ({
      ...item,
      phan_may: item.phan_may.trim(),
      cap_noi_dung_sua_chua: item.cap_noi_dung_sua_chua.trim(),
      noi_don_vi_thuc_hien: item.noi_don_vi_thuc_hien.trim(),
      ket_qua_thong_so_chinh: item.ket_qua_thong_so_chinh.trim(),
      tinh_trang_sau_sua_chua: item.tinh_trang_sau_sua_chua.trim(),
      ghi_chu: item.ghi_chu.trim()
    }));
    const invalidResult = normalizedResults.find((item) =>
      !item.phan_may ||
      !item.cap_noi_dung_sua_chua ||
      !item.noi_don_vi_thuc_hien ||
      !item.thoi_diem_bat_dau ||
      !item.thoi_diem_ket_thuc ||
      !item.ket_qua_thong_so_chinh ||
      !item.tinh_trang_sau_sua_chua ||
      new Date(item.thoi_diem_bat_dau) > new Date(item.thoi_diem_ket_thuc)
    );

    if (invalidResult) {
      setCompleteDialog((current) => ({
        ...current,
        error: "Vui lòng nhập đủ các ô bắt buộc; thời gian kết thúc không được trước thời gian bắt đầu."
      }));
      return;
    }

    setCompleteSubmitting(true);
    setCompleteDialog((current) => ({ ...current, error: "" }));

    try {
      const request = completeDialog.request;
      const res = await axios.put(`${API_URL}/${request.request_id}/hoan-thanh`, {
        nguoi_hoan_thanh_id: user.user_id,
        ket_qua_chi_tiet: normalizedResults
      });

      await loadRequests();
      if (selectedRequest?.request_id === request.request_id) {
        await loadDetail(request.request_id);
      }
      setCompleteDialog(null);
      setActionNotice(res.data.message || "Đã xác nhận hoàn thành sửa chữa và gửi thông báo.");
    } catch (err) {
      setCompleteDialog((current) => ({
        ...current,
        error: err.response?.data?.error || err.message
      }));
    } finally {
      setCompleteSubmitting(false);
    }
  };

  const canApprove = (request) =>
    (isThuyenTruong && request.trang_thai === SENT_CAPTAIN_STATUS) ||
    (isHaiDoiApprover && request.trang_thai === SENT_HAIDOI_STATUS) ||
    (isAdmin && request.trang_thai === SENT_ADMIN_STATUS) ||
    (isLuDoanTruong && request.trang_thai === SENT_BRIGADE_STATUS);

  const getApproveActionLabel = (request) => {
    if (isThuyenTruong && request.trang_thai === SENT_CAPTAIN_STATUS) return "Gửi Hải đội";
    if (isHaiDoiApprover && request.trang_thai === SENT_HAIDOI_STATUS) return "Phê duyệt & gửi Admin";
    if (isAdmin && request.trang_thai === SENT_ADMIN_STATUS) return "Phê duyệt & gửi Lữ đoàn";
    return "Phê duyệt";
  };

  const canComplete = (request) =>
    isTruongNganh && request.trang_thai === APPROVED_STATUS;

  const canReject = (request) =>
    canApprove(request) &&
    request.trang_thai !== APPROVED_STATUS &&
    request.trang_thai !== REJECTED_STATUS;

  const actionNoticeBanner = actionNotice ? (
    <div className="repair-action-notice" role="status">
      <span aria-hidden="true">✓</span>
      <div>
        <strong>Đã cập nhật đề nghị sửa chữa</strong>
        <p>{actionNotice}</p>
      </div>
      <button type="button" onClick={() => setActionNotice("")} aria-label="Đóng thông báo">
        ×
      </button>
    </div>
  ) : null;

  const rejectDialogModal = rejectDialog ? (
    <div
      className="repair-reject-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeRejectDialog();
      }}
    >
      <section
        className="repair-reject-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="repair-reject-title"
      >
        <header className="repair-reject-header">
          <div className="repair-reject-heading">
            <span className="repair-reject-icon" aria-hidden="true">!</span>
            <div>
              <small>TỪ CHỐI ĐỀ NGHỊ SỬA CHỮA</small>
              <h3 id="repair-reject-title">Xác nhận và ghi rõ lý do</h3>
            </div>
          </div>
          <button
            type="button"
            className="repair-reject-close"
            onClick={closeRejectDialog}
            disabled={rejectSubmitting}
            aria-label="Đóng hộp thoại"
          >
            ×
          </button>
        </header>

        <div className="repair-reject-target">
          <span>ĐỀ NGHỊ</span>
          <strong>{rejectDialog.request.tieu_de || "Đề nghị sửa chữa tại đơn vị"}</strong>
          <small>
            {rejectDialog.request.ten_tau || rejectDialog.request.ky_hieu_tau || "Chưa xác định tàu"}
            {rejectDialog.request.ten_nganh ? ` · ${rejectDialog.request.ten_nganh}` : ""}
          </small>
        </div>

        <form className="repair-reject-form" onSubmit={submitReject}>
          <label htmlFor="repair-reject-reason">
            <span>
              Lý do từ chối
              <em>Bắt buộc</em>
            </span>
            <textarea
              id="repair-reject-reason"
              autoFocus
              rows="5"
              maxLength="1000"
              value={rejectDialog.reason}
              onChange={(event) => setRejectDialog((current) => ({
                ...current,
                reason: event.target.value,
                error: ""
              }))}
              placeholder="Ví dụ: Nội dung kiểm tra chưa đầy đủ, cần bổ sung tình trạng kỹ thuật và yêu cầu sau sửa chữa..."
              disabled={rejectSubmitting}
            />
          </label>

          <div className="repair-reject-meta">
            <span>Lý do sẽ được lưu vào lịch sử xử lý và gửi cho người lập đề nghị.</span>
            <b>{rejectDialog.reason.length}/1000</b>
          </div>

          {rejectDialog.error && (
            <div className="repair-reject-error" role="alert">
              <strong>Chưa thể từ chối đề nghị</strong>
              <span>{rejectDialog.error}</span>
            </div>
          )}

          <footer className="repair-reject-actions">
            <button
              type="button"
              className="repair-reject-cancel"
              onClick={closeRejectDialog}
              disabled={rejectSubmitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="repair-reject-submit"
              disabled={rejectSubmitting}
            >
              {rejectSubmitting ? "Đang xử lý..." : "Xác nhận từ chối"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  ) : null;

  const completeDialogModal = completeDialog ? (
    <div
      className="repair-complete-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeCompleteDialog();
      }}
    >
      <section
        className="repair-complete-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="repair-complete-title"
      >
        <header className="repair-complete-header">
          <div className="repair-complete-heading">
            <span className="repair-complete-icon" aria-hidden="true">✓</span>
            <div>
              <small>B - ĐĂNG KÝ KẾT QUẢ SỬA CHỮA</small>
              <h3 id="repair-complete-title">Ghi kết quả trước khi hoàn thành</h3>
            </div>
          </div>
          <button
            type="button"
            className="repair-complete-close"
            onClick={closeCompleteDialog}
            disabled={completeSubmitting}
            aria-label="Đóng hộp thoại"
          >
            ×
          </button>
        </header>

        <div className="repair-complete-target">
          <span>ĐỀ NGHỊ</span>
          <strong>{completeDialog.request.tieu_de || "Đề nghị sửa chữa tại đơn vị"}</strong>
          <small>
            {completeDialog.request.ten_tau || completeDialog.request.ky_hieu_tau || "Chưa xác định tàu"}
            {completeDialog.request.ten_nganh ? ` · ${completeDialog.request.ten_nganh}` : ""}
            {` · ${completeDialog.results.length} trang bị`}
          </small>
        </div>

        <form className="repair-complete-form" onSubmit={submitComplete}>
          <div className="repair-result-note">
            Nhập kết quả cho từng trang bị. Các ô có dấu <b>*</b> là bắt buộc.
          </div>

          <div className="repair-result-register">
            <div className="repair-result-register-head" aria-hidden="true">
              <span>STT</span>
              <span>Phần máy</span>
              <span>Cấp, nội dung sửa chữa</span>
              <span>Nơi, đơn vị thực hiện</span>
              <span>Thời điểm sửa chữa</span>
              <span>Kết quả sửa chữa (thông số chính)</span>
              <span>Ghi chú</span>
            </div>

            {completeDialog.results.map((item, index) => (
              <div className="repair-result-register-row" key={item.detail_id}>
                <div className="repair-result-order">
                  <span>STT</span>
                  <strong>{index + 1}</strong>
                </div>

                <label>
                  <span>Phần máy *</span>
                  <small>{item.ten_trang_bi}</small>
                  <input
                    autoFocus={index === 0}
                    maxLength="255"
                    value={item.phan_may}
                    onChange={(event) => updateCompleteResult(index, "phan_may", event.target.value)}
                    placeholder="Tên bộ phận/phần máy"
                    disabled={completeSubmitting}
                  />
                </label>

                <label>
                  <span>Cấp, nội dung sửa chữa *</span>
                  <textarea
                    rows="4"
                    maxLength="2000"
                    value={item.cap_noi_dung_sua_chua}
                    onChange={(event) => updateCompleteResult(index, "cap_noi_dung_sua_chua", event.target.value)}
                    placeholder="Cấp sửa chữa và công việc đã thực hiện"
                    disabled={completeSubmitting}
                  />
                </label>

                <label>
                  <span>Nơi, đơn vị thực hiện *</span>
                  <textarea
                    rows="4"
                    maxLength="255"
                    value={item.noi_don_vi_thuc_hien}
                    onChange={(event) => updateCompleteResult(index, "noi_don_vi_thuc_hien", event.target.value)}
                    placeholder="Tên đơn vị/nơi sửa chữa"
                    disabled={completeSubmitting}
                  />
                </label>

                <div className="repair-result-time">
                  <span>Thời điểm sửa chữa *</span>
                  <label>
                    <small>Bắt đầu</small>
                    <input
                      type="datetime-local"
                      value={item.thoi_diem_bat_dau}
                      onChange={(event) => updateCompleteResult(index, "thoi_diem_bat_dau", event.target.value)}
                      disabled={completeSubmitting}
                    />
                  </label>
                  <label>
                    <small>Kết thúc</small>
                    <input
                      type="datetime-local"
                      value={item.thoi_diem_ket_thuc}
                      onChange={(event) => updateCompleteResult(index, "thoi_diem_ket_thuc", event.target.value)}
                      disabled={completeSubmitting}
                    />
                  </label>
                </div>

                <div className="repair-result-outcome">
                  <label>
                    <span>Kết quả/thông số chính *</span>
                    <textarea
                      rows="3"
                      maxLength="2000"
                      value={item.ket_qua_thong_so_chinh}
                      onChange={(event) => updateCompleteResult(index, "ket_qua_thong_so_chinh", event.target.value)}
                      placeholder="Kết quả kiểm tra, thông số sau sửa chữa"
                      disabled={completeSubmitting}
                    />
                  </label>
                  <label>
                    <span>Tình trạng sau sửa chữa *</span>
                    <select
                      value={item.tinh_trang_sau_sua_chua}
                      onChange={(event) => updateCompleteResult(index, "tinh_trang_sau_sua_chua", event.target.value)}
                      disabled={completeSubmitting}
                    >
                      <option value="Tốt">Tốt</option>
                      <option value="Bình thường">Bình thường</option>
                      <option value="Cần tiếp tục theo dõi">Cần tiếp tục theo dõi</option>
                    </select>
                  </label>
                </div>

                <label>
                  <span>Ghi chú</span>
                  <textarea
                    rows="4"
                    maxLength="1000"
                    value={item.ghi_chu}
                    onChange={(event) => updateCompleteResult(index, "ghi_chu", event.target.value)}
                    placeholder="Nội dung cần lưu ý"
                    disabled={completeSubmitting}
                  />
                </label>
              </div>
            ))}
          </div>

          {completeDialog.error && (
            <div className="repair-complete-error" role="alert">
              <strong>Chưa thể hoàn thành sửa chữa</strong>
              <span>{completeDialog.error}</span>
            </div>
          )}

          <div className="repair-complete-recipients">
            <strong>Sau khi xác nhận</strong>
            <span>Phiếu chuyển sang “Đã sửa chữa xong”, kết quả được lưu trong đăng ký của trang bị và thông báo đến các đơn vị liên quan.</span>
          </div>

          <footer className="repair-complete-actions">
            <button
              type="button"
              className="repair-complete-cancel"
              onClick={closeCompleteDialog}
              disabled={completeSubmitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="repair-complete-submit"
              disabled={completeSubmitting}
            >
              {completeSubmitting ? "Đang lưu kết quả..." : "Lưu kết quả & hoàn thành"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  ) : null;

  if (selectedRequest) {
    const details = selectedRequest.details || [];
    const tenTau = selectedRequest.ky_hieu_tau
      ? `TÀU ${selectedRequest.ky_hieu_tau}`
      : selectedRequest.ten_tau || "TÀU";
    const requestDate = selectedRequest.ngay_de_nghi
      ? new Date(selectedRequest.ngay_de_nghi)
      : new Date();

    return (
      <div className="repair-request-page">
        {actionNoticeBanner}
        <div className="repair-detail-header">
          <button className="repair-secondary-action" onClick={() => {
            setSelectedRequest(null);
            loadRequests();
          }}>
            Quay lại danh sách
          </button>

          <div className="repair-detail-actions">
            <span className={getStatusClass(selectedRequest.trang_thai)}>
              {selectedRequest.trang_thai}
            </span>

            {canApprove(selectedRequest) && (
              <button className="repair-approve-action" onClick={() => updateStatus(selectedRequest, "approve")}>
                {getApproveActionLabel(selectedRequest)}
              </button>
            )}

            {canReject(selectedRequest) && (
              <button className="repair-danger-action" onClick={() => updateStatus(selectedRequest, "reject")}>
                Từ chối
              </button>
            )}

            {canComplete(selectedRequest) && (
              <button className="repair-complete-action" onClick={() => updateStatus(selectedRequest, "complete")}>
                Hoàn thành sửa chữa
              </button>
            )}
          </div>
        </div>

        <div className="repair-document-card">
          <div className="repair-document-title">
            <div>
              <strong>{selectedRequest.ten_hai_doi || "HẢI ĐỘI"}</strong>
              <strong>{tenTau}</strong>
            </div>

            <div>
              <h2>ĐỀ NGHỊ SỬA CHỮA TẠI ĐƠN VỊ</h2>
              <p>Ngành: {selectedRequest.ten_nganh || "-"}</p>
              <p className="repair-title-date">
                {selectedRequest.dia_diem || "Cà Mau"}, ngày {requestDate.getDate()} tháng {requestDate.getMonth() + 1} năm {requestDate.getFullYear()}
              </p>
            </div>

            <div></div>
          </div>

          <div className="repair-table-wrap">
            <table className="repair-document-table">
              <thead>
                <tr>
                  <th>TT</th>
                  <th>Tên trang bị hệ thống</th>
                  <th>Tình trạng kỹ thuật</th>
                  <th>
                    Nội dung kiểm tra sửa chữa
                    <em>(Nêu cụ thể từng cụm chi tiết)</em>
                  </th>
                  <th>
                    Yêu cầu đạt được sau sửa chữa
                    <em>(Có chỉ tiêu cụ thể)</em>
                  </th>
                </tr>
              </thead>
              <tbody>
                {detailLoading ? (
                  <tr>
                    <td colSpan="5" className="repair-empty">Đang tải chi tiết...</td>
                  </tr>
                ) : details.length > 0 ? (
                  details.map((item, index) => (
                    <tr key={item.detail_id || index}>
                      <td>{item.stt || index + 1}</td>
                      <td>{item.ten_trang_bi || "-"}</td>
                      <td>{item.tinh_trang_ky_thuat || "-"}</td>
                      <td>{item.noi_dung_kiem_tra || "-"}</td>
                      <td>{item.yeu_cau_sau_sua_chua || "-"}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="5" className="repair-empty">Chưa có chi tiết đề nghị</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {selectedRequest.trang_thai === COMPLETED_STATUS && (
            <div className="repair-completion-box">
              <h3>Kết quả sau sửa chữa</h3>
              <p>
                <strong>Ngày hoàn thành:</strong>{" "}
                {formatDateVN(selectedRequest.ngay_hoan_thanh)}
              </p>
              <p>
                <strong>Tình trạng sau sửa chữa:</strong>{" "}
                {selectedRequest.tinh_trang_sau_sua_chua || "-"}
              </p>
              <p>
                <strong>Kết quả:</strong>{" "}
                {selectedRequest.ket_qua_sua_chua || "-"}
              </p>

              {selectedRequest.repairResults?.length > 0 && (
                <div className="repair-completion-register-wrap">
                  <table className="repair-completion-register-table">
                    <thead>
                      <tr>
                        <th>STT</th>
                        <th>Phần máy</th>
                        <th>Cấp, nội dung sửa chữa</th>
                        <th>Nơi, đơn vị thực hiện</th>
                        <th>Thời điểm sửa chữa</th>
                        <th>Kết quả sửa chữa (thông số chính)</th>
                        <th>Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedRequest.repairResults.map((item, index) => (
                        <tr key={item.registration_id}>
                          <td>{index + 1}</td>
                          <td>
                            <strong>{item.phan_may}</strong>
                            <small>{item.ten_trang_bi}</small>
                          </td>
                          <td>{item.cap_noi_dung_sua_chua}</td>
                          <td>{item.noi_don_vi_thuc_hien}</td>
                          <td>
                            <small>Bắt đầu: {formatDateTimeVN(item.thoi_diem_bat_dau)}</small>
                            <small>Kết thúc: {formatDateTimeVN(item.thoi_diem_ket_thuc)}</small>
                          </td>
                          <td>
                            <span>{item.ket_qua_thong_so_chinh}</span>
                            <b className="repair-result-status">{item.tinh_trang_sau_sua_chua}</b>
                          </td>
                          <td>{item.ghi_chu || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {selectedRequest.history?.length > 0 && (
            <div className="repair-history">
              <h3>Lịch sử xử lý</h3>
              {selectedRequest.history.map((item) => (
                <div key={item.history_id}>
                  <strong>{item.hanh_dong}</strong>
                  <span>{item.nguoi_thuc_hien || item.nguoi_thuc_hien_id} - {formatDateVN(item.ngay_thuc_hien)}</span>
                  {item.ghi_chu && <p>{item.ghi_chu}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
        {rejectDialogModal}
        {completeDialogModal}
      </div>
    );
  }

  return (
    <div className="repair-request-page">
      {actionNoticeBanner}
      <div className="repair-header">
        <div>
          <h2>Đề nghị sửa chữa</h2>
          <p>{pageDescription}</p>
        </div>

        <input
          className="repair-search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setCurrentPage(1);
          }}
          placeholder="Tìm theo tên phiếu, trạng thái, tàu, ngành..."
        />
      </div>

      <div className="repair-table-card">
        <table className="repair-list-table">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên đề nghị</th>
              <th>Người đề nghị</th>
              <th>Hải đội</th>
              <th>Tàu</th>
              <th>Ngành</th>
              <th>Ngày đề nghị</th>
              <th>Chi tiết</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {currentRequests.length > 0 ? (
              currentRequests.map((request, index) => (
                <tr key={request.request_id}>
                  <td>{firstIndex + index + 1}</td>
                  <td className="repair-title-cell">{request.tieu_de}</td>
                  <td>{request.nguoi_de_nghi || "-"}</td>
                  <td>{request.ten_hai_doi || "-"}</td>
                  <td>{request.ten_tau || request.ky_hieu_tau || "-"}</td>
                  <td>{request.ten_nganh || "-"}</td>
                  <td>{formatDateVN(request.ngay_de_nghi)}</td>
                  <td>{request.so_chi_tiet || 0}</td>
                  <td>
                    <span className={getStatusClass(request.trang_thai)}>
                      {request.trang_thai}
                    </span>
                  </td>
                  <td className="repair-actions">
                    <button className="repair-detail-action" onClick={() => loadDetail(request.request_id)}>
                      Xem phiếu
                    </button>

                    {canApprove(request) && (
                      <button className="repair-approve-action" onClick={() => updateStatus(request, "approve")}>
                        {getApproveActionLabel(request)}
                      </button>
                    )}

                    {canReject(request) && (
                      <button className="repair-danger-action" onClick={() => updateStatus(request, "reject")}>
                        Từ chối
                      </button>
                    )}

                    {canComplete(request) && (
                      <button className="repair-complete-action" onClick={() => updateStatus(request, "complete")}>
                        Hoàn thành
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="10" className="repair-empty">
                  {loading ? "Đang tải dữ liệu..." : "Không có đề nghị sửa chữa phù hợp"}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="repair-pagination">
          <button disabled={currentPage === 1} onClick={() => setCurrentPage(currentPage - 1)}>
            Trước
          </button>
          <span>Trang {currentPage} / {totalPages}</span>
          <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(currentPage + 1)}>
            Sau
          </button>
        </div>
      </div>
      {rejectDialogModal}
      {completeDialogModal}
    </div>
  );
}

export default DeNghiSuaChua;
