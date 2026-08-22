import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import ChiTietKeHoachBaoQuan from "./ChiTietKeHoachBaoQuan";
import "./KeHoachBaoQuan.css";

const API_URL = "http://localhost:3000/api/kehoachbaotri";
const ITEMS_PER_PAGE = 6;
const EDITABLE_PLAN_STATUSES = new Set(["Nháp", "Từ chối"]);

const isEditablePlanStatus = (status) => EDITABLE_PLAN_STATUSES.has(status);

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

const getCycleFromTechnicalSource = (source) => {
  const sourceType = String(
    source?.chu_ky_bao_quan || source?.loai_ke_hoach_ky_thuat || ""
  )
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (sourceType.includes("quy")) return "Quý";
  if (sourceType.includes("thang")) return "Tháng";
  return "Tuần";
};

const getSourceExecutionDefaults = (source) => {
  const sourceStart = formatDateInput(source?.tu_ngay_ky_thuat);

  return {
    cycle: getCycleFromTechnicalSource(source),
    startDate: formatDateInput(source?.tu_ngay_thuc_hien) || sourceStart,
    endDate: formatDateInput(source?.den_ngay_thuc_hien) || sourceStart,
    hasTechnicalSchedule: Boolean(source?.co_lich_ngay_ky_thuat)
  };
};

const getAggregateGroupKey = (plan) =>
  plan.ke_hoach_ky_thuat_id
    ? [plan.tau_id || "", "technical", plan.ke_hoach_ky_thuat_id].join("|")
    : [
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
  const [technicalSources, setTechnicalSources] = useState([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [previewAggregateGroup, setPreviewAggregateGroup] = useState(null);
  const [previewAggregateDetails, setPreviewAggregateDetails] = useState([]);
  const [loadingAggregatePreview, setLoadingAggregatePreview] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rejectDialog, setRejectDialog] = useState(null);
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [actionNotice, setActionNotice] = useState("");
  const [missingPlanGroups, setMissingPlanGroups] = useState([]);
  const [loadingMissingPlans, setLoadingMissingPlans] = useState(false);
  const [missingReminderDialog, setMissingReminderDialog] = useState(null);
  const [missingReminderSubmitting, setMissingReminderSubmitting] = useState(false);

  const [form, setForm] = useState({
    ke_hoach_ky_thuat_id: "",
    ten_ke_hoach: "",
    dot_ke_hoach: "",
    loai_ke_hoach: "Tuần",
    tu_ngay: "",
    den_ngay: "",
    ngay_thuc_hien: "",
    ghi_chu: ""
  });

  const role = normalizeRole(user?.ten_vai_tro);
  const isTruongNganh = role.includes("truong nganh");
  const isThuyenTruong = role.includes("thuyen truong");
  const isHaiDoiApprover = role.includes("hai doi truong") || role.includes("nghiep vu hai doi");
  const isAdmin = role === "admin" || role.includes("quan tri");
  const isLuDoanTruong = role.includes("lu doan truong");
  const hideIndustryColumn = isAdmin || isHaiDoiApprover || isLuDoanTruong;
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

  const loadTechnicalSources = useCallback(async () => {
    if (!isTruongNganh || !user?.user_id) {
      setTechnicalSources([]);
      return;
    }

    try {
      const res = await axios.get(`${API_URL}/kehoach-ky-thuat-can-lap`);
      setTechnicalSources(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      alert(
        "Lỗi tải kế hoạch kỹ thuật cần triển khai: " +
          (err.response?.data?.error || err.message)
      );
    }
  }, [isTruongNganh, user?.user_id]);

  const loadMissingPlanGroups = useCallback(async () => {
    if (!isThuyenTruong || !user?.user_id) {
      setMissingPlanGroups([]);
      return;
    }

    setLoadingMissingPlans(true);
    try {
      const res = await axios.get(`${API_URL}/nganh-con-thieu`);
      setMissingPlanGroups(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      alert(
        "Lỗi tải danh sách ngành còn thiếu kế hoạch: " +
          (err.response?.data?.error || err.message)
      );
    } finally {
      setLoadingMissingPlans(false);
    }
  }, [isThuyenTruong, user?.user_id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadPlans();
      loadTechnicalSources();
      loadMissingPlanGroups();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadMissingPlanGroups, loadPlans, loadTechnicalSources]);

  useEffect(() => {
    const targetId = focusTarget?.id || focusPlanId;
    const targetType = focusTarget?.type || "plan";

    if (!targetId || targetType === "technical_source" || plans.length === 0) return;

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
      ke_hoach_ky_thuat_id: "",
      ten_ke_hoach: "",
      dot_ke_hoach: "",
      loai_ke_hoach: "Tuần",
      tu_ngay: "",
      den_ngay: "",
      ngay_thuc_hien: "",
      ghi_chu: ""
    });
  };

  const openCreateFromSource = useCallback((source) => {
    if (!source || source.ke_hoach_bao_quan_id) return;

    const sourceDefaults = getSourceExecutionDefaults(source);
    setEditingId(null);
    setSelectedPlan(null);
    setShowForm(true);
    setForm({
      ke_hoach_ky_thuat_id: String(source.ke_hoach_ky_thuat_id),
      ten_ke_hoach: `Kế hoạch BQĐP-KSDK theo ${source.ten_ke_hoach_ky_thuat}`,
      dot_ke_hoach: source.ten_ke_hoach_ky_thuat || "",
      loai_ke_hoach: sourceDefaults.cycle,
      tu_ngay: sourceDefaults.startDate,
      den_ngay: sourceDefaults.endDate,
      ngay_thuc_hien: sourceDefaults.startDate,
      ghi_chu: `Căn cứ ${source.ten_ke_hoach_ky_thuat}`
    });
  }, []);

  useEffect(() => {
    if (focusTarget?.type !== "technical_source" || technicalSources.length === 0) {
      return;
    }

    const source = technicalSources.find(
      (item) =>
        Number(item.ke_hoach_ky_thuat_id) === Number(focusTarget.id)
    );

    if (!source) return;

    const timer = window.setTimeout(() => {
      if (source.ke_hoach_bao_quan_id) {
        const linkedPlan = plans.find(
          (plan) => Number(plan.plan_id) === Number(source.ke_hoach_bao_quan_id)
        );
        if (linkedPlan) setSelectedPlan(linkedPlan);
      } else {
        openCreateFromSource(source);
      }
      onFocusHandled?.();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [focusTarget, technicalSources, plans, openCreateFromSource, onFocusHandled]);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const handleTechnicalSourceChange = (event) => {
    const source = technicalSources.find(
      (item) =>
        Number(item.ke_hoach_ky_thuat_id) === Number(event.target.value)
    );

    if (!source) {
      setForm((current) => ({
        ...current,
        ke_hoach_ky_thuat_id: "",
        tu_ngay: "",
        den_ngay: "",
        ngay_thuc_hien: ""
      }));
      return;
    }

    const sourceDefaults = getSourceExecutionDefaults(source);
    setForm((current) => ({
      ...current,
      ke_hoach_ky_thuat_id: String(source.ke_hoach_ky_thuat_id),
      ten_ke_hoach:
        current.ten_ke_hoach ||
        `Kế hoạch BQĐP-KSDK theo ${source.ten_ke_hoach_ky_thuat}`,
      dot_ke_hoach: source.ten_ke_hoach_ky_thuat || "",
      loai_ke_hoach: sourceDefaults.cycle,
      tu_ngay: sourceDefaults.startDate,
      den_ngay: sourceDefaults.endDate,
      ngay_thuc_hien: sourceDefaults.startDate
    }));
  };

  const selectedTechnicalSource = technicalSources.find(
    (item) =>
      Number(item.ke_hoach_ky_thuat_id) ===
      Number(form.ke_hoach_ky_thuat_id)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!canCreate) {
      alert("Chỉ trưởng ngành có đủ thông tin tàu và ngành mới được lập kế hoạch.");
      return;
    }

    const payload = {
      ...form,
      ngay_thuc_hien: form.tu_ngay,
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
      await Promise.all([loadPlans(), loadTechnicalSources()]);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEdit = (plan) => {
    if (!isTruongNganh || !isEditablePlanStatus(plan.trang_thai)) {
      alert("Chỉ Trưởng ngành được sửa kế hoạch ở trạng thái Nháp hoặc Từ chối.");
      return;
    }

    const source = technicalSources.find(
      (item) =>
        Number(item.ke_hoach_ky_thuat_id) ===
        Number(plan.ke_hoach_ky_thuat_id)
    );
    const sourceDefaults = source ? getSourceExecutionDefaults(source) : null;
    const shouldUseTechnicalSchedule = sourceDefaults?.hasTechnicalSchedule;

    setEditingId(plan.plan_id);
    setShowForm(true);
    setForm({
      ten_ke_hoach: plan.ten_ke_hoach || "",
      dot_ke_hoach: plan.dot_ke_hoach || plan.ten_ke_hoach || "",
      loai_ke_hoach: shouldUseTechnicalSchedule
        ? sourceDefaults.cycle
        : plan.loai_ke_hoach || "Tuần",
      tu_ngay: shouldUseTechnicalSchedule
        ? sourceDefaults.startDate
        : formatDateInput(plan.tu_ngay),
      den_ngay: shouldUseTechnicalSchedule
        ? sourceDefaults.endDate
        : formatDateInput(plan.den_ngay),
      ngay_thuc_hien: shouldUseTechnicalSchedule
        ? sourceDefaults.startDate
        : formatDateInput(plan.tu_ngay),
      ke_hoach_ky_thuat_id: plan.ke_hoach_ky_thuat_id
        ? String(plan.ke_hoach_ky_thuat_id)
        : "",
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
      await Promise.all([loadPlans(), loadTechnicalSources()]);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const updateStatus = async (url, confirmText, payload = {}) => {
    if (!window.confirm(confirmText)) return;

    try {
      const res = await axios.put(url, payload);
      alert(res.data.message || "Cập nhật trạng thái thành công");
      await Promise.all([loadPlans(), loadTechnicalSources()]);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleSendCaptain = (plan) => {
    updateStatus(
      `${API_URL}/gui-thuyen-truong/${plan.plan_id}`,
      plan.trang_thai === "Từ chối"
        ? "Gửi lại kế hoạch đã chỉnh sửa lên Thuyền trưởng?"
        : "Gửi kế hoạch này lên Thuyền trưởng?"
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
        ke_hoach_ky_thuat_id: group.ke_hoach_ky_thuat_id || null,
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
    setRejectDialog({
      plan,
      reviewer: "captain",
      note: "",
      error: ""
    });
  };

  const closeRejectDialog = () => {
    if (!rejectSubmitting) setRejectDialog(null);
  };

  const submitReject = async (event) => {
    event.preventDefault();
    if (!rejectDialog?.plan || rejectSubmitting) return;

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
      const isCaptainReview = rejectDialog.reviewer === "captain";
      const rejectUrl = isCaptainReview
        ? `${API_URL}/tu-choi-thuyen-truong/${rejectDialog.plan.plan_id}`
        : rejectDialog.plan.is_tong_hop
          ? `${API_URL}/tong-hop/${rejectDialog.plan.tong_hop_id || rejectDialog.plan.plan_id}/tu-choi`
          : `${API_URL}/tu-choi/${rejectDialog.plan.plan_id}`;
      const res = await axios.put(
        rejectUrl,
        { ly_do_tu_choi: note }
      );
      setRejectDialog(null);
      setActionNotice(
        res.data.message || "Đã từ chối và gửi thông báo kèm lý do."
      );
      await Promise.all([
        loadPlans(),
        isCaptainReview ? loadMissingPlanGroups() : Promise.resolve()
      ]);
      window.setTimeout(() => setActionNotice(""), 5000);
    } catch (err) {
      setRejectDialog((current) => ({
        ...current,
        error: err.response?.data?.error || err.message
      }));
    } finally {
      setRejectSubmitting(false);
    }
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
    setRejectDialog({
      plan,
      reviewer: "hai_doi",
      note: "",
      error: ""
    });
  };

  const openMissingReminderDialog = (group) => {
    const selectableIndustryIds = group.nganh_con_thieu
      .filter((item) => Number(item.so_truong_nganh) > 0)
      .map((item) => Number(item.nganh_id));

    setMissingReminderDialog({
      group,
      selectedIndustryIds: selectableIndustryIds,
      note: "",
      error: ""
    });
  };

  const closeMissingReminderDialog = () => {
    if (!missingReminderSubmitting) setMissingReminderDialog(null);
  };

  const toggleMissingReminderIndustry = (industryId) => {
    setMissingReminderDialog((current) => {
      if (!current) return current;
      const selectedIds = new Set(current.selectedIndustryIds);

      if (selectedIds.has(industryId)) selectedIds.delete(industryId);
      else selectedIds.add(industryId);

      return {
        ...current,
        selectedIndustryIds: [...selectedIds],
        error: ""
      };
    });
  };

  const toggleAllMissingReminderIndustries = () => {
    setMissingReminderDialog((current) => {
      if (!current) return current;
      const selectableIds = current.group.nganh_con_thieu
        .filter((item) => Number(item.so_truong_nganh) > 0)
        .map((item) => Number(item.nganh_id));
      const allSelected = selectableIds.every((id) =>
        current.selectedIndustryIds.includes(id)
      );

      return {
        ...current,
        selectedIndustryIds: allSelected ? [] : selectableIds,
        error: ""
      };
    });
  };

  const submitMissingPlanReminder = async (event) => {
    event.preventDefault();
    if (!missingReminderDialog || missingReminderSubmitting) return;

    if (missingReminderDialog.selectedIndustryIds.length === 0) {
      setMissingReminderDialog((current) => ({
        ...current,
        error: "Vui lòng chọn ít nhất một ngành có Trưởng ngành phụ trách."
      }));
      return;
    }

    setMissingReminderSubmitting(true);
    setMissingReminderDialog((current) => ({ ...current, error: "" }));

    try {
      const res = await axios.post(`${API_URL}/nhac-nganh-con-thieu`, {
        ke_hoach_ky_thuat_id:
          missingReminderDialog.group.ke_hoach_ky_thuat_id,
        nganh_ids: missingReminderDialog.selectedIndustryIds,
        noi_dung: missingReminderDialog.note.trim()
      });
      const industriesWithoutLeader = res.data.nganh_khong_co_truong_nganh || [];
      const suffix = industriesWithoutLeader.length > 0
        ? ` Chưa gửi được cho: ${industriesWithoutLeader.map((item) => item.ten_nganh).join(", ")}.`
        : "";

      setMissingReminderDialog(null);
      setActionNotice(`${res.data.message || "Đã gửi nhắc nhở."}${suffix}`);
      await loadMissingPlanGroups();
      window.setTimeout(() => setActionNotice(""), 5000);
    } catch (err) {
      setMissingReminderDialog((current) => ({
        ...current,
        error: err.response?.data?.error || err.message
      }));
    } finally {
      setMissingReminderSubmitting(false);
    }
  };

  const filteredPlans = useMemo(() => {
    const keyword = search.toLowerCase().trim();
    const captainVisibleStatuses = new Set([
      "Đã gửi Thuyền trưởng",
      "Thuyền trưởng đã duyệt",
      "Đã gửi Hải đội",
      "Đã phê duyệt",
      "Từ chối"
    ]);
    const roleScopedPlans = isThuyenTruong
      ? plans.filter((item) => captainVisibleStatuses.has(item.trang_thai))
      : plans;

    if (!keyword) return roleScopedPlans;

    return roleScopedPlans.filter((item) =>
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
  }, [plans, search, isThuyenTruong]);

  const pendingTechnicalSources = useMemo(
    () => technicalSources.filter((item) => !item.ke_hoach_bao_quan_id),
    [technicalSources]
  );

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
            ke_hoach_ky_thuat_id: plan.ke_hoach_ky_thuat_id || null,
            ten_ke_hoach_ky_thuat: plan.ten_ke_hoach_ky_thuat || "",
            dot_ke_hoach:
              plan.ten_ke_hoach_ky_thuat ||
              plan.dot_ke_hoach ||
              plan.ten_ke_hoach,
            loai_ke_hoach: plan.loai_ke_hoach,
            tu_ngay: formatDateInput(
              plan.tu_ngay_ky_thuat || plan.tu_ngay
            ),
            den_ngay: formatDateInput(
              plan.den_ngay_ky_thuat || plan.den_ngay
            ),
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
                const source = pendingTechnicalSources[0];
                if (!source) {
                  alert("Không có kế hoạch kỹ thuật đã ban hành đang chờ ngành triển khai.");
                  return;
                }
                openCreateFromSource(source);
              }}
            >
              Lập kế hoạch
            </button>
          )}
        </div>
      </div>

      {actionNotice && (
        <div className="maintenance-action-notice" role="status">
          {actionNotice}
        </div>
      )}

      {isThuyenTruong && (
        <section className="missing-plan-panel">
          <div className="missing-plan-heading">
            <div>
              <h3>Ngành chưa lập hoặc có kế hoạch bị từ chối</h3>
            </div>
          </div>

          {loadingMissingPlans ? (
            <div className="missing-plan-empty">Đang kiểm tra các ngành...</div>
          ) : missingPlanGroups.length > 0 ? (
            <div className="missing-plan-list">
              {missingPlanGroups.map((group) => {
                const selectableCount = group.nganh_con_thieu.filter(
                  (item) => Number(item.so_truong_nganh) > 0
                ).length;

                return (
                  <article
                    className="missing-plan-group"
                    key={group.ke_hoach_ky_thuat_id}
                  >
                    <div className="missing-plan-source">
                      <strong>{group.ten_ke_hoach_ky_thuat}</strong>
                      <span>
                        {formatDateVN(group.tu_ngay_ky_thuat)} - {formatDateVN(group.den_ngay_ky_thuat)}
                      </span>
                      <div className="missing-industry-chips">
                        {group.nganh_con_thieu.map((industry) => (
                          <span
                            className={[
                              industry.bi_tu_choi ? "rejected" : "",
                              Number(industry.so_truong_nganh) > 0 ? "" : "no-manager"
                            ].filter(Boolean).join(" ")}
                            key={industry.nganh_id}
                            title={Number(industry.so_truong_nganh) > 0 ? "" : "Chưa có tài khoản Trưởng ngành hoạt động"}
                          >
                            {industry.ten_nganh}
                            {industry.bi_tu_choi && " · bị từ chối"}
                            {Number(industry.so_truong_nganh) === 0 && " · chưa có Trưởng ngành"}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="missing-reminder-action"
                      disabled={selectableCount === 0}
                      onClick={() => openMissingReminderDialog(group)}
                    >
                      Nhắc ngành cần xử lý
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="missing-plan-empty success">
              Tất cả ngành đã có kế hoạch hợp lệ cho các tuần kỹ thuật đang hiệu lực.
            </div>
          )}
        </section>
      )}

      {isTruongNganh && technicalSources.length > 0 && (
        <section className="technical-source-panel">
          <div className="technical-source-heading">
            <div>
              <h3>Kế hoạch kỹ thuật cần triển khai</h3>
              <p>
                Mỗi tuần kỹ thuật lập một kế hoạch BQĐP-KSDK cho ngành; ngày
                thực hiện được chọn trong phạm vi tuần.
              </p>
            </div>
            <strong>{pendingTechnicalSources.length} chưa lập</strong>
          </div>

          <div className="technical-source-list">
            {technicalSources.map((source) => (
              <div
                className={`technical-source-row ${
                  source.ke_hoach_bao_quan_id ? "completed" : "pending"
                }`}
                key={source.ke_hoach_ky_thuat_id}
              >
                <div>
                  <strong>{source.ten_ke_hoach_ky_thuat}</strong>
                  <span>
                    Tuần {formatDateVN(source.tu_ngay_ky_thuat)} - {formatDateVN(source.den_ngay_ky_thuat)}
                  </span>
                </div>
                <span className="technical-source-status">
                  {source.ke_hoach_bao_quan_id
                    ? source.trang_thai_bao_quan || "Đã lập"
                    : "Chưa lập"}
                </span>
                {source.ke_hoach_bao_quan_id ? (
                  <button
                    type="button"
                    className="detail-action"
                    onClick={() => {
                      const linkedPlan = plans.find(
                        (plan) =>
                          Number(plan.plan_id) ===
                          Number(source.ke_hoach_bao_quan_id)
                      );
                      if (linkedPlan) setSelectedPlan(linkedPlan);
                    }}
                  >
                    Xem kế hoạch
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary-action"
                    onClick={() => openCreateFromSource(source)}
                  >
                    Lập kế hoạch
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {showForm && canCreate && (
        <div className="maintenance-form-box">
          <h3>{editingId ? "Cập nhật kế hoạch" : "Lập kế hoạch mới"}</h3>

          <form className="maintenance-form" onSubmit={handleSubmit}>
            <label className="form-wide">
              Kế hoạch kỹ thuật làm căn cứ
              <select
                name="ke_hoach_ky_thuat_id"
                value={form.ke_hoach_ky_thuat_id}
                onChange={handleTechnicalSourceChange}
                required
              >
                <option value="">Chọn kế hoạch kỹ thuật đã ban hành</option>
                {technicalSources.map((source) => (
                  <option
                    key={source.ke_hoach_ky_thuat_id}
                    value={source.ke_hoach_ky_thuat_id}
                    disabled={
                      source.ke_hoach_bao_quan_id &&
                      Number(source.ke_hoach_bao_quan_id) !== Number(editingId)
                    }
                  >
                    {source.ten_ke_hoach_ky_thuat} ({formatDateVN(source.tu_ngay_ky_thuat)} - {formatDateVN(source.den_ngay_ky_thuat)})
                  </option>
                ))}
              </select>
            </label>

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
              <select
                name="loai_ke_hoach"
                value={form.loai_ke_hoach}
                onChange={handleChange}
                disabled={Boolean(selectedTechnicalSource?.co_lich_ngay_ky_thuat)}
              >
                <option value="Tuần">Tuần</option>
                <option value="Tháng">Tháng</option>
                <option value="Quý">Quý</option>
              </select>
            </label>

            <label>
              Từ ngày thực hiện
              <input
                type="date"
                name="tu_ngay"
                value={form.tu_ngay}
                min={formatDateInput(selectedTechnicalSource?.tu_ngay_ky_thuat)}
                max={formatDateInput(selectedTechnicalSource?.den_ngay_ky_thuat)}
                onChange={(event) => {
                  const value = event.target.value;
                  setForm((current) => ({
                    ...current,
                    ngay_thuc_hien: value,
                    tu_ngay: value
                  }));
                }}
                readOnly={Boolean(selectedTechnicalSource?.co_lich_ngay_ky_thuat)}
                required
              />
            </label>

            <label>
              Đến ngày thực hiện
              <input
                type="date"
                name="den_ngay"
                value={form.den_ngay}
                min={form.tu_ngay || formatDateInput(selectedTechnicalSource?.tu_ngay_ky_thuat)}
                max={formatDateInput(selectedTechnicalSource?.den_ngay_ky_thuat)}
                onChange={handleChange}
                readOnly={Boolean(selectedTechnicalSource?.co_lich_ngay_ky_thuat)}
                required
              />
              {selectedTechnicalSource && (
                <small>
                  {selectedTechnicalSource.co_lich_ngay_ky_thuat
                    ? `Tự động theo ${selectedTechnicalSource.noi_dung_ngay_ky_thuat}`
                    : `Chọn từ ${formatDateVN(selectedTechnicalSource.tu_ngay_ky_thuat)} đến ${formatDateVN(selectedTechnicalSource.den_ngay_ky_thuat)}`}
                </small>
              )}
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
              <th>Kế hoạch kỹ thuật nguồn</th>
              <th>Đợt tổng hợp</th>
              <th>Chu kỳ</th>
              <th>Thời gian</th>
              <th>Người lập</th>
              <th>Tàu</th>
              {!hideIndustryColumn && <th>Ngành</th>}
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
                  <td>
                    {plan.ten_ke_hoach_ky_thuat ? (
                      <>
                        <strong>{plan.ten_ke_hoach_ky_thuat}</strong>
                        <small>
                          {formatDateVN(plan.tu_ngay_ky_thuat)} - {formatDateVN(plan.den_ngay_ky_thuat)}
                        </small>
                      </>
                    ) : (
                      "Kế hoạch cũ"
                    )}
                  </td>
                  <td>{plan.dot_ke_hoach || plan.ten_ke_hoach || "-"}</td>
                  <td>{plan.loai_ke_hoach}</td>
                  <td>{formatDateVN(plan.tu_ngay)} - {formatDateVN(plan.den_ngay)}</td>
                  <td>{plan.nguoi_lap || "-"}</td>
                  <td>{plan.ten_tau || plan.tau_id || "-"}</td>
                  {!hideIndustryColumn && (
                    <td>{plan.ten_nganh || plan.nganh_id || "-"}</td>
                  )}
                  <td>{plan.so_chi_tiet || 0}</td>
                  <td>
                    <span className={getStatusClass(plan.trang_thai)}>{plan.trang_thai}</span>
                  </td>
                  <td className="maintenance-actions">
                    <button className="detail-action" onClick={() => setSelectedPlan(plan)}>
                      Chi tiết
                    </button>

                    {isTruongNganh && isEditablePlanStatus(plan.trang_thai) && (
                      <>
                        <button className="edit-action" onClick={() => handleEdit(plan)}>
                          Sửa
                        </button>
                        <button className="submit-action" onClick={() => handleSendCaptain(plan)}>
                          {plan.trang_thai === "Từ chối"
                            ? "Gửi lại Thuyền trưởng"
                            : "Gửi Thuyền trưởng"}
                        </button>
                        {plan.trang_thai === "Nháp" && (
                          <button className="danger-action" onClick={() => handleDelete(plan)}>
                            Xóa
                          </button>
                        )}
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
                <td colSpan={hideIndustryColumn ? "11" : "12"} className="empty-row">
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

      {missingReminderDialog && (
        <div
          className="missing-reminder-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeMissingReminderDialog();
          }}
        >
          <section
            className="missing-reminder-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="missing-reminder-title"
          >
            <header className="missing-reminder-header">
              <span aria-hidden="true">🔔</span>
              <div>
                <small>NHẮC LẬP KẾ HOẠCH BQĐP - KSĐK</small>
                <h3 id="missing-reminder-title">Chọn ngành cần nhắc</h3>
              </div>
              <button
                type="button"
                onClick={closeMissingReminderDialog}
                disabled={missingReminderSubmitting}
                aria-label="Đóng"
              >
                ×
              </button>
            </header>

            <div className="missing-reminder-source">
              <strong>{missingReminderDialog.group.ten_ke_hoach_ky_thuat}</strong>
              <span>
                {formatDateVN(missingReminderDialog.group.tu_ngay_ky_thuat)} - {formatDateVN(missingReminderDialog.group.den_ngay_ky_thuat)}
              </span>
            </div>

            <form className="missing-reminder-form" onSubmit={submitMissingPlanReminder}>
              <div className="missing-reminder-select-heading">
                <strong>Các ngành chưa lập hoặc bị từ chối</strong>
                <button type="button" onClick={toggleAllMissingReminderIndustries}>
                  {missingReminderDialog.group.nganh_con_thieu
                    .filter((item) => Number(item.so_truong_nganh) > 0)
                    .every((item) =>
                      missingReminderDialog.selectedIndustryIds.includes(Number(item.nganh_id))
                    )
                    ? "Bỏ chọn tất cả"
                    : "Chọn tất cả"}
                </button>
              </div>

              <div className="missing-reminder-industry-list">
                {missingReminderDialog.group.nganh_con_thieu.map((industry) => {
                  const hasManager = Number(industry.so_truong_nganh) > 0;
                  const industryId = Number(industry.nganh_id);

                  return (
                    <label className={hasManager ? "" : "disabled"} key={industry.nganh_id}>
                      <input
                        type="checkbox"
                        checked={missingReminderDialog.selectedIndustryIds.includes(industryId)}
                        disabled={!hasManager || missingReminderSubmitting}
                        onChange={() => toggleMissingReminderIndustry(industryId)}
                      />
                      <span>
                        <strong>{industry.ten_nganh}</strong>
                        <small>
                          {hasManager
                            ? industry.bi_tu_choi
                              ? `Kế hoạch bị từ chối · ${industry.so_truong_nganh} Trưởng ngành sẽ nhận thông báo`
                              : `${industry.so_truong_nganh} Trưởng ngành sẽ nhận thông báo`
                            : "Chưa có tài khoản Trưởng ngành hoạt động"}
                        </small>
                      </span>
                    </label>
                  );
                })}
              </div>

              <label className="missing-reminder-note" htmlFor="missing-reminder-note">
                <span>Nội dung bổ sung <small>Không bắt buộc</small></span>
                <textarea
                  id="missing-reminder-note"
                  value={missingReminderDialog.note}
                  maxLength={1000}
                  disabled={missingReminderSubmitting}
                  placeholder="Ví dụ: Đề nghị ngành hoàn thành kế hoạch trước 15:00 hôm nay..."
                  onChange={(event) =>
                    setMissingReminderDialog((current) => ({
                      ...current,
                      note: event.target.value,
                      error: ""
                    }))
                  }
                />
              </label>

              <div className="missing-reminder-meta">
                <span>Thông báo sẽ mở đúng kế hoạch kỹ thuật nguồn để Trưởng ngành lập kế hoạch.</span>
                <strong>{missingReminderDialog.note.length}/1000</strong>
              </div>

              {missingReminderDialog.error && (
                <div className="missing-reminder-error" role="alert">
                  {missingReminderDialog.error}
                </div>
              )}

              <footer className="missing-reminder-actions">
                <button
                  type="button"
                  onClick={closeMissingReminderDialog}
                  disabled={missingReminderSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="missing-reminder-submit"
                  disabled={
                    missingReminderSubmitting ||
                    missingReminderDialog.selectedIndustryIds.length === 0
                  }
                >
                  {missingReminderSubmitting
                    ? "Đang gửi..."
                    : `Gửi nhắc ${missingReminderDialog.selectedIndustryIds.length} ngành`}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {rejectDialog && (
        <div
          className="maintenance-reject-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeRejectDialog();
          }}
        >
          <section
            className="maintenance-reject-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="maintenance-reject-title"
          >
            <header className="maintenance-reject-header">
              <span className="maintenance-reject-icon" aria-hidden="true">!</span>
              <div>
                <small>
                  {rejectDialog.reviewer === "captain"
                    ? "PHẢN HỒI KẾ HOẠCH NGÀNH"
                    : "PHẢN HỒI CỦA HẢI ĐỘI"}
                </small>
                <h3 id="maintenance-reject-title">
                  {rejectDialog.plan.is_tong_hop
                    ? "Từ chối bản tổng hợp"
                    : "Từ chối kế hoạch"}
                </h3>
              </div>
              <button
                type="button"
                className="maintenance-reject-close"
                onClick={closeRejectDialog}
                disabled={rejectSubmitting}
                aria-label="Đóng"
              >
                ×
              </button>
            </header>

            <div className="maintenance-reject-target">
              <span>Kế hoạch</span>
              <strong>{rejectDialog.plan.ten_ke_hoach}</strong>
              <small>
                {rejectDialog.plan.ten_nganh || "Kế hoạch ngành"} · {formatDateVN(rejectDialog.plan.tu_ngay)}
              </small>
            </div>

            <form className="maintenance-reject-form" onSubmit={submitReject}>
              <label htmlFor="maintenance-reject-note">
                <span>
                  Lý do từ chối
                  <b>Bắt buộc</b>
                </span>
                <textarea
                  id="maintenance-reject-note"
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

              <div className="maintenance-reject-meta">
                <span>
                  {rejectDialog.reviewer === "captain"
                    ? "Lý do sẽ được gửi thông báo đến Trưởng ngành."
                    : "Lý do sẽ được gửi đến Thuyền trưởng và các Trưởng ngành."}
                </span>
                <strong>{rejectDialog.note.length}/1000</strong>
              </div>

              {rejectDialog.error && (
                <div className="maintenance-reject-error" role="alert">
                  {rejectDialog.error}
                </div>
              )}

              <footer className="maintenance-reject-actions">
                <button
                  type="button"
                  className="maintenance-reject-cancel"
                  onClick={closeRejectDialog}
                  disabled={rejectSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="maintenance-reject-submit"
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

export default KeHoachBaoQuan;
