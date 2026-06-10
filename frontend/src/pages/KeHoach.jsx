import { useEffect, useState } from "react";
import axios from "axios";
import KeHoachChiTiet from "./KeHoachChiTiet";
import "./KeHoach.css";

function KeHoach({ user, focusPlanId, focusPlanAction, onFocusHandled }) {
  const [plans, setPlans] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [highlightPlanId, setHighlightPlanId] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);
  const plansPerPage = 5;

  const isLuDoanTruong = user?.ten_vai_tro === "Lữ đoàn trưởng";

  const isAdmin =
    user?.ten_vai_tro === "Quản trị viên" ||
    user?.ten_vai_tro === "Admin";

  const [form, setForm] = useState({
    ten_ke_hoach: "",
    loai_ke_hoach: "Kế hoạch tuần",
    tu_ngay: "",
    den_ngay: "",
    cap_lap: "ADMIN",
    trang_thai: "Soạn thảo",
    ghi_chu: ""
  });

  useEffect(() => {
    loadPlans();
  }, []);

  useEffect(() => {
    if (!focusPlanId || plans.length === 0) return;

    const planIndex = plans.findIndex(
      (item) => Number(item.plan_id) === Number(focusPlanId)
    );

    if (planIndex >= 0) {
      const plan = plans[planIndex];

      setSearch("");
      setCurrentPage(Math.floor(planIndex / plansPerPage) + 1);
      setHighlightPlanId(Number(focusPlanId));

      if (focusPlanAction === "edit" && isAdmin) {
        setEditingId(plan.plan_id);
        setShowForm(true);
        setForm({
          ten_ke_hoach: plan.ten_ke_hoach || "",
          loai_ke_hoach: plan.loai_ke_hoach || "Kế hoạch tuần",
          tu_ngay: formatDateInput(plan.tu_ngay),
          den_ngay: formatDateInput(plan.den_ngay),
          cap_lap: plan.cap_lap || "ADMIN",
          trang_thai: plan.trang_thai || "Soạn thảo",
          ghi_chu: plan.ghi_chu || ""
        });
      }

      onFocusHandled?.();
    }
  }, [focusPlanId, focusPlanAction, plans, isAdmin, onFocusHandled]);

  const loadPlans = async () => {
    const res = await axios.get("http://localhost:3000/api/kehoach");
    setPlans(res.data);
  };

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    setForm({
      ten_ke_hoach: "",
      loai_ke_hoach: "Kế hoạch tuần",
      tu_ngay: "",
      den_ngay: "",
      cap_lap: "ADMIN",
      trang_thai: "Soạn thảo",
      ghi_chu: ""
    });
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const formatDateInput = (value) => {
    if (!value) return "";
    return String(value).substring(0, 10);
  };

  const formatDateVN = (value) => {
    if (!value) return "-";
    return new Date(value).toLocaleDateString("vi-VN");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isAdmin) {
      alert("Chỉ Quản trị viên/Admin mới được lập hoặc sửa kế hoạch");
      return;
    }

    try {
      if (editingId) {
        await axios.put(`http://localhost:3000/api/kehoach/${editingId}`, form);
        alert("Cập nhật kế hoạch thành công");
      } else {
        await axios.post("http://localhost:3000/api/kehoach", {
          ...form,
          nguoi_lap_id: user?.user_id || 1
        });
        alert("Thêm kế hoạch thành công");
      }

      resetForm();
      loadPlans();
      setCurrentPage(1);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEdit = (item) => {
    if (!isAdmin) {
      alert("Chỉ Quản trị viên/Admin mới được sửa kế hoạch");
      return;
    }

    setEditingId(item.plan_id);
    setShowForm(true);

    setForm({
      ten_ke_hoach: item.ten_ke_hoach || "",
      loai_ke_hoach: item.loai_ke_hoach || "Kế hoạch tuần",
      tu_ngay: formatDateInput(item.tu_ngay),
      den_ngay: formatDateInput(item.den_ngay),
      cap_lap: item.cap_lap || "ADMIN",
      trang_thai: item.trang_thai || "Soạn thảo",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const handleOpenCongViec = (item) => {
    setSelectedPlan(item);
  };

  const handleTrinhDuyet = async (id) => {
    if (!isAdmin) {
      alert("Chỉ Quản trị viên/Admin mới được trình duyệt kế hoạch");
      return;
    }

    if (window.confirm("Trình kế hoạch này lên Lữ đoàn trưởng phê duyệt?")) {
      await axios.put(`http://localhost:3000/api/kehoach/trinhduyet/${id}`);
      loadPlans();
    }
  };

  const handlePheDuyet = async (id) => {
    if (!isLuDoanTruong) {
      alert("Chỉ Lữ đoàn trưởng mới được phê duyệt kế hoạch");
      return;
    }

    if (window.confirm("Lữ đoàn trưởng phê duyệt kế hoạch này?")) {
      try {
        const res = await axios.put(
          `http://localhost:3000/api/kehoach/pheduyet/${id}`,
          {
            nguoi_phe_duyet_id: user?.user_id
          }
        );

        alert(res.data.message || "Phê duyệt kế hoạch thành công");
        loadPlans();
      } catch (err) {
        alert("Lỗi: " + (err.response?.data?.error || err.message));
      }
    }
  };

  const handleTuChoi = async (id) => {
    if (!isLuDoanTruong) {
      alert("Chỉ Lữ đoàn trưởng mới được từ chối kế hoạch");
      return;
    }

    if (window.confirm("Lữ đoàn trưởng từ chối kế hoạch này?")) {
      await axios.put(`http://localhost:3000/api/kehoach/tuchoi/${id}`);
      loadPlans();
    }
  };

  const handleBanHanh = async (id) => {
    if (!isAdmin) {
      alert("Chỉ Quản trị viên/Admin mới được ban hành kế hoạch");
      return;
    }

    if (window.confirm("Ban hành kế hoạch này xuống các đơn vị?")) {
      await axios.put(`http://localhost:3000/api/kehoach/banhanh/${id}`);
      loadPlans();
    }
  };

  const handleDelete = async (item) => {
    if (!isAdmin) {
      alert("Chỉ Quản trị viên/Admin mới được xóa kế hoạch");
      return;
    }

    if (item.trang_thai !== "Từ chối") {
      alert("Chỉ được xóa kế hoạch đã bị từ chối");
      return;
    }

    if (
      window.confirm(
        `Xóa kế hoạch "${item.ten_ke_hoach}"? Toàn bộ công việc và thông báo liên quan cũng sẽ bị xóa.`
      )
    ) {
      try {
        await axios.delete(`http://localhost:3000/api/kehoach/${item.plan_id}`);
        alert("Xóa kế hoạch thành công");
        loadPlans();
      } catch (err) {
        alert("Lỗi: " + (err.response?.data?.error || err.message));
      }
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case "Soạn thảo":
        return "status draft";
      case "Chờ phê duyệt":
        return "status waiting";
      case "Đã phê duyệt":
        return "status approved";
      case "Đã ban hành":
        return "status issued";
      case "Từ chối":
        return "status rejected";
      default:
        return "status";
    }
  };

  const filteredPlans = plans.filter((item) => {
    const keyword = search.toLowerCase().trim();

    return (
      item.ten_ke_hoach?.toLowerCase().includes(keyword) ||
      item.loai_ke_hoach?.toLowerCase().includes(keyword) ||
      item.trang_thai?.toLowerCase().includes(keyword)
    );
  });

  const totalPages = Math.ceil(filteredPlans.length / plansPerPage);
  const indexOfLast = currentPage * plansPerPage;
  const indexOfFirst = indexOfLast - plansPerPage;
  const currentPlans = filteredPlans.slice(indexOfFirst, indexOfLast);

  if (selectedPlan) {
    return (
      <KeHoachChiTiet
        plan={selectedPlan}
        planId={selectedPlan.plan_id}
        user={user}
        onBack={() => {
          setSelectedPlan(null);
          loadPlans();
        }}
      />
    );
  }

  return (
    <div className="kehoach-page">
      <div className="page-header">
        <div>
          <h2>📅 Quản lý kế hoạch kỹ thuật</h2>
          <p>
            Lập kế hoạch công tác kỹ thuật tuần, trình duyệt và ban hành xuống đơn vị.
          </p>
        </div>

        <div className="header-actions">
          <input
            className="search-input"
            type="text"
            placeholder="Tìm kế hoạch, loại kế hoạch, trạng thái..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
          />

          {isAdmin && (
            <button
              className="add-btn"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
            >
              + Lập kế hoạch
            </button>
          )}
        </div>
      </div>

      {showForm && isAdmin && (
        <div className="form-box">
          <h3>{editingId ? "Cập nhật kế hoạch" : "Lập kế hoạch mới"}</h3>

          <form className="kehoach-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Tên kế hoạch</label>
              <input
                name="ten_ke_hoach"
                value={form.ten_ke_hoach}
                onChange={handleChange}
                placeholder="Ví dụ: Kế hoạch công tác kỹ thuật tuần 12"
                required
              />
            </div>

            <div className="form-group">
              <label>Loại kế hoạch</label>
              <select
                name="loai_ke_hoach"
                value={form.loai_ke_hoach}
                onChange={handleChange}
              >
                <option value="Kế hoạch tuần">Kế hoạch tuần</option>
                <option value="Kế hoạch tháng">Kế hoạch tháng</option>
                <option value="Kế hoạch kiểm tra">Kế hoạch kiểm tra</option>
                <option value="Kế hoạch bảo quản kiểm sửa">
                  Kế hoạch bảo quản kiểm sửa
                </option>
              </select>
            </div>

            <div className="form-group">
              <label>Từ ngày</label>
              <input
                type="date"
                name="tu_ngay"
                value={form.tu_ngay}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label>Đến ngày</label>
              <input
                type="date"
                name="den_ngay"
                value={form.den_ngay}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label>Cấp lập</label>
              <select
                name="cap_lap"
                value={form.cap_lap}
                onChange={handleChange}
              >
                <option value="ADMIN">Admin / Lữ đoàn</option>
              </select>
            </div>

            {editingId && (
              <div className="form-group">
                <label>Trạng thái</label>
                <select
                  name="trang_thai"
                  value={form.trang_thai}
                  onChange={handleChange}
                >
                  <option value="Soạn thảo">Soạn thảo</option>
                  <option value="Chờ phê duyệt">Chờ phê duyệt</option>
                  <option value="Đã phê duyệt">Đã phê duyệt</option>
                  <option value="Đã ban hành">Đã ban hành</option>
                  <option value="Từ chối">Từ chối</option>
                  <option value="Hoàn thành">Hoàn thành</option>
                </select>
              </div>
            )}

            <div className="form-group form-full">
              <label>Ghi chú</label>
              <textarea
                name="ghi_chu"
                value={form.ghi_chu}
                onChange={handleChange}
                placeholder="Nhập ghi chú kế hoạch nếu có"
              />
            </div>

            <div className="form-actions">
              <button type="submit" className="save-btn">
                {editingId ? "Lưu cập nhật" : "Lưu kế hoạch"}
              </button>

              <button type="button" className="cancel-btn" onClick={resetForm}>
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="table-box">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Tên kế hoạch</th>
              <th>Loại</th>
              <th>Từ ngày</th>
              <th>Đến ngày</th>
              <th>Người lập</th>
              <th>Người phê duyệt</th>
              <th>Trạng thái</th>
              <th>Ngày tạo</th>
              <th>Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {currentPlans.length > 0 ? (
              currentPlans.map((item) => (
                <tr
                  key={item.plan_id}
                  className={Number(item.plan_id) === highlightPlanId ? "highlight-row" : ""}
                >
                  <td>{item.plan_id}</td>
                  <td className="plan-name">{item.ten_ke_hoach}</td>
                  <td>{item.loai_ke_hoach}</td>
                  <td>{formatDateVN(item.tu_ngay)}</td>
                  <td>{formatDateVN(item.den_ngay)}</td>
                  <td>{item.nguoi_lap || "-"}</td>
                  <td>{item.nguoi_phe_duyet || "-"}</td>
                  <td>
                    <span className={getStatusClass(item.trang_thai)}>
                      {item.trang_thai}
                    </span>
                  </td>
                  <td>{formatDateVN(item.ngay_tao)}</td>

                  <td className="action-cell">
                    {isAdmin &&
                      (item.trang_thai === "Soạn thảo" ||
                        item.trang_thai === "Từ chối") && (
                      <button
                        className="edit-btn"
                        onClick={() => handleEdit(item)}
                      >
                        Sửa
                      </button>
                    )}

                    <button
                      className="detail-btn"
                      onClick={() => handleOpenCongViec(item)}
                    >
                      Công việc
                    </button>

                    {isAdmin &&
                      (item.trang_thai === "Soạn thảo" ||
                        item.trang_thai === "Từ chối") && (
                      <button
                        className="submit-btn"
                        onClick={() => handleTrinhDuyet(item.plan_id)}
                      >
                        Trình duyệt
                      </button>
                    )}

                    {isAdmin && item.trang_thai === "Từ chối" && (
                      <button
                        className="delete-btn"
                        onClick={() => handleDelete(item)}
                      >
                        Xóa
                      </button>
                    )}

                    {isLuDoanTruong && item.trang_thai === "Chờ phê duyệt" && (
                      <>
                        <button
                          className="approve-btn"
                          onClick={() => handlePheDuyet(item.plan_id)}
                        >
                          Phê duyệt
                        </button>

                        <button
                          className="reject-btn"
                          onClick={() => handleTuChoi(item.plan_id)}
                        >
                          Từ chối
                        </button>
                      </>
                    )}

                    {isAdmin && item.trang_thai === "Đã phê duyệt" && (
                      <button
                        className="issue-btn"
                        onClick={() => handleBanHanh(item.plan_id)}
                      >
                        Ban hành
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="10" className="empty-row">
                  Không tìm thấy kế hoạch phù hợp
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="pagination">
          <button
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(currentPage - 1)}
          >
            Trước
          </button>

          <span>
            Trang {currentPage} / {totalPages || 1}
          </span>

          <button
            disabled={currentPage === totalPages || totalPages === 0}
            onClick={() => setCurrentPage(currentPage + 1)}
          >
            Sau
          </button>
        </div>
      </div>
    </div>
  );
}

export default KeHoach;
