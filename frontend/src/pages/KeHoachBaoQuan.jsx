import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import ChiTietKeHoachBaoQuan from "./ChiTietKeHoachBaoQuan";
import "./KeHoachBaoQuan.css";

const API_URL = "http://localhost:3000/api/kehoachbaotri";
const ITEMS_PER_PAGE = 6;

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

const formatDateInput = (value) => {
  if (!value) return "";
  return String(value).substring(0, 10);
};

const formatDateVN = (value) => {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("vi-VN");
};

const getStatusClass = (status) => {
  switch (status) {
    case "Nháp":
      return "status-badge draft";
    case "Đã gửi Thuyền trưởng":
      return "status-badge sent-captain";
    case "Thuyền trưởng đã duyệt":
      return "status-badge sent-captain";
    case "Đã gửi Hải đội":
      return "status-badge sent-haidoi";
    case "Đã phê duyệt":
      return "status-badge approved";
    case "Từ chối":
      return "status-badge rejected";
    default:
      return "status-badge";
  }
};

function KeHoachBaoQuan({ user, focusPlanId, onFocusHandled }) {
  const [plans, setPlans] = useState([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    ten_ke_hoach: "",
    loai_ke_hoach: "Tuần",
    tu_ngay: "",
    den_ngay: "",
    ghi_chu: ""
  });

  const role = normalizeRole(user?.ten_vai_tro);
  const isTruongNganh = role.includes("truong nganh");
  const isThuyenTruong = role.includes("thuyen truong");
  const isHaiDoiApprover = role.includes("hai doi truong") || role.includes("nghiep vu hai doi");
  const canCreate = isTruongNganh && user?.tau_id && user?.nganh_id;

  const loadPlans = useCallback(async () => {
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
      setPlans(res.data);
    } catch (err) {
      alert("Lỗi tải kế hoạch: " + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadPlans();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadPlans]);

  useEffect(() => {
    if (!focusPlanId || plans.length === 0) return;

    const targetPlan = plans.find((plan) => Number(plan.plan_id) === Number(focusPlanId));
    if (targetPlan) {
      const timer = window.setTimeout(() => {
        setSelectedPlan(targetPlan);
        onFocusHandled?.();
      }, 0);

      return () => window.clearTimeout(timer);
    }
  }, [focusPlanId, plans, onFocusHandled]);

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    setForm({
      ten_ke_hoach: "",
      loai_ke_hoach: "Tuần",
      tu_ngay: "",
      den_ngay: "",
      ghi_chu: ""
    });
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!canCreate) {
      alert("Chỉ trưởng ngành có đủ thông tin tàu và ngành mới được lập kế hoạch.");
      return;
    }

    const payload = {
      ...form,
      tau_id: user.tau_id,
      nganh_id: user.nganh_id,
      nguoi_lap_id: user.user_id
    };

    try {
      if (editingId) {
        await axios.put(`${API_URL}/${editingId}`, payload);
        alert("Cập nhật kế hoạch thành công");
      } else {
        await axios.post(API_URL, payload);
        alert("Tạo kế hoạch thành công");
      }

      resetForm();
      setCurrentPage(1);
      loadPlans();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEdit = (plan) => {
    if (!isTruongNganh || plan.trang_thai !== "Nháp") {
      alert("Chỉ trưởng ngành được sửa kế hoạch khi còn ở trạng thái Nháp.");
      return;
    }

    setEditingId(plan.plan_id);
    setShowForm(true);
    setForm({
      ten_ke_hoach: plan.ten_ke_hoach || "",
      loai_ke_hoach: plan.loai_ke_hoach || "Tuần",
      tu_ngay: formatDateInput(plan.tu_ngay),
      den_ngay: formatDateInput(plan.den_ngay),
      ghi_chu: plan.ghi_chu || ""
    });
  };

  const handleDelete = async (plan) => {
    if (!isTruongNganh || plan.trang_thai !== "Nháp") {
      alert("Chỉ trưởng ngành được xóa kế hoạch khi còn ở trạng thái Nháp.");
      return;
    }

    if (!window.confirm(`Xóa kế hoạch "${plan.ten_ke_hoach}"?`)) return;

    try {
      await axios.delete(`${API_URL}/${plan.plan_id}`);
      alert("Xóa kế hoạch thành công");
      loadPlans();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const updateStatus = async (url, confirmText, payload = {}) => {
    if (!window.confirm(confirmText)) return;

    try {
      const res = await axios.put(url, payload);
      alert(res.data.message || "Cập nhật trạng thái thành công");
      loadPlans();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleSendCaptain = (plan) => {
    updateStatus(
      `${API_URL}/gui-thuyen-truong/${plan.plan_id}`,
      "Gửi kế hoạch này lên Thuyền trưởng?"
    );
  };

  const handleSendHaiDoi = (plan) => {
    updateStatus(
      `${API_URL}/gui-hai-doi/${plan.plan_id}`,
      "Tổng hợp và gửi kế hoạch này lên Hải đội?"
    );
  };

  const handleCaptainApprove = (plan) => {
    updateStatus(
      `${API_URL}/phe-duyet-thuyen-truong/${plan.plan_id}`,
      "Thuyền trưởng phê duyệt kế hoạch ngành này?"
    );
  };

  const handleApprove = (plan) => {
    updateStatus(
      `${API_URL}/phe-duyet/${plan.plan_id}`,
      "Phê duyệt kế hoạch này?",
      { nguoi_phe_duyet_id: user?.user_id }
    );
  };

  const handleReject = (plan) => {
    updateStatus(
      `${API_URL}/tu-choi/${plan.plan_id}`,
      "Từ chối kế hoạch này?"
    );
  };

  const filteredPlans = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    if (!keyword) return plans;

    return plans.filter((item) =>
      [
        item.ten_ke_hoach,
        item.loai_ke_hoach,
        item.trang_thai,
        item.nguoi_lap,
        item.ten_tau,
        item.ten_nganh
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [plans, search]);

  const totalPages = Math.ceil(filteredPlans.length / ITEMS_PER_PAGE);
  const firstIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const currentPlans = filteredPlans.slice(firstIndex, firstIndex + ITEMS_PER_PAGE);

  if (selectedPlan) {
    return (
      <ChiTietKeHoachBaoQuan
        plan={selectedPlan}
        user={user}
        onBack={() => {
          setSelectedPlan(null);
          loadPlans();
        }}
      />
    );
  }

  return (
    <div className="maintenance-plan-page">
      <div className="maintenance-header">
        <div>
          <h2>KẾ HOẠCH BQĐP VÀ KSĐK</h2>
        </div>

        <div className="maintenance-header-actions">
          <input
            className="maintenance-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Tìm tên kế hoạch, người lập, trạng thái..."
          />

          {canCreate && (
            <button
              className="primary-action"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
            >
              Lập kế hoạch
            </button>
          )}
        </div>
      </div>

      {showForm && canCreate && (
        <div className="maintenance-form-box">
          <h3>{editingId ? "Cập nhật kế hoạch" : "Lập kế hoạch mới"}</h3>

          <form className="maintenance-form" onSubmit={handleSubmit}>
            <label>
              Tên kế hoạch
              <input
                name="ten_ke_hoach"
                value={form.ten_ke_hoach}
                onChange={handleChange}
                placeholder="Nhập tên kế hoạch"
                required
              />
            </label>

            <label>
              Chu kỳ kế hoạch
              <select name="loai_ke_hoach" value={form.loai_ke_hoach} onChange={handleChange}>
                <option value="Tuần">Tuần</option>
                <option value="Tháng">Tháng</option>
                <option value="Quý">Quý</option>
              </select>
            </label>

            <label>
              Từ ngày
              <input type="date" name="tu_ngay" value={form.tu_ngay} onChange={handleChange} required />
            </label>

            <label>
              Đến ngày
              <input type="date" name="den_ngay" value={form.den_ngay} onChange={handleChange} required />
            </label>

            <label className="form-wide">
              Ghi chú
              <textarea name="ghi_chu" value={form.ghi_chu} onChange={handleChange} placeholder="Nhập ghi chú nếu có" />
            </label>

            <div className="form-actions form-wide">
              <button type="submit" className="primary-action">
                {editingId ? "Lưu cập nhật" : "Lưu kế hoạch"}
              </button>
              <button type="button" className="secondary-action" onClick={resetForm}>
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="maintenance-table-card">
        <table className="maintenance-plan-table">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên kế hoạch</th>
              <th>Chu kỳ</th>
              <th>Thời gian</th>
              <th>Người lập</th>
              <th>Tàu</th>
              <th>Ngành</th>
              <th>Chi tiết</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {currentPlans.length > 0 ? (
              currentPlans.map((plan, index) => (
                <tr key={plan.plan_id}>
                  <td>{firstIndex + index + 1}</td>
                  <td className="plan-title-cell">{plan.ten_ke_hoach}</td>
                  <td>{plan.loai_ke_hoach}</td>
                  <td>{formatDateVN(plan.tu_ngay)} - {formatDateVN(plan.den_ngay)}</td>
                  <td>{plan.nguoi_lap || "-"}</td>
                  <td>{plan.ten_tau || plan.tau_id || "-"}</td>
                  <td>{plan.ten_nganh || plan.nganh_id || "-"}</td>
                  <td>{plan.so_chi_tiet || 0}</td>
                  <td>
                    <span className={getStatusClass(plan.trang_thai)}>{plan.trang_thai}</span>
                  </td>
                  <td className="maintenance-actions">
                    <button className="detail-action" onClick={() => setSelectedPlan(plan)}>
                      Chi tiết
                    </button>

                    {isTruongNganh && plan.trang_thai === "Nháp" && (
                      <>
                        <button className="edit-action" onClick={() => handleEdit(plan)}>
                          Sửa
                        </button>
                        <button className="submit-action" onClick={() => handleSendCaptain(plan)}>
                          Gửi Thuyền trưởng
                        </button>
                        <button className="danger-action" onClick={() => handleDelete(plan)}>
                          Xóa
                        </button>
                      </>
                    )}

                    {isThuyenTruong && plan.trang_thai === "Đã gửi Thuyền trưởng" && (
                      <button className="approve-action" onClick={() => handleCaptainApprove(plan)}>
                        Phê duyệt kế hoạch ngành
                      </button>
                    )}

                    {isThuyenTruong && plan.trang_thai === "Thuyền trưởng đã duyệt" && (
                      <button className="submit-action" onClick={() => handleSendHaiDoi(plan)}>
                        Tổng hợp gửi Hải đội
                      </button>
                    )}

                    {isHaiDoiApprover && plan.trang_thai === "Đã gửi Hải đội" && (
                      <>
                        <button className="approve-action" onClick={() => handleApprove(plan)}>
                          Phê duyệt
                        </button>
                        <button className="danger-action" onClick={() => handleReject(plan)}>
                          Từ chối
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="10" className="empty-row">
                  {loading ? "Đang tải dữ liệu..." : "Không có kế hoạch phù hợp"}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="maintenance-pagination">
          <button disabled={currentPage === 1} onClick={() => setCurrentPage(currentPage - 1)}>
            Trước
          </button>
          <span>Trang {currentPage} / {totalPages || 1}</span>
          <button disabled={currentPage === totalPages || totalPages === 0} onClick={() => setCurrentPage(currentPage + 1)}>
            Sau
          </button>
        </div>
      </div>
    </div>
  );
}

export default KeHoachBaoQuan;
