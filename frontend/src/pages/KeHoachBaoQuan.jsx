import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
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

const getDateKey = (value) => formatDateInput(value);

const getAggregateGroupKey = (plan) =>
  [
    plan.tau_id || "",
    plan.dot_ke_hoach || plan.ten_ke_hoach || "",
    plan.loai_ke_hoach || "",
    getDateKey(plan.tu_ngay),
    getDateKey(plan.den_ngay)
  ].join("|");

const normalizePreviewLabel = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d");

const parsePreviewWorkContent = (item) => {
  const parsed = {
    content: "",
    phuongTienDungCu: "",
    vatTu: "",
    tckt: ""
  };
  const text = [item.noi_dung_cong_viec, item.phuong_phap_thuc_hien]
    .filter(Boolean)
    .join("\n");
  const contentLines = [];

  text.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    const separatorIndex = trimmed.indexOf(":");

    if (separatorIndex === -1) {
      if (trimmed) contentLines.push(trimmed);
      return;
    }

    const label = normalizePreviewLabel(trimmed.slice(0, separatorIndex));
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (label.includes("phuong tien") || label.includes("dung cu")) {
      parsed.phuongTienDungCu = value;
      return;
    }

    if (label.includes("vat tu")) {
      parsed.vatTu = value;
      return;
    }

    if (label.includes("tckt")) {
      parsed.tckt = value;
      return;
    }

    contentLines.push(trimmed);
  });

  parsed.content = contentLines.join("\n");
  return parsed;
};

const getPreviewEquipmentKey = (item) =>
  [item.trang_bi_id || item.ma_trang_bi || "unknown", item.ghi_chu || ""].join("::");

const getPreviewEquipmentTitle = (item) => {
  const equipmentName = item.ten_trang_bi || "Trang bị";
  return item.ghi_chu ? `* ${equipmentName}: ${item.ghi_chu}` : `* ${equipmentName}`;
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

function KeHoachBaoQuan({ user, focusPlanId, focusTarget, onFocusHandled }) {
  const [plans, setPlans] = useState([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [previewAggregateGroup, setPreviewAggregateGroup] = useState(null);
  const [previewAggregateDetails, setPreviewAggregateDetails] = useState([]);
  const [loadingAggregatePreview, setLoadingAggregatePreview] = useState(false);
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    ten_ke_hoach: "",
    dot_ke_hoach: "",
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
    const targetId = focusTarget?.id || focusPlanId;
    const targetType = focusTarget?.type || "plan";

    if (!targetId || plans.length === 0) return;

    const targetPlan = plans.find((plan) => {
      if (targetType === "tong_hop") {
        return Number(plan.tong_hop_id || plan.plan_id) === Number(targetId);
      }

      return Number(plan.plan_id) === Number(targetId);
    });

    if (targetPlan) {
      const timer = window.setTimeout(() => {
        setSelectedPlan(targetPlan);
        onFocusHandled?.();
      }, 0);

      return () => window.clearTimeout(timer);
    }
  }, [focusPlanId, focusTarget, plans, onFocusHandled]);

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    setForm({
      ten_ke_hoach: "",
      dot_ke_hoach: "",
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
      dot_ke_hoach: plan.dot_ke_hoach || plan.ten_ke_hoach || "",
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

  const handleOpenAggregatePreview = async (group) => {
    setPreviewAggregateGroup(group);
    setPreviewAggregateDetails([]);
    setLoadingAggregatePreview(true);

    try {
      const detailSets = await Promise.all(
        group.plans.map(async (plan) => {
          const res = await axios.get(`${API_URL}/${plan.plan_id}/chitiet`);
          return (res.data || []).map((detail) => ({
            ...detail,
            source_plan_id: plan.plan_id,
            ten_ke_hoach_nganh: plan.ten_ke_hoach,
            nganh_id: plan.nganh_id,
            ten_nganh: plan.ten_nganh,
            nguoi_lap: plan.nguoi_lap
          }));
        })
      );

      setPreviewAggregateDetails(detailSets.flat());
    } catch (err) {
      alert("Lỗi tải bản tổng hợp: " + (err.response?.data?.error || err.message));
    } finally {
      setLoadingAggregatePreview(false);
    }
  };

  const handleSendAggregate = async (group) => {
    if (!window.confirm(`Tổng hợp ${group.plans.length} kế hoạch ngành và gửi Hải đội?`)) return;

    try {
      const res = await axios.post(`${API_URL}/tong-hop-gui-hai-doi`, {
        tau_id: group.tau_id,
        dot_ke_hoach: group.dot_ke_hoach,
        loai_ke_hoach: group.loai_ke_hoach,
        tu_ngay: group.tu_ngay,
        den_ngay: group.den_ngay,
        thuyen_truong_id: user?.user_id
      });
      alert(res.data.message || "Đã tổng hợp gửi Hải đội");
      setPreviewAggregateGroup(null);
      loadPlans();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleCaptainApprove = (plan) => {
    updateStatus(
      `${API_URL}/phe-duyet-thuyen-truong/${plan.plan_id}`,
      "Thuyền trưởng phê duyệt kế hoạch ngành này?"
    );
  };

  const handleCaptainReject = (plan) => {
    updateStatus(
      `${API_URL}/tu-choi-thuyen-truong/${plan.plan_id}`,
      "Thuyền trưởng từ chối kế hoạch ngành này?"
    );
  };

  const handleApprove = (plan) => {
    if (plan.is_tong_hop) {
      updateStatus(
        `${API_URL}/tong-hop/${plan.tong_hop_id || plan.plan_id}/phe-duyet`,
        "Hải đội phê duyệt bản tổng hợp này?",
        { nguoi_phe_duyet_id: user?.user_id }
      );
      return;
    }

    updateStatus(
      `${API_URL}/phe-duyet/${plan.plan_id}`,
      "Phê duyệt kế hoạch này?",
      { nguoi_phe_duyet_id: user?.user_id }
    );
  };

  const handleReject = (plan) => {
    if (plan.is_tong_hop) {
      updateStatus(
        `${API_URL}/tong-hop/${plan.tong_hop_id || plan.plan_id}/tu-choi`,
        "Hải đội từ chối bản tổng hợp này?"
      );
      return;
    }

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
        item.dot_ke_hoach,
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

  const aggregateGroups = useMemo(() => {
    const groups = new Map();
    const captainApprovedStatus = "Thuyền trưởng đã duyệt";

    plans
      .filter((plan) => plan.trang_thai === captainApprovedStatus && !plan.tong_hop_id)
      .forEach((plan) => {
        const key = getAggregateGroupKey(plan);

        if (!groups.has(key)) {
          groups.set(key, {
            key,
            tau_id: plan.tau_id,
            ten_tau: plan.ten_tau,
            dot_ke_hoach: plan.dot_ke_hoach || plan.ten_ke_hoach,
            loai_ke_hoach: plan.loai_ke_hoach,
            tu_ngay: formatDateInput(plan.tu_ngay),
            den_ngay: formatDateInput(plan.den_ngay),
            plans: []
          });
        }

        groups.get(key).plans.push(plan);
      });

    return [...groups.values()];
  }, [plans]);

  const sortedPreviewDetails = useMemo(
    () =>
      previewAggregateDetails
        .map((item) => ({
          ...item,
          parsed: parsePreviewWorkContent(item)
        }))
        .sort((a, b) => {
          const branchCompare = String(a.ten_nganh || "").localeCompare(String(b.ten_nganh || ""), "vi");
          if (branchCompare !== 0) return branchCompare;

          const equipmentCompare = String(a.ten_trang_bi || "").localeCompare(String(b.ten_trang_bi || ""), "vi");
          if (equipmentCompare !== 0) return equipmentCompare;

          return Number(a.stt || 0) - Number(b.stt || 0) || Number(a.detail_id || 0) - Number(b.detail_id || 0);
        }),
    [previewAggregateDetails]
  );

  const renderAggregateDocumentRows = (rows) =>
    rows.map((item, index) => {
      const previousItem = rows[index - 1];
      const shouldShowBranch =
        !previousItem || previousItem.nganh_id !== item.nganh_id;
      const shouldShowEquipment =
        shouldShowBranch ||
        !previousItem ||
        getPreviewEquipmentKey(previousItem) !== getPreviewEquipmentKey(item);

      return (
        <Fragment key={`aggregate-preview-${item.source_plan_id}-${item.detail_id}`}>
          {shouldShowBranch && (
            <tr className="document-branch-row">
              <td colSpan="8">
                NGÀNH {item.ten_nganh || item.nganh_id || "-"}
                {item.nguoi_lap ? ` - ${item.nguoi_lap}` : ""}
              </td>
            </tr>
          )}

          {shouldShowEquipment && (
            <tr className="document-equipment-row">
              <td>*</td>
              <td colSpan="7">{getPreviewEquipmentTitle(item)}</td>
            </tr>
          )}

          <tr>
            <td>{item.stt || index + 1}</td>
            <td className="work-content-cell">
              <strong>{item.parsed.content || "-"}</strong>
            </td>
            <td>{item.du_tinh_so_nguoi || "-"}</td>
            <td>{item.du_tinh_thoi_gian || "-"}</td>
            <td>{item.parsed.phuongTienDungCu || "-"}</td>
            <td>{item.parsed.vatTu || "-"}</td>
            <td>{item.parsed.tckt || "-"}</td>
            <td>{item.ket_qua || "-"}</td>
          </tr>
        </Fragment>
      );
    });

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
              Đợt kế hoạch tổng hợp
              <input
                name="dot_ke_hoach"
                value={form.dot_ke_hoach}
                onChange={handleChange}
                placeholder="Ví dụ: BQĐP-KSĐK tuần 1/7"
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

      {isThuyenTruong && aggregateGroups.length > 0 && (
        <div className="aggregate-panel">
          <div className="aggregate-panel-title">
            <div>
              <h3>Kế hoạch ngành chờ tổng hợp gửi Hải đội</h3>
            </div>
          </div>

          <div className="aggregate-group-list">
            {aggregateGroups.map((group) => (
              <div className="aggregate-group-item" key={group.key}>
                <div>
                  <strong>{group.ten_tau || `Tàu ${group.tau_id}`}</strong>
                  <span>{group.dot_ke_hoach || "-"}</span>
                  <span>
                    {group.loai_ke_hoach} | {formatDateVN(group.tu_ngay)} - {formatDateVN(group.den_ngay)}
                  </span>
                  <small>
                    {group.plans.length} ngành: {group.plans.map((plan) => plan.ten_nganh || plan.nganh_id).join(", ")}
                  </small>
                </div>

                <button className="submit-action" onClick={() => handleOpenAggregatePreview(group)}>
                  Xem bản tổng hợp
                </button>
              </div>
            ))}
          </div>

          {previewAggregateGroup && (
            <div className="aggregate-preview aggregate-document-preview">
              <div className="aggregate-preview-header">
                <div>
                  <h4>KẾ HOẠCH BQĐP VÀ KSĐK TỔNG HỢP</h4>
                  <span>
                    {previewAggregateGroup.ten_tau || `Tàu ${previewAggregateGroup.tau_id}`} | {previewAggregateGroup.loai_ke_hoach} | {formatDateVN(previewAggregateGroup.tu_ngay)} - {formatDateVN(previewAggregateGroup.den_ngay)}
                  </span>
                  <span>{previewAggregateGroup.dot_ke_hoach || "-"}</span>
                </div>

                <div className="aggregate-preview-actions">
                  <button className="secondary-action" onClick={() => setPreviewAggregateGroup(null)}>
                    Đóng
                  </button>
                  <button className="submit-action" onClick={() => handleSendAggregate(previewAggregateGroup)}>
                    Gửi Hải đội
                  </button>
                </div>
              </div>

              <div className="plan-book-summary aggregate-document-summary">
                <div>
                  <span>Tàu</span>
                  <strong>{previewAggregateGroup.ten_tau || previewAggregateGroup.tau_id || "-"}</strong>
                </div>
                <div>
                  <span>Đợt tổng hợp</span>
                  <strong>{previewAggregateGroup.dot_ke_hoach || "-"}</strong>
                </div>
                <div>
                  <span>Chu kỳ</span>
                  <strong>{previewAggregateGroup.loai_ke_hoach || "-"}</strong>
                </div>
                <div>
                  <span>Số ngành</span>
                  <strong>{previewAggregateGroup.plans.length}</strong>
                </div>
              </div>

              <div className="aggregate-source-plans">
                {previewAggregateGroup.plans.map((plan) => (
                  <button
                    key={plan.plan_id}
                    className="detail-action"
                    onClick={() => setSelectedPlan(plan)}
                  >
                    {plan.ten_nganh || plan.nganh_id || "-"}: {plan.so_chi_tiet || 0}
                  </button>
                ))}
              </div>

              <div className="maintenance-table-card plan-book-card aggregate-document-card">
                <table className="maintenance-detail-table maintenance-document-table">
                  <thead>
                    <tr>
                      <th rowSpan="2">TT</th>
                      <th rowSpan="2">Nội dung công việc</th>
                      <th rowSpan="2">Số người</th>
                      <th rowSpan="2">Dự kiến thời gian</th>
                      <th colSpan="2">Bảo đảm</th>
                      <th rowSpan="2">TCKT</th>
                      <th rowSpan="2">Kết quả</th>
                    </tr>
                    <tr>
                      <th>Phương tiện, Dụng cụ</th>
                      <th>Vật tư</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingAggregatePreview ? (
                      <tr>
                        <td colSpan="8" className="empty-row">Đang tải bản tổng hợp...</td>
                      </tr>
                    ) : sortedPreviewDetails.length > 0 ? (
                      renderAggregateDocumentRows(sortedPreviewDetails)
                    ) : (
                      <tr>
                        <td colSpan="8" className="empty-row">Chưa có chi tiết kế hoạch</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="maintenance-table-card">
        <table className="maintenance-plan-table">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên kế hoạch</th>
              <th>Đợt tổng hợp</th>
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
                  <td>{plan.dot_ke_hoach || plan.ten_ke_hoach || "-"}</td>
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
                      <>
                        <button className="approve-action" onClick={() => handleCaptainApprove(plan)}>
                          Phê duyệt kế hoạch ngành
                        </button>
                        <button className="danger-action" onClick={() => handleCaptainReject(plan)}>
                          Từ chối
                        </button>
                      </>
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
                <td colSpan="11" className="empty-row">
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
