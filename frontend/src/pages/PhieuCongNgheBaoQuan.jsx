import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useRef } from "react";
import "./PhieuCongNgheBaoQuan.css";

const API_URL = "http://localhost:3000/api/phieucongnghebaotri";
const CYCLES = ["Tuần", "Tháng", "Quý"];
const DEFAULT_EQUIPMENT_PER_PAGE = 8;

const emptyPhieuForm = {
  trang_bi_id: "",
  chu_ky: "Tuần",
  so_phieu: "",
  ten_phieu: "PHIẾU CÔNG NGHỆ BQĐP - KSĐK",
  ghi_chu: ""
};

const emptyDetailForm = {
  stt: "",
  is_nhom: false,
  nhom_cong_viec: "",
  noi_dung_va_phuong_phap: "",
  du_tinh_so_nguoi: "",
  du_tinh_thoi_gian: "",
  phuong_tien_dung_cu: "",
  vat_tu: "",
  tckt: "",
  ket_qua: "",
  ghi_chu: ""
};

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

const splitLegacyBaoDam = (value = "") => {
  const text = String(value || "");
  const vatTuMatch = text.match(/vật tư\s*:\s*([^\n.]+)/i);
  const phuongTienMatch = text.match(/phương tiện dụng cụ\s*:\s*([^\n.]+)/i);

  return {
    phuong_tien_dung_cu: phuongTienMatch?.[1]?.trim() || "",
    vat_tu: vatTuMatch?.[1]?.trim() || ""
  };
};

const isPositiveInteger = (value) => {
  const normalizedValue = String(value ?? "").trim();

  return /^\d+$/.test(normalizedValue) && Number(normalizedValue) > 0;
};

function PhieuCongNgheBaoQuan({ user, focusTarget, onFocusHandled }) {
  const [ships, setShips] = useState([]);
  const [industries, setIndustries] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [forms, setForms] = useState([]);
  const [selectedForm, setSelectedForm] = useState(null);
  const [phieuForm, setPhieuForm] = useState(emptyPhieuForm);
  const [showPhieuForm, setShowPhieuForm] = useState(false);
  const [editingPhieuId, setEditingPhieuId] = useState(null);
  const [detailForm, setDetailForm] = useState(emptyDetailForm);
  const [editingDetailId, setEditingDetailId] = useState(null);
  const [search, setSearch] = useState("");
  const [selectedTauId, setSelectedTauId] = useState(null);
  const [selectedNganhId, setSelectedNganhId] = useState(null);
  const [equipmentPage, setEquipmentPage] = useState(1);
  const [expandedEquipmentId, setExpandedEquipmentId] = useState(null);
  const [remindingKey, setRemindingKey] = useState("");
  const [reminderDialog, setReminderDialog] = useState(null);
  const [reminderError, setReminderError] = useState("");
  const [reminderNotice, setReminderNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const handledFocusRef = useRef("");

  const role = normalizeRole(user?.ten_vai_tro);
  const isTruongNganh = role.includes("truong nganh");
  const isTechnicalStaff = role.includes("nhan vien ky thuat");
  const isAdmin = role === "admin" || role.includes("quan tri");
  const isThuyenTruong = role.includes("thuyen truong");
  const isHaiDoiStaff = role.includes("hai doi");
  const canManage = isTruongNganh;
  const canRemind = isAdmin || isThuyenTruong;
  const hasDirectEquipmentView = isTruongNganh || isTechnicalStaff;

  useEffect(() => {
    loadShips();
    loadIndustries();
    loadEquipment();
    loadForms();
    // Các hàm tải dùng cùng phạm vi người dùng và được gọi lại khi tài khoản thay đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function loadShips() {
    try {
      const res = await axios.get("http://localhost:3000/api/tau");
      const allShips = Array.isArray(res.data) ? res.data : [];
      const scopedShips = user?.tau_id
        ? allShips.filter((item) => Number(item.tau_id) === Number(user.tau_id))
        : isHaiDoiStaff && user?.hai_doi_id
          ? allShips.filter((item) => Number(item.hai_doi_id) === Number(user.hai_doi_id))
          : isHaiDoiStaff
            ? []
            : allShips;
      setShips(scopedShips);
    } catch (err) {
      alert("Lỗi tải danh sách tàu: " + (err.response?.data?.error || err.message));
    }
  }

  async function loadIndustries() {
    try {
      const res = await axios.get("http://localhost:3000/api/nganh");
      const allIndustries = Array.isArray(res.data) ? res.data : [];
      const scopedIndustries = user?.tau_id
        ? allIndustries.filter((item) => Number(item.tau_id) === Number(user.tau_id))
        : allIndustries;
      setIndustries(scopedIndustries);
    } catch (err) {
      alert("Lỗi tải danh sách ngành: " + (err.response?.data?.error || err.message));
    }
  }

  async function loadEquipment() {
    try {
      const res = await axios.get("http://localhost:3000/api/trangbi", {
        params: {
          user_id: user?.user_id,
          ten_vai_tro: user?.ten_vai_tro,
          nganh_id: user?.nganh_id || undefined,
          tau_id: user?.tau_id || undefined,
          hai_doi_id: isHaiDoiStaff ? user?.hai_doi_id || undefined : undefined
        }
      });
      setEquipment(res.data);
    } catch (err) {
      alert("Lỗi tải trang bị: " + (err.response?.data?.error || err.message));
    }
  }

  async function loadForms() {
    setLoading(true);
    try {
      const res = await axios.get(API_URL, {
        params: user?.nganh_id ? { nganh_id: user.nganh_id } : {}
      });
      setForms(res.data);
    } catch (err) {
      alert("Lỗi tải phiếu công nghệ: " + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  }

  async function loadFormDetail(phieuId) {
    try {
      const res = await axios.get(`${API_URL}/${phieuId}`);
      setSelectedForm(res.data);
      setShowPhieuForm(false);
      setEditingDetailId(null);
      setDetailForm(emptyDetailForm);
    } catch (err) {
      alert("Lỗi tải chi tiết phiếu: " + (err.response?.data?.error || err.message));
    }
  }

  const handlePhieuChange = (e) => {
    setPhieuForm({
      ...phieuForm,
      [e.target.name]: e.target.value
    });
  };

  const handleDetailChange = (e) => {
    const { name, value, type, checked } = e.target;
    setDetailForm({
      ...detailForm,
      [name]: type === "checkbox" ? checked : value
    });
  };

  const resetPhieuForm = () => {
    setPhieuForm(emptyPhieuForm);
    setEditingPhieuId(null);
    setShowPhieuForm(false);
    setSelectedForm(null);
  };

  const resetDetailForm = () => {
    setEditingDetailId(null);
    setDetailForm(emptyDetailForm);
  };

  const backToList = () => {
    setShowPhieuForm(false);
    setEditingPhieuId(null);
    setSelectedForm(null);
    setEditingDetailId(null);
    setPhieuForm(emptyPhieuForm);
    setDetailForm(emptyDetailForm);
  };

  const openCreatePhieu = (item) => {
    if (!canManage) return;

    const nextCycle = getNextCycle(item.trang_bi_id);

    if (!nextCycle) {
      alert("Trang bị này đã có đủ phiếu Tuần, Tháng, Quý.");
      return;
    }

    setEditingPhieuId(null);
    setSelectedForm(null);
    resetDetailForm();
    setPhieuForm({
      ...emptyPhieuForm,
      trang_bi_id: String(item.trang_bi_id),
      chu_ky: nextCycle
    });
    setShowPhieuForm(true);
  };

  const openEditPhieu = (item) => {
    if (!canManage) return;

    setEditingPhieuId(item.phieu_id);
    setSelectedForm(null);
    resetDetailForm();
    setPhieuForm({
      trang_bi_id: String(item.trang_bi_id),
      chu_ky: item.chu_ky || "Tuần",
      so_phieu: item.so_phieu || "",
      ten_phieu: item.ten_phieu || "PHIẾU CÔNG NGHỆ BQĐP - KSĐK",
      ghi_chu: item.ghi_chu || ""
    });
    setShowPhieuForm(true);
  };

  const handleSavePhieu = async (e) => {
    e.preventDefault();

    if (!canManage) {
      alert("Bạn không có quyền thao tác phiếu công nghệ.");
      return;
    }

    try {
      const payload = {
        ...phieuForm,
        trang_bi_id: Number(phieuForm.trang_bi_id)
      };

      const res = editingPhieuId
        ? await axios.put(`${API_URL}/${editingPhieuId}`, payload)
        : await axios.post(API_URL, payload);

      alert(editingPhieuId ? "Cập nhật phiếu công nghệ thành công" : "Tạo phiếu công nghệ thành công");
      resetPhieuForm();
      await loadForms();

      if (editingPhieuId) {
        loadFormDetail(editingPhieuId);
      } else if (res.data?.phieu_id) {
        loadFormDetail(res.data.phieu_id);
      }
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleDeletePhieu = async (item) => {
    if (!canManage) return;
    if (!window.confirm(`Xóa phiếu ${item.so_phieu} - ${item.chu_ky}?`)) return;

    try {
      await axios.delete(`${API_URL}/${item.phieu_id}`);
      alert("Xóa phiếu công nghệ thành công");
      if (selectedForm?.phieu_id === item.phieu_id) {
        setSelectedForm(null);
      }
      loadForms();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleSubmitDetail = async (e) => {
    e.preventDefault();

    if (!canManage) {
      alert("Chỉ Trưởng ngành mới được thay đổi nội dung phiếu công nghệ.");
      return;
    }

    if (!selectedForm?.phieu_id) {
      alert("Vui lòng chọn hoặc tạo phiếu công nghệ trước.");
      return;
    }

    const soNguoi = String(detailForm.du_tinh_so_nguoi ?? "").trim();
    if ((!detailForm.is_nhom && !soNguoi) || (soNguoi && !isPositiveInteger(soNguoi))) {
      alert("Số người phải là số nguyên lớn hơn 0.");
      return;
    }

    try {
      const payload = {
        ...detailForm,
        du_tinh_so_nguoi: soNguoi ? Number(soNguoi) : null,
        bao_dam: [
          detailForm.phuong_tien_dung_cu ? `Phương tiện dụng cụ: ${detailForm.phuong_tien_dung_cu}` : "",
          detailForm.vat_tu ? `Vật tư: ${detailForm.vat_tu}` : ""
        ].filter(Boolean).join("\n")
      };

      if (editingDetailId) {
        await axios.put(`${API_URL}/chitiet/${editingDetailId}`, payload);
        alert("Cập nhật dòng phiếu thành công");
      } else {
        await axios.post(`${API_URL}/${selectedForm.phieu_id}/chitiet`, payload);
        alert("Thêm dòng phiếu thành công");
      }

      resetDetailForm();
      loadFormDetail(selectedForm.phieu_id);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEditDetail = (item) => {
    if (!canManage) return;
    const legacyBaoDam = splitLegacyBaoDam(item.bao_dam);

    setEditingDetailId(item.mau_detail_id);
    setDetailForm({
      stt: item.stt || "",
      is_nhom: Boolean(item.is_nhom),
      nhom_cong_viec: item.nhom_cong_viec || "",
      noi_dung_va_phuong_phap: item.noi_dung_va_phuong_phap || "",
      du_tinh_so_nguoi: item.du_tinh_so_nguoi || "",
      du_tinh_thoi_gian: item.du_tinh_thoi_gian || "",
      phuong_tien_dung_cu: item.phuong_tien_dung_cu || legacyBaoDam.phuong_tien_dung_cu,
      vat_tu: item.vat_tu || legacyBaoDam.vat_tu,
      tckt: item.tckt || "",
      ket_qua: item.ket_qua || "",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const handleDeleteDetail = async (item) => {
    if (!canManage) return;
    if (!window.confirm("Xóa dòng phiếu công nghệ này?")) return;

    try {
      await axios.delete(`${API_URL}/chitiet/${item.mau_detail_id}`);
      alert("Xóa dòng phiếu thành công");
      loadFormDetail(selectedForm.phieu_id);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const formsByEquipment = useMemo(() => {
    return forms.reduce((map, item) => {
      if (!map[item.trang_bi_id]) {
        map[item.trang_bi_id] = [];
      }

      map[item.trang_bi_id].push(item);
      return map;
    }, {});
  }, [forms]);

  const shipsWithCounts = useMemo(() => {
    return ships.map((ship) => {
      const shipEquipment = equipment.filter(
        (item) => Number(item.tau_id) === Number(ship.tau_id)
      );
      const formCount = shipEquipment.reduce(
        (total, item) => total + (formsByEquipment[item.trang_bi_id] || []).length,
        0
      );

      return {
        ...ship,
        equipmentCount: shipEquipment.length,
        formCount
      };
    });
  }, [ships, equipment, formsByEquipment]);

  const visibleShips = useMemo(() => {
    const keyword = search.toLowerCase().trim();
    if (selectedTauId || !keyword) return shipsWithCounts;

    return shipsWithCounts.filter((item) =>
      [item.ten_tau, item.ky_hieu_tau, item.ten_hai_doi]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [shipsWithCounts, search, selectedTauId]);

  const industriesWithCounts = useMemo(() => {
    return industries.map((industry) => {
      const industryEquipment = equipment.filter(
        (item) => Number(item.nganh_id) === Number(industry.nganh_id)
      );
      const formCount = industryEquipment.reduce(
        (total, item) => total + (formsByEquipment[item.trang_bi_id] || []).length,
        0
      );

      return {
        ...industry,
        equipmentCount: industryEquipment.length,
        formCount
      };
    });
  }, [industries, equipment, formsByEquipment]);

  const visibleIndustries = useMemo(() => {
    const keyword = search.toLowerCase().trim();
    if (selectedNganhId || !keyword) return industriesWithCounts;

    return industriesWithCounts.filter((item) =>
      [item.ten_nganh, item.mo_ta, item.ten_tau]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [industriesWithCounts, search, selectedNganhId]);

  const selectedShip = useMemo(
    () => shipsWithCounts.find((item) => Number(item.tau_id) === Number(selectedTauId)) || null,
    [shipsWithCounts, selectedTauId]
  );

  const selectedIndustry = useMemo(
    () => industriesWithCounts.find(
      (item) => Number(item.nganh_id) === Number(selectedNganhId)
    ) || null,
    [industriesWithCounts, selectedNganhId]
  );

  const managerIndustry = useMemo(
    () => industries.find(
      (item) => Number(item.nganh_id) === Number(user?.nganh_id)
    ) || null,
    [industries, user?.nganh_id]
  );

  const selectedEquipment = useMemo(
    () => equipment.find(
      (item) => Number(item.trang_bi_id) === Number(expandedEquipmentId)
    ) || null,
    [equipment, expandedEquipmentId]
  );

  const filteredEquipment = useMemo(() => {
    const keyword = search.toLowerCase().trim();
    const scopedEquipment = hasDirectEquipmentView
      ? equipment
      : isThuyenTruong && selectedNganhId
        ? equipment.filter((item) => Number(item.nganh_id) === Number(selectedNganhId))
        : selectedTauId
          ? equipment.filter((item) => Number(item.tau_id) === Number(selectedTauId))
          : [];
    if (!keyword) return scopedEquipment;

    return scopedEquipment.filter((item) => {
      const equipmentMatched = [
        item.ma_trang_bi,
        item.ten_trang_bi,
        item.loai_trang_bi,
        item.vi_tri_lap_dat
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword));

      const formMatched = (formsByEquipment[item.trang_bi_id] || []).some((formItem) =>
        [formItem.so_phieu, formItem.ten_phieu, formItem.chu_ky]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(keyword))
      );

      return equipmentMatched || formMatched;
    });
  }, [equipment, formsByEquipment, hasDirectEquipmentView, isThuyenTruong, search, selectedNganhId, selectedTauId]);

  const selectedEquipmentForms = useMemo(() => {
    const keyword = search.toLowerCase().trim();
    const equipmentForms = formsByEquipment[expandedEquipmentId] || [];
    if (!keyword) return equipmentForms;

    return equipmentForms.filter((item) =>
      [item.so_phieu, item.ten_phieu, item.chu_ky, item.ghi_chu]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [expandedEquipmentId, formsByEquipment, search]);

  const totalEquipmentPages = Math.ceil(
    filteredEquipment.length / DEFAULT_EQUIPMENT_PER_PAGE
  ) || 1;
  const activeEquipmentPage = Math.min(equipmentPage, totalEquipmentPages);
  const pagedEquipment = filteredEquipment.slice(
    (activeEquipmentPage - 1) * DEFAULT_EQUIPMENT_PER_PAGE,
    activeEquipmentPage * DEFAULT_EQUIPMENT_PER_PAGE
  );

  const getNextCycle = (trangBiId) => {
    const existingCycles = new Set((formsByEquipment[trangBiId] || []).map((item) => item.chu_ky));
    return CYCLES.find((cycle) => !existingCycles.has(cycle)) || "";
  };

  const openReminderDialog = ({ action, equipmentItem, formItem }) => {
    if (!canRemind) return;

    setReminderError("");
    setReminderDialog({
      action,
      equipmentItem,
      formItem: formItem || null,
      note: ""
    });
  };

  const closeReminderDialog = () => {
    if (remindingKey) return;
    setReminderDialog(null);
    setReminderError("");
  };

  const sendReminder = async (event) => {
    event.preventDefault();
    if (!canRemind || !reminderDialog) return;

    const { action, equipmentItem, formItem, note } = reminderDialog;
    const isAddReminder = action === "them";

    const reminderKey = isAddReminder
      ? `them-${equipmentItem.trang_bi_id}`
      : `sua-${formItem.phieu_id}`;
    setRemindingKey(reminderKey);
    setReminderError("");

    try {
      const response = await axios.post(`${API_URL}/nhacnho`, {
        hanh_dong: action,
        trang_bi_id: equipmentItem.trang_bi_id,
        phieu_id: formItem?.phieu_id || null,
        noi_dung: note.trim()
      });
      setReminderNotice(response.data?.message || "Đã gửi nhắc nhở cho Trưởng ngành.");
      setReminderDialog(null);
    } catch (err) {
      setReminderError(err.response?.data?.error || err.message);
    } finally {
      setRemindingKey("");
    }
  };

  useEffect(() => {
    if (!reminderDialog) return undefined;

    const previousOverflow = document.body.style.overflow;
    const handleEscape = (event) => {
      if (event.key === "Escape" && !remindingKey) {
        setReminderDialog(null);
        setReminderError("");
      }
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleEscape);
    };
  }, [reminderDialog, remindingKey]);

  const openShip = (ship) => {
    setSelectedTauId(ship.tau_id);
    setSelectedNganhId(null);
    setExpandedEquipmentId(null);
    setEquipmentPage(1);
    setSearch("");
  };

  const openIndustry = (industry) => {
    setSelectedNganhId(industry.nganh_id);
    setExpandedEquipmentId(null);
    setEquipmentPage(1);
    setSearch("");
  };

  const openEquipment = (item) => {
    setExpandedEquipmentId(item.trang_bi_id);
    setSearch("");
  };

  const backToShips = () => {
    setSelectedTauId(null);
    setExpandedEquipmentId(null);
    setEquipmentPage(1);
    setSearch("");
  };

  const backToIndustries = () => {
    setSelectedNganhId(null);
    setExpandedEquipmentId(null);
    setEquipmentPage(1);
    setSearch("");
  };

  const backToEquipment = () => {
    setExpandedEquipmentId(null);
    setEquipmentPage(1);
    setSearch("");
  };

  useEffect(() => {
    if (!focusTarget?.id || loading) return;

    const focusKey = `${focusTarget.type}-${focusTarget.id}`;
    if (handledFocusRef.current === focusKey) return;

    let focusedEquipment = null;
    let focusedForm = null;
    let nextCycle = "";

    if (focusTarget.type === "equipment") {
      focusedEquipment = equipment.find(
        (item) => Number(item.trang_bi_id) === Number(focusTarget.id)
      );
      if (!focusedEquipment) return;
    } else if (focusTarget.type === "add") {
      focusedEquipment = equipment.find(
        (item) => Number(item.trang_bi_id) === Number(focusTarget.id)
      );
      if (!focusedEquipment) return;

      if (canManage) {
        const existingCycles = new Set(
          (formsByEquipment[focusedEquipment.trang_bi_id] || []).map((item) => item.chu_ky)
        );
        nextCycle = CYCLES.find((cycle) => !existingCycles.has(cycle)) || "";
      }
    } else if (focusTarget.type === "edit") {
      focusedForm = forms.find(
        (item) => Number(item.phieu_id) === Number(focusTarget.id)
      );
      if (!focusedForm) return;
    } else {
      return;
    }

    const timer = window.setTimeout(() => {
      handledFocusRef.current = focusKey;
      setSearch("");

      if (focusedEquipment) {
        if (isThuyenTruong) {
          setSelectedNganhId(focusedEquipment.nganh_id);
        } else if (!hasDirectEquipmentView) {
          setSelectedTauId(focusedEquipment.tau_id);
        }
        setExpandedEquipmentId(focusedEquipment.trang_bi_id);

        if (canManage && nextCycle) {
          setEditingPhieuId(null);
          setSelectedForm(null);
          setEditingDetailId(null);
          setDetailForm(emptyDetailForm);
          setPhieuForm({
            ...emptyPhieuForm,
            trang_bi_id: String(focusedEquipment.trang_bi_id),
            chu_ky: nextCycle
          });
          setShowPhieuForm(true);
        }
      }

      if (focusedForm) {
        if (isThuyenTruong) {
          setSelectedNganhId(focusedForm.nganh_id);
        } else if (!hasDirectEquipmentView) {
          setSelectedTauId(focusedForm.tau_id);
        }
        setExpandedEquipmentId(focusedForm.trang_bi_id);

        if (canManage) {
          setEditingPhieuId(focusedForm.phieu_id);
          setSelectedForm(null);
          setEditingDetailId(null);
          setDetailForm(emptyDetailForm);
          setPhieuForm({
            trang_bi_id: String(focusedForm.trang_bi_id),
            chu_ky: focusedForm.chu_ky || "Tuần",
            so_phieu: focusedForm.so_phieu || "",
            ten_phieu: focusedForm.ten_phieu || "PHIẾU CÔNG NGHỆ BQĐP - KSĐK",
            ghi_chu: focusedForm.ghi_chu || ""
          });
          setShowPhieuForm(true);
        }
      }

      onFocusHandled?.();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [canManage, equipment, focusTarget, forms, formsByEquipment, hasDirectEquipmentView, isThuyenTruong, loading, onFocusHandled]);

  return (
    <div className={`tech-template-page ${!showPhieuForm && !selectedForm ? "tech-template-page-list" : ""}`}>
      <div className="tech-template-header">
        <div>
          <h2>{selectedForm ? selectedForm.ten_phieu : "PHIẾU CÔNG NGHỆ BQĐP - KSĐK"}</h2>
          {selectedForm && (
            <p>
              {`Phiếu số ${selectedForm.so_phieu} - Chu kỳ ${selectedForm.chu_ky} - ${selectedForm.ma_trang_bi} ${selectedForm.ten_trang_bi}`}
            </p>
          )}
        </div>

        {showPhieuForm || selectedForm ? (
          <div className="tech-template-header-actions">
            {selectedForm && canManage && (
              <button type="button" className="edit-action" onClick={() => openEditPhieu(selectedForm)}>
                Sửa phiếu
              </button>
            )}
            <button type="button" className="secondary-action" onClick={backToList}>
              Quay lại danh sách phiếu
            </button>
          </div>
        ) : (
          <input
            className="tech-template-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setEquipmentPage(1);
            }}
            placeholder={
              selectedEquipment
                ? "Tìm số phiếu, tên phiếu, chu kỳ..."
                : hasDirectEquipmentView
                  ? "Tìm máy, mã trang bị, loại, vị trí..."
                  : isThuyenTruong && !selectedNganhId
                    ? "Tìm tên ngành..."
                    : !isThuyenTruong && !selectedTauId
                      ? "Tìm tàu, ký hiệu tàu, hải đội..."
                      : "Tìm máy, mã trang bị, loại, vị trí..."
            }
          />
        )}
      </div>

      {reminderNotice && (
        <div className="reminder-notice" role="status">
          <span className="reminder-notice-icon">✓</span>
          <div>
            <strong>Gửi nhắc nhở thành công</strong>
            <p>{reminderNotice}</p>
          </div>
          <button type="button" onClick={() => setReminderNotice("")} aria-label="Đóng thông báo">
            ×
          </button>
        </div>
      )}

      {!showPhieuForm && !selectedForm && (
      <div className="tech-template-card tech-template-list-card">
        <div className="tech-hierarchy-toolbar">
          <nav className="tech-hierarchy-breadcrumb" aria-label="Điều hướng phiếu công nghệ">
            {hasDirectEquipmentView ? (
              <button
                type="button"
                className={!selectedEquipment ? "active" : ""}
                onClick={backToEquipment}
              >
                {isTechnicalStaff ? "Trang bị phụ trách" : "Danh sách trang bị"}
              </button>
            ) : isThuyenTruong ? (
              <>
                <button
                  type="button"
                  className={!selectedNganhId ? "active" : ""}
                  onClick={backToIndustries}
                >
                  Danh sách ngành
                </button>
                {selectedIndustry && (
                  <>
                    <span aria-hidden="true">›</span>
                    <button
                      type="button"
                      className={!selectedEquipment ? "active" : ""}
                      onClick={backToEquipment}
                    >
                      {selectedIndustry.ten_nganh}
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={!selectedTauId ? "active" : ""}
                  onClick={backToShips}
                >
                  Danh sách tàu
                </button>
                {selectedShip && (
                  <>
                    <span aria-hidden="true">›</span>
                    <button
                      type="button"
                      className={!selectedEquipment ? "active" : ""}
                      onClick={backToEquipment}
                    >
                      {selectedShip.ten_tau}
                    </button>
                  </>
                )}
              </>
            )}
            {selectedEquipment && (
              <>
                <span aria-hidden="true">›</span>
                <strong>{selectedEquipment.ten_trang_bi}</strong>
              </>
            )}
          </nav>
          {loading && <span>Đang tải...</span>}
        </div>

        {!hasDirectEquipmentView && !isThuyenTruong && !selectedTauId && (
          <>
            <div className="tech-level-heading">
              <div>
                <h3>Danh sách tàu</h3>
                <p>Chọn một tàu để xem danh sách máy và trang bị kỹ thuật.</p>
              </div>
              <span>{visibleShips.length} tàu</span>
            </div>
            <div className="tech-equipment-table-wrap">
              <table className="tech-equipment-table tech-ship-table">
                <thead>
                  <tr>
                    <th>Tên tàu</th>
                    <th>Ký hiệu</th>
                    <th>Hải đội</th>
                    <th>Số máy/trang bị</th>
                    <th>Số phiếu</th>
                    <th aria-label="Mở"></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleShips.length > 0 ? visibleShips.map((ship) => (
                    <tr
                      key={ship.tau_id}
                      className="ship-main-row"
                      tabIndex="0"
                      onClick={() => openShip(ship)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openShip(ship);
                        }
                      }}
                    >
                      <td><strong>{ship.ten_tau}</strong></td>
                      <td>{ship.ky_hieu_tau || "-"}</td>
                      <td>{ship.ten_hai_doi || "-"}</td>
                      <td>{ship.equipmentCount}</td>
                      <td>{ship.formCount}</td>
                      <td className="hierarchy-open-cell">
                        <button type="button" onClick={(event) => { event.stopPropagation(); openShip(ship); }} aria-label={`Mở ${ship.ten_tau}`}>
                          ›
                        </button>
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="6" className="tech-template-empty">Không tìm thấy tàu phù hợp</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {isThuyenTruong && !selectedNganhId && !selectedEquipment && (
          <>
            <div className="tech-level-heading">
              <div>
                <h3>Danh sách ngành của tàu</h3>
                <p>Chọn một ngành để xem máy và trang bị kỹ thuật thuộc ngành đó.</p>
              </div>
              <span>{visibleIndustries.length} ngành</span>
            </div>
            <div className="tech-equipment-table-wrap">
              <table className="tech-equipment-table tech-ship-table">
                <thead>
                  <tr>
                    <th>Tên ngành</th>
                    <th>Mô tả</th>
                    <th>Số máy/trang bị</th>
                    <th>Số phiếu</th>
                    <th aria-label="Mở"></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleIndustries.length > 0 ? visibleIndustries.map((industry) => (
                    <tr
                      key={industry.nganh_id}
                      className="ship-main-row"
                      tabIndex="0"
                      onClick={() => openIndustry(industry)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openIndustry(industry);
                        }
                      }}
                    >
                      <td><strong>{industry.ten_nganh}</strong></td>
                      <td>{industry.mo_ta || "-"}</td>
                      <td>{industry.equipmentCount}</td>
                      <td>{industry.formCount}</td>
                      <td className="hierarchy-open-cell">
                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); openIndustry(industry); }}
                          aria-label={`Mở ${industry.ten_nganh}`}
                        >
                          ›
                        </button>
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="5" className="tech-template-empty">Không tìm thấy ngành phù hợp</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!selectedEquipment && (
          hasDirectEquipmentView ||
          (isThuyenTruong && selectedNganhId) ||
          (!hasDirectEquipmentView && !isThuyenTruong && selectedTauId)
        ) && (
          <>
            <div className="tech-level-heading">
              <div>
                <h3>
                  {isTechnicalStaff
                    ? "Danh sách trang bị phụ trách"
                    : isTruongNganh
                    ? `Danh sách trang bị ${managerIndustry?.ten_nganh ? `- ${managerIndustry.ten_nganh}` : ""}`
                    : isThuyenTruong
                      ? `Máy và trang bị - ${selectedIndustry?.ten_nganh || "ngành"}`
                      : `Máy và trang bị của ${selectedShip?.ten_tau || "tàu"}`}
                </h3>
                <p>
                  {isTechnicalStaff
                    ? "Chỉ hiển thị trang bị được phân công cho tài khoản này"
                    : isTruongNganh
                    ? "Trang bị thuộc phạm vi ngành được phân công"
                    : isThuyenTruong
                      ? selectedIndustry?.ten_tau || "Tàu được phân công"
                      : selectedShip?.ten_hai_doi || "Đơn vị quản lý"}
                </p>
              </div>
              <span>{filteredEquipment.length} trang bị</span>
            </div>
            <div className="tech-equipment-table-wrap">
              <table className="tech-equipment-table">
                <thead>
                  <tr>
                    <th>Mã</th>
                    <th>Tên máy/trang bị</th>
                    <th>Loại</th>
                    <th>Vị trí</th>
                    <th>Số phiếu</th>
                    {(canManage || canRemind) && <th>Thao tác</th>}
                    <th aria-label="Mở"></th>
                  </tr>
                </thead>
                <tbody>
                  {pagedEquipment.length > 0 ? pagedEquipment.map((item) => (
                    <tr
                      key={item.trang_bi_id}
                      className="equipment-main-row"
                      tabIndex="0"
                      onClick={() => openEquipment(item)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openEquipment(item);
                        }
                      }}
                    >
                      <td><strong>{item.ma_trang_bi}</strong></td>
                      <td>{item.ten_trang_bi}</td>
                      <td>{item.loai_trang_bi || "-"}</td>
                      <td>{item.vi_tri_lap_dat || "-"}</td>
                      <td>{(formsByEquipment[item.trang_bi_id] || []).length}</td>
                      {(canManage || canRemind) && (
                        <td>
                          <div className="equipment-row-actions">
                            {canManage && getNextCycle(item.trang_bi_id) && (
                              <button
                                type="button"
                                className="primary-action"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openCreatePhieu(item);
                                }}
                              >
                                Thêm phiếu
                              </button>
                            )}
                            {canRemind && getNextCycle(item.trang_bi_id) && (
                              <button
                                type="button"
                                className="reminder-action"
                                disabled={remindingKey === `them-${item.trang_bi_id}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openReminderDialog({ action: "them", equipmentItem: item });
                                }}
                              >
                                {remindingKey === `them-${item.trang_bi_id}` ? "Đang gửi..." : "Nhắc thêm"}
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                      <td className="hierarchy-open-cell">
                        <button type="button" onClick={(event) => { event.stopPropagation(); openEquipment(item); }} aria-label={`Mở ${item.ten_trang_bi}`}>
                          ›
                        </button>
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan={canManage || canRemind ? "7" : "6"} className="tech-template-empty">
                        Không tìm thấy trang bị phù hợp
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {filteredEquipment.length > DEFAULT_EQUIPMENT_PER_PAGE && (
              <div className="tech-equipment-pagination">
                <button type="button" disabled={activeEquipmentPage === 1} onClick={() => setEquipmentPage(activeEquipmentPage - 1)}>
                  Trước
                </button>
                <span>Trang {activeEquipmentPage} / {totalEquipmentPages}</span>
                <button type="button" disabled={activeEquipmentPage === totalEquipmentPages} onClick={() => setEquipmentPage(activeEquipmentPage + 1)}>
                  Sau
                </button>
              </div>
            )}
          </>
        )}

        {selectedEquipment && (
          <>
            <div className="tech-level-heading selected-equipment-summary">
              <div>
                <span className="tech-equipment-code">{selectedEquipment.ma_trang_bi}</span>
                <h3>{selectedEquipment.ten_trang_bi}</h3>
                <p>{selectedEquipment.loai_trang_bi || "Chưa phân loại"} · {selectedEquipment.vi_tri_lap_dat || "Chưa có vị trí"}</p>
              </div>
              <div className="tech-level-actions">
                {canManage && getNextCycle(selectedEquipment.trang_bi_id) && (
                  <button type="button" className="primary-action" onClick={() => openCreatePhieu(selectedEquipment)}>
                    Thêm phiếu
                  </button>
                )}
                {canRemind && getNextCycle(selectedEquipment.trang_bi_id) && (
                  <button
                    type="button"
                    className="reminder-action"
                    disabled={remindingKey === `them-${selectedEquipment.trang_bi_id}`}
                    onClick={() => openReminderDialog({ action: "them", equipmentItem: selectedEquipment })}
                  >
                    {remindingKey === `them-${selectedEquipment.trang_bi_id}` ? "Đang gửi..." : "Nhắc thêm phiếu"}
                  </button>
                )}
              </div>
            </div>
            <div className="tech-equipment-table-wrap">
              <table className="tech-equipment-table tech-form-list-table">
                <thead>
                  <tr>
                    <th>Số phiếu</th>
                    <th>Chu kỳ</th>
                    <th>Tên phiếu</th>
                    <th>Ghi chú</th>
                    {(canManage || canRemind) && <th>Thao tác</th>}
                    <th aria-label="Xem"></th>
                  </tr>
                </thead>
                <tbody>
                  {selectedEquipmentForms.length > 0 ? selectedEquipmentForms.map((formItem) => (
                    <tr
                      key={formItem.phieu_id}
                      className="technology-form-row"
                      tabIndex="0"
                      onClick={() => loadFormDetail(formItem.phieu_id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          loadFormDetail(formItem.phieu_id);
                        }
                      }}
                    >
                      <td><strong>{formItem.so_phieu}</strong></td>
                      <td>{formItem.chu_ky}</td>
                      <td>{formItem.ten_phieu}</td>
                      <td>{formItem.ghi_chu || "-"}</td>
                      {(canManage || canRemind) && (
                        <td>
                          <div className="equipment-row-actions">
                            {canManage && (
                              <>
                                <button type="button" className="edit-action" onClick={(event) => { event.stopPropagation(); openEditPhieu(formItem); }}>Sửa</button>
                                <button type="button" className="danger-action" onClick={(event) => { event.stopPropagation(); handleDeletePhieu(formItem); }}>Xóa</button>
                              </>
                            )}
                            {canRemind && (
                              <button
                                type="button"
                                className="reminder-action"
                                disabled={remindingKey === `sua-${formItem.phieu_id}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openReminderDialog({ action: "sua", equipmentItem: selectedEquipment, formItem });
                                }}
                              >
                                {remindingKey === `sua-${formItem.phieu_id}` ? "Đang gửi..." : "Nhắc sửa"}
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                      <td className="hierarchy-open-cell">
                        <button type="button" onClick={(event) => { event.stopPropagation(); loadFormDetail(formItem.phieu_id); }} aria-label={`Xem phiếu ${formItem.so_phieu}`}>
                          ›
                        </button>
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan={canManage || canRemind ? "6" : "5"} className="tech-template-empty">
                        Trang bị này chưa có phiếu công nghệ
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      )}

      {canManage && showPhieuForm && (
        <div className="tech-template-card tech-template-form-page">
          <h3>{editingPhieuId ? "Sửa phiếu công nghệ" : "Thêm phiếu công nghệ"}</h3>
          <form className="tech-template-form" onSubmit={handleSavePhieu}>
            <label>
              Trang bị
              <select
                name="trang_bi_id"
                value={phieuForm.trang_bi_id}
                onChange={handlePhieuChange}
                required
                disabled={Boolean(editingPhieuId)}
              >
                <option value="">-- Chọn trang bị --</option>
                {equipment
                  .filter((item) => !selectedTauId || Number(item.tau_id) === Number(selectedTauId))
                  .map((item) => (
                  <option key={item.trang_bi_id} value={item.trang_bi_id}>
                    {item.ma_trang_bi} - {item.ten_trang_bi}
                  </option>
                  ))}
              </select>
            </label>

            <label>
              Chu kỳ
              <select name="chu_ky" value={phieuForm.chu_ky} onChange={handlePhieuChange}>
                {CYCLES.map((cycle) => (
                  <option key={cycle} value={cycle}>{cycle}</option>
                ))}
              </select>
            </label>

            <label>
              Số phiếu
              <input name="so_phieu" value={phieuForm.so_phieu} onChange={handlePhieuChange} placeholder="Ví dụ: 01" required />
            </label>

            <label>
              Tên phiếu
              <input name="ten_phieu" value={phieuForm.ten_phieu} onChange={handlePhieuChange} required />
            </label>

            <label className="form-wide">
              Ghi chú
              <input name="ghi_chu" value={phieuForm.ghi_chu} onChange={handlePhieuChange} placeholder="Ví dụ: Định vị vệ tinh KODEN 913" />
            </label>

            <div className="tech-template-actions form-wide">
              <button type="submit" className="primary-action">
                {editingPhieuId ? "Lưu phiếu" : "Thêm phiếu"}
              </button>
              <button type="button" className="secondary-action" onClick={resetPhieuForm}>Hủy</button>
            </div>
          </form>
        </div>
      )}

      {!showPhieuForm && selectedForm && (
        <div className="tech-template-card tech-template-detail-card">
          <div className="tech-template-table-wrap">
            <form onSubmit={handleSubmitDetail}>
              <table className="tech-template-table direct-entry-table">
                <thead>
                  <tr>
                    <th rowSpan="2">TT</th>
                    <th rowSpan="2">Nội dung công việc</th>
                    <th rowSpan="2">Số người</th>
                    <th rowSpan="2">Dự kiến thời gian (phút)</th>
                    <th colSpan="2">Bảo đảm</th>
                    <th rowSpan="2">TCKT</th>
                    <th rowSpan="2">Kết quả</th>
                    {canManage && <th rowSpan="2">Thao tác</th>}
                  </tr>
                  <tr>
                    <th>Phương tiện dụng cụ</th>
                    <th>Vật tư</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedForm.chi_tiet || []).length > 0 ? (
                    selectedForm.chi_tiet.map((item) => {
                      const legacyBaoDam = splitLegacyBaoDam(item.bao_dam);
                      return (
                        <tr key={item.mau_detail_id} className={item.is_nhom ? "group-row" : ""}>
                          <td>{item.stt}</td>
                          <td>{item.noi_dung_va_phuong_phap}</td>
                          <td>{item.du_tinh_so_nguoi || "-"}</td>
                          <td>{item.du_tinh_thoi_gian || "-"}</td>
                          <td>{item.phuong_tien_dung_cu || legacyBaoDam.phuong_tien_dung_cu || "-"}</td>
                          <td>{item.vat_tu || legacyBaoDam.vat_tu || "-"}</td>
                          <td>{item.tckt || "-"}</td>
                          <td>{item.ket_qua || "-"}</td>
                          {canManage && (
                            <td className="row-actions">
                              <button type="button" className="edit-action" onClick={() => handleEditDetail(item)}>Sửa</button>
                              <button type="button" className="danger-action" onClick={() => handleDeleteDetail(item)}>Xóa</button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={canManage ? "9" : "8"} className="tech-template-empty">
                        Chưa có nội dung công việc
                      </td>
                    </tr>
                  )}

                  {canManage && (
                    <tr className="entry-row">
                      <td>
                        <input name="stt" value={detailForm.stt} onChange={handleDetailChange} placeholder="I, 1..." required />
                        <label className="inline-check">
                          <input type="checkbox" name="is_nhom" checked={detailForm.is_nhom} onChange={handleDetailChange} />
                          Nhóm
                        </label>
                      </td>
                      <td>
                        <textarea name="noi_dung_va_phuong_phap" value={detailForm.noi_dung_va_phuong_phap} onChange={handleDetailChange} required />
                      </td>
                      <td>
                        <input
                          type="number"
                          name="du_tinh_so_nguoi"
                          value={detailForm.du_tinh_so_nguoi}
                          onChange={handleDetailChange}
                          min="1"
                          step="1"
                          inputMode="numeric"
                          required={!detailForm.is_nhom}
                          placeholder="01"
                        />
                      </td>
                      <td>
                        <input name="du_tinh_thoi_gian" value={detailForm.du_tinh_thoi_gian} onChange={handleDetailChange} placeholder="05" />
                      </td>
                      <td>
                        <textarea name="phuong_tien_dung_cu" value={detailForm.phuong_tien_dung_cu} onChange={handleDetailChange} />
                      </td>
                      <td>
                        <textarea name="vat_tu" value={detailForm.vat_tu} onChange={handleDetailChange} />
                      </td>
                      <td>
                        <textarea name="tckt" value={detailForm.tckt} onChange={handleDetailChange} />
                      </td>
                      <td>
                        <textarea name="ket_qua" value={detailForm.ket_qua} onChange={handleDetailChange} />
                      </td>
                      <td className="row-actions">
                        <button type="submit" className="primary-action">{editingDetailId ? "Lưu" : "Thêm"}</button>
                        <button type="button" className="secondary-action" onClick={resetDetailForm}>Hủy</button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </form>
          </div>
        </div>
      )}

      {reminderDialog && (
        <div
          className="reminder-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeReminderDialog();
          }}
        >
          <section
            className="reminder-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reminder-modal-title"
          >
            <div className="reminder-modal-header">
              <div className="reminder-modal-heading">
                <span className="reminder-modal-icon" aria-hidden="true">🔔</span>
                <div>
                  <span className="reminder-modal-eyebrow">Nhắc việc phiếu công nghệ</span>
                  <h3 id="reminder-modal-title">
                    {reminderDialog.action === "them"
                      ? "Đề nghị bổ sung phiếu"
                      : "Đề nghị rà soát, chỉnh sửa phiếu"}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                className="reminder-modal-close"
                onClick={closeReminderDialog}
                disabled={Boolean(remindingKey)}
                aria-label="Đóng"
              >
                ×
              </button>
            </div>

            <div className="reminder-modal-target">
              <span>Trang bị</span>
              <strong>
                {reminderDialog.equipmentItem.ma_trang_bi} - {reminderDialog.equipmentItem.ten_trang_bi}
              </strong>
              <small>
                {reminderDialog.equipmentItem.ten_nganh || reminderDialog.equipmentItem.loai_trang_bi || "Trang bị kỹ thuật"}
                {reminderDialog.equipmentItem.vi_tri_lap_dat
                  ? ` · ${reminderDialog.equipmentItem.vi_tri_lap_dat}`
                  : ""}
              </small>
              {reminderDialog.formItem && (
                <div className="reminder-form-chip">
                  Phiếu {reminderDialog.formItem.so_phieu} · Chu kỳ {reminderDialog.formItem.chu_ky}
                </div>
              )}
            </div>

            <form className="reminder-modal-form" onSubmit={sendReminder}>
              <label htmlFor="reminder-note">
                Nội dung nhắc nhở
                <span>Bắt buộc</span>
              </label>
              <textarea
                id="reminder-note"
                value={reminderDialog.note}
                onChange={(event) =>
                  setReminderDialog((current) => ({
                    ...current,
                    note: event.target.value
                  }))
                }
                placeholder={
                  reminderDialog.action === "them"
                    ? "Ví dụ: Đề nghị bổ sung phiếu chu kỳ tháng và hoàn thành trước ngày..."
                    : "Ví dụ: Đề nghị rà soát nội dung công việc, thời gian và vật tư bảo đảm..."
                }
                maxLength="1000"
                autoFocus
                required
              />
              <div className="reminder-modal-meta">
                <span>Thông báo sẽ gửi đến Trưởng ngành phụ trách.</span>
                <span>{reminderDialog.note.length}/1000</span>
              </div>

              {reminderError && (
                <div className="reminder-modal-error" role="alert">
                  <strong>Chưa gửi được nhắc nhở</strong>
                  <span>{reminderError}</span>
                </div>
              )}

              <div className="reminder-modal-actions">
                <button
                  type="button"
                  className="reminder-cancel-btn"
                  onClick={closeReminderDialog}
                  disabled={Boolean(remindingKey)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="reminder-submit-btn"
                  disabled={Boolean(remindingKey) || !reminderDialog.note.trim()}
                >
                  {remindingKey ? "Đang gửi..." : "Gửi nhắc nhở"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

    </div>
  );
}

export default PhieuCongNgheBaoQuan;
