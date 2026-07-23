import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./DeNghiSuaChua.css";

const API_URL = "http://localhost:3000/api/dennghisuachua";
const ITEMS_PER_PAGE = 6;

const SENT_CAPTAIN_STATUS = "Đã gửi Thuyền trưởng";
const SENT_HAIDOI_STATUS = "Đã gửi Hải đội";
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

const getStatusClass = (status) => {
  switch (status) {
    case SENT_CAPTAIN_STATUS:
      return "repair-status sent-captain";
    case SENT_HAIDOI_STATUS:
      return "repair-status sent-haidoi";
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

function DeNghiSuaChua({ user, focusRequestId, onFocusHandled }) {
  const [requests, setRequests] = useState([]);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  const role = normalizeRole(user?.ten_vai_tro);
  const isThuyenTruong = role.includes("thuyen truong");
  const isTruongNganh = role.includes("truong nganh");
  const isHaiDoiApprover = role.includes("hai doi truong") || role.includes("nghiep vu hai doi");
  const isLuDoanTruong = role.includes("lu doan truong");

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

    if (!keyword) return requests;

    return requests.filter((item) =>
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
  }, [requests, search]);

  const totalPages = Math.ceil(filteredRequests.length / ITEMS_PER_PAGE) || 1;
  const firstIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const currentRequests = filteredRequests.slice(firstIndex, firstIndex + ITEMS_PER_PAGE);

  const updateStatus = async (request, type) => {
    let url = "";
    let confirmText = "";
    let payload = { nguoi_phe_duyet_id: user.user_id };

    if (type === "approve" && isThuyenTruong && request.trang_thai === SENT_CAPTAIN_STATUS) {
      url = `${API_URL}/${request.request_id}/phe-duyet-thuyen-truong`;
      confirmText = "Thuyền trưởng phê duyệt và gửi Hải đội?";
    } else if (type === "approve" && isHaiDoiApprover && request.trang_thai === SENT_HAIDOI_STATUS) {
      url = `${API_URL}/${request.request_id}/phe-duyet-hai-doi`;
      confirmText = "Hải đội phê duyệt và gửi Lữ đoàn trưởng?";
    } else if (type === "approve" && isLuDoanTruong && request.trang_thai === SENT_BRIGADE_STATUS) {
      url = `${API_URL}/${request.request_id}/phe-duyet-lu-doan`;
      confirmText = "Lữ đoàn trưởng phê duyệt đề nghị sửa chữa này?";
    } else if (type === "complete" && isTruongNganh && request.trang_thai === APPROVED_STATUS) {
      url = `${API_URL}/${request.request_id}/hoan-thanh`;
      const nextStatus = window.prompt("Tình trạng trang bị sau sửa chữa:", "Tốt");
      if (nextStatus === null) return;
      const resultNote = window.prompt("Nhập kết quả sửa chữa:", "Đã sửa chữa xong, trang bị hoạt động bình thường.");
      if (resultNote === null) return;
      confirmText = "Xác nhận đã hoàn thành sửa chữa trang bị này?";
      payload = {
        nguoi_hoan_thanh_id: user.user_id,
        tinh_trang_sau_sua_chua: nextStatus || "Tốt",
        ket_qua_sua_chua: resultNote || ""
      };
    } else if (type === "reject") {
      url = `${API_URL}/${request.request_id}/tu-choi`;
      const reason = window.prompt("Nhập lý do từ chối:", "");
      if (reason === null) return;
      confirmText = "Từ chối đề nghị sửa chữa này?";
      payload = {
        nguoi_tu_choi_id: user.user_id,
        ly_do_tu_choi: reason
      };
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

  const canApprove = (request) =>
    (isThuyenTruong && request.trang_thai === SENT_CAPTAIN_STATUS) ||
    (isHaiDoiApprover && request.trang_thai === SENT_HAIDOI_STATUS) ||
    (isLuDoanTruong && request.trang_thai === SENT_BRIGADE_STATUS);

  const canComplete = (request) =>
    isTruongNganh && request.trang_thai === APPROVED_STATUS;

  const canReject = (request) =>
    canApprove(request) &&
    request.trang_thai !== APPROVED_STATUS &&
    request.trang_thai !== REJECTED_STATUS;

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
                Phê duyệt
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
      </div>
    );
  }

  return (
    <div className="repair-request-page">
      <div className="repair-header">
        <div>
          <h2>Đề nghị sửa chữa</h2>
          <p>Quản lý phiếu đề nghị sửa chữa trang bị hỏng theo luồng phê duyệt.</p>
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
                        Phê duyệt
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
    </div>
  );
}

export default DeNghiSuaChua;
