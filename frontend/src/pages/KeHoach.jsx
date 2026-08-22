import { useEffect, useState } from "react";
import axios from "axios";
import KeHoachChiTiet from "./KeHoachChiTiet";
import "./KeHoach.css";

const getNextWeekLabel = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const currentDay = today.getDay();
  const daysUntilNextMonday = currentDay === 1 ? 7 : (8 - currentDay) % 7;
  const nextMonday = new Date(today);
  nextMonday.setDate(today.getDate() + daysUntilNextMonday);

  const nextSunday = new Date(nextMonday);
  nextSunday.setDate(nextMonday.getDate() + 6);

  return `${nextMonday.toLocaleDateString("vi-VN")} – ${nextSunday.toLocaleDateString("vi-VN")}`;
};

function KeHoach({ user, focusPlanId, focusPlanAction, onFocusHandled }) {
  const [plans, setPlans] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showAutoForm, setShowAutoForm] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [highlightPlanId, setHighlightPlanId] = useState(null);
  const [rejectDialog, setRejectDialog] = useState(null);
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [actionNotice, setActionNotice] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const plansPerPage = 5;

  const isLuDoanTruong = user?.ten_vai_tro === "Lữ đoàn trưởng";

  const isAdmin =
    user?.ten_vai_tro === "Quản trị viên" ||
    user?.ten_vai_tro === "Admin";
  const pageDescription = isAdmin
    ? "Lập kế hoạch, trình Lữ đoàn trưởng phê duyệt và ban hành xuống đơn vị."
    : isLuDoanTruong
      ? "Xem xét, phê duyệt hoặc từ chối kế hoạch được trình."
      : "Theo dõi kế hoạch kỹ thuật trong phạm vi đơn vị.";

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

      if (
        focusPlanAction === "edit" &&
        isAdmin &&
        ["Soạn thảo", "Từ chối"].includes(plan.trang_thai)
      ) {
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

  const handleAutoSubmit = async (e) => {
    e.preventDefault();

    if (!isAdmin) {
      alert("Chỉ Quản trị viên/Admin mới được tạo kế hoạch tự động");
      return;
    }

    if (
      !window.confirm(
        `Tạo kế hoạch tự động cho tuần kế tiếp (${getNextWeekLabel()}) ở trạng thái Soạn thảo? Nếu tuần này đã có kế hoạch, hệ thống sẽ giữ nguyên.`
      )
    ) {
      return;
    }

    try {
      setIsGenerating(true);

      const res = await axios.post(
        "http://localhost:3000/api/kehoach/tao-tu-dong",
        {
          nguoi_lap_id: user?.user_id || 1
        }
      );

      alert(res.data.message || "Tạo kế hoạch tự động thành công");
      setShowAutoForm(false);
      await loadPlans();
      setSearch("");
      setCurrentPage(1);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    } finally {
      setIsGenerating(false);
    }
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

    if (!["Soạn thảo", "Từ chối"].includes(item.trang_thai)) {
      alert("Chỉ được sửa kế hoạch ở trạng thái Soạn thảo hoặc Từ chối");
      return;
    }

    setEditingId(item.plan_id);
    setShowForm(true);
    setShowAutoForm(false);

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

  const handleTuChoi = (plan) => {
    if (!isLuDoanTruong) {
      alert("Chỉ Lữ đoàn trưởng mới được từ chối kế hoạch");
      return;
    }

    setActionNotice("");
    setRejectDialog({
      plan,
      note: "",
      error: ""
    });
  };

  const closeRejectDialog = () => {
    if (rejectSubmitting) return;
    setRejectDialog(null);
  };

  const submitTuChoi = async (event) => {
    event.preventDefault();
    if (!rejectDialog?.plan) return;

    const note = rejectDialog.note.trim();
    if (!note) {
      setRejectDialog((current) => ({
        ...current,
        error: "Vui lòng nhập ghi chú hoặc lý do từ chối trước khi xác nhận."
      }));
      return;
    }

    setRejectSubmitting(true);
    setRejectDialog((current) => ({ ...current, error: "" }));

    try {
      const res = await axios.put(
        `http://localhost:3000/api/kehoach/tuchoi/${rejectDialog.plan.plan_id}`,
        {
          nguoi_tu_choi_id: user?.user_id,
          ly_do_tu_choi: note
        }
      );

      await loadPlans();
      setRejectDialog(null);
      setActionNotice(res.data.message || "Đã từ chối kế hoạch và gửi thông báo kèm ghi chú.");
    } catch (err) {
      setRejectDialog((current) => ({
        ...current,
        error: err.response?.data?.error || err.message
      }));
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleBanHanh = async (id) => {
    if (!isAdmin) {
      alert("Chỉ Quản trị viên/Admin mới được ban hành kế hoạch");
      return;
    }

    if (!window.confirm("Ban hành kế hoạch này xuống các đơn vị?")) return;

    try {
      const res = await axios.put(
        `http://localhost:3000/api/kehoach/banhanh/${id}`
      );
      await loadPlans();
      alert(res.data.message || "Ban hành kế hoạch thành công");
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleDelete = async (item) => {
    if (!isAdmin) {
      alert("Chỉ Quản trị viên/Admin mới được xóa kế hoạch");
      return;
    }

    if (!["Soạn thảo", "Từ chối"].includes(item.trang_thai)) {
      alert("Chỉ được xóa kế hoạch chưa trình duyệt hoặc đã bị từ chối");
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

  const roleScopedPlans = isLuDoanTruong
    ? plans.filter((item) =>
        ["Chờ phê duyệt", "Đã phê duyệt"].includes(item.trang_thai)
      )
    : isAdmin
      ? plans
      : plans.filter((item) =>
          ["Đã ban hành", "Hoàn thành"].includes(item.trang_thai)
        );

  const filteredPlans = roleScopedPlans.filter((item) => {
    const keyword = search.toLowerCase().trim();

    return (
      item.ten_ke_hoach?.toLowerCase().includes(keyword) ||
      item.loai_ke_hoach?.toLowerCase().includes(keyword) ||
      item.trang_thai?.toLowerCase().includes(keyword)
    );
  });

  const totalPages = Math.ceil(filteredPlans.length / plansPerPage);
  const activePage = Math.min(currentPage, totalPages || 1);
  const indexOfLast = activePage * plansPerPage;
  const indexOfFirst = indexOfLast - plansPerPage;
  const currentPlans = filteredPlans.slice(indexOfFirst, indexOfLast);

  const rejectDialogModal = rejectDialog ? (
    <div
      className="plan-reject-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeRejectDialog();
      }}
    >
      <section
        className="plan-reject-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-reject-title"
      >
        <header className="plan-reject-header">
          <div className="plan-reject-heading">
            <span className="plan-reject-icon" aria-hidden="true">!</span>
            <h3 id="plan-reject-title">Từ chối kế hoạch</h3>
          </div>
          <button
            type="button"
            className="plan-reject-close"
            onClick={closeRejectDialog}
            disabled={rejectSubmitting}
            aria-label="Đóng hộp thoại"
          >
            ×
          </button>
        </header>

        <div className="plan-reject-target">
          <span>KẾ HOẠCH</span>
          <strong>{rejectDialog.plan.ten_ke_hoach}</strong>
          <small>
            {rejectDialog.plan.loai_ke_hoach || "Kế hoạch kỹ thuật"}
            {rejectDialog.plan.tu_ngay && rejectDialog.plan.den_ngay
              ? ` · ${formatDateVN(rejectDialog.plan.tu_ngay)} – ${formatDateVN(rejectDialog.plan.den_ngay)}`
              : ""}
          </small>
        </div>

        <form className="plan-reject-form" onSubmit={submitTuChoi}>
          <label htmlFor="plan-reject-note">
            <span>
              Lý do từ chối
              <em>Bắt buộc</em>
            </span>
            <textarea
              id="plan-reject-note"
              autoFocus
              rows="5"
              maxLength="1000"
              value={rejectDialog.note}
              onChange={(event) => setRejectDialog((current) => ({
                ...current,
                note: event.target.value,
                error: ""
              }))}
              placeholder="Nêu rõ nội dung cần chỉnh sửa, bổ sung hoặc lý do kế hoạch chưa được phê duyệt..."
              disabled={rejectSubmitting}
            />
          </label>

          <div className="plan-reject-meta">
            <b>{rejectDialog.note.length}/1000</b>
          </div>

          {rejectDialog.error && (
            <div className="plan-reject-error" role="alert">
              <strong>Chưa thể từ chối kế hoạch</strong>
              <span>{rejectDialog.error}</span>
            </div>
          )}

          <footer className="plan-reject-actions">
            <button
              type="button"
              className="plan-reject-cancel"
              onClick={closeRejectDialog}
              disabled={rejectSubmitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="plan-reject-submit"
              disabled={rejectSubmitting}
            >
              {rejectSubmitting ? "Đang gửi..." : "Gửi từ chối"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  ) : null;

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
      {actionNotice && (
        <div className="plan-action-notice" role="status">
          <span aria-hidden="true">✓</span>
          <div>
            <strong>Đã gửi phản hồi kế hoạch</strong>
            <p>{actionNotice}</p>
          </div>
          <button type="button" onClick={() => setActionNotice("")} aria-label="Đóng thông báo">
            ×
          </button>
        </div>
      )}
      <div className="page-header">
        <div>
          <h2>📅 Quản lý kế hoạch kỹ thuật</h2>
          <p>{pageDescription}</p>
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
            <>
              <button
                className="auto-btn"
                onClick={() => {
                  resetForm();
                  setShowAutoForm(true);
                }}
              >
                ⚙ Tạo tuần sau
              </button>

              <button
                className="add-btn"
                onClick={() => {
                  resetForm();
                  setShowAutoForm(false);
                  setShowForm(true);
                }}
              >
                + Lập kế hoạch
              </button>
            </>
          )}
        </div>
      </div>

      {showAutoForm && isAdmin && (
        <div className="form-box auto-plan-box">
          <div className="auto-plan-heading">
            <div>
              <h3>Tạo kế hoạch kỹ thuật tự động</h3>
              <p>
                Chỉ tạo kế hoạch cho tuần kế tiếp:{" "}
                <strong>{getNextWeekLabel()}</strong>. Kế hoạch được lưu ở
                trạng thái Soạn thảo và không ghi đè tuần đã có.
              </p>
            </div>
          </div>

          <div className="auto-rule-list">
            <div>
              <strong>Tuần thường</strong>
              <span>Sấy sáng T2–T5; kỹ thuật tuần T6</span>
            </div>
            <div>
              <strong>Tuần 3 của tháng</strong>
              <span>Sấy sáng T2–T4; kỹ thuật tháng T5–T6</span>
            </div>
            <div>
              <strong>Tuần 3 tháng 3, 6, 9, 12</strong>
              <span>Sấy sáng T2–T3; kỹ thuật quý T4–T6</span>
            </div>
          </div>

          <form className="auto-plan-form" onSubmit={handleAutoSubmit}>
            <div className="form-actions">
              <button
                type="submit"
                className="save-btn"
                disabled={isGenerating}
              >
                {isGenerating ? "Đang tạo..." : "Tạo kế hoạch tuần sau"}
              </button>

              <button
                type="button"
                className="cancel-btn"
                onClick={() => setShowAutoForm(false)}
                disabled={isGenerating}
              >
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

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
                <option value="Kế hoạch quý">Kế hoạch quý</option>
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

                    {isAdmin &&
                      ["Soạn thảo", "Từ chối"].includes(item.trang_thai) && (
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
                          onClick={() => handleTuChoi(item)}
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
                  {isLuDoanTruong
                    ? "Không có kế hoạch đang chờ phê duyệt hoặc đã phê duyệt"
                    : "Không tìm thấy kế hoạch phù hợp"}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="pagination">
          <button
            disabled={activePage === 1}
            onClick={() => setCurrentPage(activePage - 1)}
          >
            Trước
          </button>

          <span>
            Trang {activePage} / {totalPages || 1}
          </span>

          <button
            disabled={activePage === totalPages || totalPages === 0}
            onClick={() => setCurrentPage(activePage + 1)}
          >
            Sau
          </button>
        </div>
      </div>
      {rejectDialogModal}
    </div>
  );
}

export default KeHoach;
