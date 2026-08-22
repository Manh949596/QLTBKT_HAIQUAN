import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import DangKyTinhNangKyChienThuat from "./DangKyTinhNangKyChienThuat";
import DangKyThamSoVaKetQua from "./DangKyThamSoVaKetQua";
import NhatKyMoMay from "./NhatKyMoMay";
import PhanCongTrangBi from "./PhanCongTrangBi";
import TrangBiBaoDuongSuaChua from "./TrangBiBaoDuongSuaChua";
import KetQuaSuaChuaTrangBi from "./KetQuaSuaChuaTrangBi";
import "./TrangBiKyThuat.css";

const equipmentFeatureTitles = {
  momay: "Đăng ký mở máy",
  baoduong: "Bảo dưỡng và kiểm sửa định kỳ",
  ketquasuachua: "Đăng ký kết quả sửa chữa"
};

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Ä‘/g, "d")
    .trim();

const isPositiveInteger = (value) => {
  const normalized = String(value ?? "").trim();
  return /^\d+$/.test(normalized) && Number(normalized) > 0;
};

function EquipmentFeaturePlaceholder({ title, trangBi }) {
  return (
    <div className="equipment-placeholder">
      <h3>{title}</h3>
      <p>
        {trangBi.ma_trang_bi} - {trangBi.ten_trang_bi}
      </p>
      <div className="notice-box">
        {"Chức năng này sẽ được triển khai theo dữ liệu riêng của trang bị."}
      </div>
    </div>
  );
}

function TrangBiKyThuat({
  user,
  selectedTrangBi,
  equipmentPage,
  onSelectTrangBi,
  onOpenPhieuCongNghe,
  onBackToList,
  pendingRepairRegistration,
  onCancelRepairRegistration,
  onRepairRegistrationCompleted
}) {
  const [trangBi, setTrangBi] = useState([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [assigningItem, setAssigningItem] = useState(null);
  const [repairRequestItem, setRepairRequestItem] = useState(null);
  const [loadingRepairTemplate, setLoadingRepairTemplate] = useState(false);
  const [repairForm, setRepairForm] = useState({
    tieu_de: "",
    dia_diem: "Cà Mau",
    tinh_trang_ky_thuat: "",
    noi_dung_kiem_tra: "Kiểm tra, sửa chữa các chi tiết hỏng",
    yeu_cau_sau_sua_chua: "Hoạt động bình thường",
    ghi_chu: ""
  });
  const [selectedBranch, setSelectedBranch] = useState({
    type: "all",
    id: "all",
    level: "Tất cả",
    name: "Tất cả trang bị"
  });
  const [expandedNodes, setExpandedNodes] = useState(() => new Set(["all:all"]));
  const itemsPerPage = 5;

  const role = normalizeRole(user?.ten_vai_tro);
  const isTruongNganh = role.includes("truong nganh");
  const isNhanVienKyThuat = role.includes("nhan vien ky thuat");
  const isThuyenTruong = role.includes("thuyen truong");
  const isReadOnlyViewer = isThuyenTruong;
  const canManage = isTruongNganh && user?.tau_id && user?.nganh_id;
  const canOpenTechnicalModule = isTruongNganh || isNhanVienKyThuat || isThuyenTruong;

  const [form, setForm] = useState({
    ma_trang_bi: "",
    ten_trang_bi: "",
    loai_trang_bi: "",
    vi_tri_lap_dat: "",
    nuoc_san_xuat: "",
    nam_san_xuat: "",
    tinh_trang: "",
    ghi_chu: ""
  });

  const enrichTrangBiWithTau = (items, tauItems) =>
    items.map((item) => {
      const matchedTau = tauItems.find(
        (tauItem) => String(tauItem.tau_id) === String(item.tau_id)
      );

      return {
        ...item,
        hai_doi_id: item.hai_doi_id || matchedTau?.hai_doi_id,
        ten_hai_doi: item.ten_hai_doi || matchedTau?.ten_hai_doi,
        ten_tau: item.ten_tau || matchedTau?.ten_tau,
        ky_hieu_tau: item.ky_hieu_tau || matchedTau?.ky_hieu_tau
      };
    });

  const loadTrangBi = useCallback(async () => {
    if (!user?.user_id) return;

    const tauRes = await axios.get("http://localhost:3000/api/tau");
    const tauItems = tauRes.data;

    if (isTruongNganh && user.nganh_id) {
      const res = await axios.get(
        `http://localhost:3000/api/trangbi/nganh/${user.nganh_id}`
      );
      setTrangBi(enrichTrangBiWithTau(res.data, tauItems));
      return;
    }

    if (isNhanVienKyThuat) {
      const res = await axios.get("http://localhost:3000/api/trangbi", {
        params: {
          user_id: user.user_id,
          ten_vai_tro: user.ten_vai_tro
        }
      });
      setTrangBi(enrichTrangBiWithTau(res.data, tauItems));
      return;
    }

    if (isThuyenTruong && user.tau_id) {
      const res = await axios.get("http://localhost:3000/api/trangbi", {
        params: {
          tau_id: user.tau_id,
          ten_vai_tro: user.ten_vai_tro
        }
      });
      setTrangBi(enrichTrangBiWithTau(res.data, tauItems));
      return;
    }

    const res = await axios.get("http://localhost:3000/api/trangbi");
    setTrangBi(enrichTrangBiWithTau(res.data, tauItems));
  }, [isNhanVienKyThuat, isThuyenTruong, isTruongNganh, user]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadTrangBi();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadTrangBi]);

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    setForm({
      ma_trang_bi: "",
      ten_trang_bi: "",
      loai_trang_bi: "",
      vi_tri_lap_dat: "",
      nuoc_san_xuat: "",
      nam_san_xuat: "",
      tinh_trang: "",
      ghi_chu: ""
    });
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const buildPayload = () => {
    const productionYear = String(form.nam_san_xuat ?? "").trim();

    return {
      ...form,
      tau_id: user.tau_id,
      nganh_id: user.nganh_id,
      nguoi_phu_trach_id: user.user_id,
      nam_san_xuat: productionYear ? Number(productionYear) : null
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!canManage) {
      alert("Tài khoản trưởng ngành cần có thông tin tàu và ngành.");
      return;
    }

    const productionYear = String(form.nam_san_xuat ?? "").trim();
    if (productionYear && !isPositiveInteger(productionYear)) {
      alert("Năm sản xuất phải là số nguyên lớn hơn 0.");
      return;
    }

    try {
      const payload = buildPayload();

      if (editingId) {
        await axios.put(`http://localhost:3000/api/trangbi/${editingId}`, payload);
        alert("Cập nhật trang bị kỹ thuật thành công");
      } else {
        await axios.post("http://localhost:3000/api/trangbi", payload);
        alert("Thêm trang bị kỹ thuật thành công");
      }

      resetForm();
      loadTrangBi();
      setCurrentPage(1);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.trang_bi_id);
    setShowForm(true);
    setForm({
      ma_trang_bi: item.ma_trang_bi || "",
      ten_trang_bi: item.ten_trang_bi || "",
      loai_trang_bi: item.loai_trang_bi || "",
      vi_tri_lap_dat: item.vi_tri_lap_dat || "",
      nuoc_san_xuat: item.nuoc_san_xuat || "",
      nam_san_xuat: item.nam_san_xuat || "",
      tinh_trang: item.tinh_trang || "",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Bạn có chắc muốn xóa trang bị này không?")) return;

    try {
      await axios.delete(`http://localhost:3000/api/trangbi/${id}`);
      loadTrangBi();
      setCurrentPage(1);
      alert("Xóa trang bị kỹ thuật thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể xóa trang bị này.");
    }
  };

  const handleSelectTrangBi = (item) => {
    if (!canOpenTechnicalModule) {
      alert("Chỉ trưởng ngành hoặc nhân viên kỹ thuật được phân công mới được đăng ký tính năng kỹ - chiến thuật.");
      return;
    }

    if (isTruongNganh && Number(user.nganh_id) !== Number(item.nganh_id)) {
      alert("Trưởng ngành chỉ được thao tác trên trang bị thuộc ngành của mình.");
      return;
    }

    if (isThuyenTruong && Number(user.tau_id) !== Number(item.tau_id)) {
      alert("Thuyền trưởng chỉ được xem trang bị thuộc tàu của mình.");
      return;
    }

    onSelectTrangBi(item);
  };

  const isBrokenEquipment = (item) =>
    normalizeRole(item?.tinh_trang).includes("hong");

  const hasActiveRepairRequest = (item) =>
    Boolean(item?.de_nghi_sua_chua_id) &&
    !["Đã phê duyệt", "Đã sửa chữa xong", "Từ chối"].includes(item?.trang_thai_de_nghi_sua_chua);

  const getRepairRequestStatusLabel = (item) => {
    if (!item?.trang_thai_de_nghi_sua_chua) return "";

    switch (item.trang_thai_de_nghi_sua_chua) {
      case "Đã gửi Thuyền trưởng":
        return "Chờ Thuyền trưởng phê duyệt";
      case "Đã gửi Admin":
        return "Chờ Admin kiểm tra";
      case "Đã gửi Hải đội":
        return "Chờ Hải đội phê duyệt";
      case "Đã gửi Lữ đoàn trưởng":
        return "Chờ Lữ đoàn trưởng phê duyệt";
      case "Đã phê duyệt":
        return "Đã phê duyệt sửa chữa";
      case "Đã sửa chữa xong":
        return "Đã sửa chữa xong";
      default:
        return item.trang_thai_de_nghi_sua_chua;
    }
  };

  const openRepairRequest = async (item) => {
    setRepairRequestItem(item);
    setLoadingRepairTemplate(true);

    try {
      const res = await axios.get(
        `http://localhost:3000/api/dennghisuachua/trangbi/${item.trang_bi_id}/mau`
      );
      const template = res.data;

      setRepairForm({
        tieu_de: template.tieu_de || `Đề nghị sửa chữa ${item.ma_trang_bi} - ${item.ten_trang_bi}`,
        dia_diem: "Cà Mau",
        tinh_trang_ky_thuat: template.tinh_trang_ky_thuat_de_nghi || "",
        noi_dung_kiem_tra: template.noi_dung_kiem_tra || "Kiểm tra, sửa chữa các chi tiết hỏng",
        yeu_cau_sau_sua_chua: template.yeu_cau_sau_sua_chua || "Hoạt động bình thường",
        ghi_chu: ""
      });
    } catch (err) {
      setRepairForm({
        tieu_de: `Đề nghị sửa chữa ${item.ma_trang_bi} - ${item.ten_trang_bi}`,
        dia_diem: "Cà Mau",
        tinh_trang_ky_thuat: item.tinh_trang || "",
        noi_dung_kiem_tra: "Kiểm tra, sửa chữa các chi tiết hỏng",
        yeu_cau_sau_sua_chua: "Hoạt động bình thường",
        ghi_chu: ""
      });
      alert(err.response?.data?.error || "Không thể tải mẫu đề nghị, hệ thống đã dùng thông tin mặc định.");
    } finally {
      setLoadingRepairTemplate(false);
    }
  };

  const closeRepairRequest = () => {
    setRepairRequestItem(null);
    setRepairForm({
      tieu_de: "",
      dia_diem: "Cà Mau",
      tinh_trang_ky_thuat: "",
      noi_dung_kiem_tra: "Kiểm tra, sửa chữa các chi tiết hỏng",
      yeu_cau_sau_sua_chua: "Hoạt động bình thường",
      ghi_chu: ""
    });
  };

  const handleRepairFormChange = (e) => {
    setRepairForm({
      ...repairForm,
      [e.target.name]: e.target.value
    });
  };

  const submitRepairRequest = async (e) => {
    e.preventDefault();

    if (!repairRequestItem) return;

    try {
      const res = await axios.post("http://localhost:3000/api/dennghisuachua", {
        ...repairForm,
        nguoi_de_nghi_id: user.user_id,
        trang_bi_id: repairRequestItem.trang_bi_id
      });

      alert(res.data.message || "Đã gửi đề nghị sửa chữa");
      closeRepairRequest();
      loadTrangBi();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const getTauDisplayName = (item, fallbackId = item?.tau_id) =>
    item?.ten_tau || (item?.ky_hieu_tau ? `Tàu ${item.ky_hieu_tau}` : `Tàu ${fallbackId}`);

  const sortByName = (items, field) =>
    [...items].sort((a, b) =>
      String(a[field] || "").localeCompare(String(b[field] || ""), "vi")
    );

  const filteredTrangBi = trangBi.filter((item) => {
    const keyword = search.toLowerCase().trim();

    return (
      item.ma_trang_bi?.toLowerCase().includes(keyword) ||
      item.ten_trang_bi?.toLowerCase().includes(keyword) ||
      item.loai_trang_bi?.toLowerCase().includes(keyword) ||
      item.vi_tri_lap_dat?.toLowerCase().includes(keyword) ||
      item.ten_hai_doi?.toLowerCase().includes(keyword) ||
      item.ten_tau?.toLowerCase().includes(keyword) ||
      item.ten_nganh?.toLowerCase().includes(keyword) ||
      item.tinh_trang?.toLowerCase().includes(keyword) ||
      item.trang_thai_de_nghi_sua_chua?.toLowerCase().includes(keyword)
    );
  });

  const getBranchKey = (type, id) => `${type}:${id}`;

  const isBranchSelected = (branch) =>
    selectedBranch.type === branch.type &&
    String(selectedBranch.id) === String(branch.id);

  const isNodeExpanded = (key) => expandedNodes.has(key);

  const toggleNode = (key) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);

      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }

      return next;
    });
  };

  const getEquipmentForBranch = (branch) =>
    filteredTrangBi.filter((item) => {
      if (branch.type === "all") return true;

      if (branch.type === "haiDoi") {
        return String(item.hai_doi_id || "unknown") === String(branch.id);
      }

      return String(item.tau_id || "unknown") === String(branch.id);
    });

  const getTotalEquipmentInBranch = (branch) =>
    getEquipmentForBranch(branch).length;

  const buildEquipmentTree = () => {
    const haiDoiMap = new Map();

    const ensureHaiDoi = (item) => {
      const id = String(item.hai_doi_id || "unknown");

      if (!haiDoiMap.has(id)) {
        haiDoiMap.set(id, {
          id,
          name: item.ten_hai_doi || "Chưa xác định hải đội",
          tau: new Map()
        });
      }

      return haiDoiMap.get(id);
    };

    const ensureTau = (haiDoiNode, item) => {
      const id = String(item.tau_id || "unknown");

      if (!haiDoiNode.tau.has(id)) {
        haiDoiNode.tau.set(id, {
          id,
          name: getTauDisplayName(item, id)
        });
      }

      return haiDoiNode.tau.get(id);
    };

    filteredTrangBi.forEach((item) => {
      const haiDoiNode = ensureHaiDoi(item);
      ensureTau(haiDoiNode, item);
    });

    return sortByName(Array.from(haiDoiMap.values()), "name");
  };

  const equipmentTree = buildEquipmentTree();
  const selectedEquipment = getEquipmentForBranch(selectedBranch);
  const totalPages = Math.ceil(selectedEquipment.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = selectedEquipment.slice(indexOfFirstItem, indexOfLastItem);

  const renderBranchHeader = ({ level, name, total, branch, nodeKey, hasChildren }) => (
    <div className={`equipment-tree-summary ${isBranchSelected(branch) ? "selected" : ""}`}>
      <button
        type="button"
        className="equipment-tree-toggle"
        disabled={!hasChildren}
        onClick={() => toggleNode(nodeKey)}
      >
        {hasChildren && isNodeExpanded(nodeKey) ? "▾" : "▸"}
      </button>

      <button
        type="button"
        className="equipment-tree-select"
        onClick={() => {
          setSelectedBranch({ ...branch, level, name });
          setCurrentPage(1);
        }}
      >
        <span className="equipment-tree-level">{level}</span>
        <span className="equipment-tree-name">{name}</span>
        <span className="equipment-tree-count">{total} trang bị</span>
      </button>
    </div>
  );

  const renderEquipmentContent = () => {
    if (equipmentPage === "khoimay") {
      return (
        <DangKyTinhNangKyChienThuat
          user={user}
          trangBi={selectedTrangBi}
          section="khoimay"
          readOnly={isReadOnlyViewer}
        />
      );
    }

    if (equipmentPage === "thongso") {
      return (
        <DangKyThamSoVaKetQua
          user={user}
          trangBi={selectedTrangBi}
          readOnly={isReadOnlyViewer}
        />
      );
    }

    if (equipmentPage === "momay") {
      return (
        <NhatKyMoMay
          user={user}
          trangBi={selectedTrangBi}
          readOnly={isReadOnlyViewer}
          onEquipmentChanged={loadTrangBi}
        />
      );
    }

    if (equipmentPage === "baoduong") {
      return (
        <TrangBiBaoDuongSuaChua
          user={user}
          trangBi={selectedTrangBi}
        />
      );
    }

    if (equipmentPage === "ketquasuachua") {
      return (
        <KetQuaSuaChuaTrangBi
          user={user}
          trangBi={selectedTrangBi}
          pendingRegistration={pendingRepairRegistration}
          onCancelRegistration={onCancelRepairRegistration}
          onRegistrationCompleted={onRepairRegistrationCompleted}
        />
      );
    }

    return (
      <EquipmentFeaturePlaceholder
        title={equipmentFeatureTitles[equipmentPage] || "Chức năng trang bị"}
        trangBi={selectedTrangBi}
      />
    );
  };

  return (
    <div className="trangbi-page">
      <div className={`page-header ${selectedTrangBi ? "equipment-selected-header" : ""}`}>
        <div>
          <h2>{"Trang bị kỹ thuật"}</h2>
          {selectedTrangBi && (
            <p>{`${selectedTrangBi.ma_trang_bi} - ${selectedTrangBi.ten_trang_bi}`}</p>
          )}
        </div>

        <div className="header-actions">
          {selectedTrangBi ? (
            <button
              className="equipment-back-btn header-back-btn"
              onClick={onBackToList}
            >
              {"Quay lại danh sách trang bị"}
            </button>
          ) : (
            <>
              <input
                className="search-input"
                type="text"
                placeholder={"Tìm mã, tên, loại, vị trí hoặc tình trạng..."}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
              />

              {canManage && (
                <button
                  className="add-btn"
                  onClick={() => {
                    resetForm();
                    setShowForm(true);
                  }}
                >
                  {"+ Thêm trang bị"}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {isTruongNganh && !canManage && (
        <div className="notice-box">
          Tài khoản trưởng ngành chưa có thông tin tàu hoặc ngành. Vui lòng đăng nhập lại sau khi tài khoản được gán đúng tàu, ngành.
        </div>
      )}

      {showForm && canManage && !selectedTrangBi && (
        <div className="form-box">
          <h3>
            {editingId
              ? "Cập nhật trang bị kỹ thuật"
              : "Thêm trang bị kỹ thuật mới"}
          </h3>

          <form className="trangbi-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Mã trang bị</label>
              <input
                name="ma_trang_bi"
                value={form.ma_trang_bi}
                onChange={handleChange}
                placeholder="Nhập mã trang bị"
                required
              />
            </div>

            <div className="form-group">
              <label>Tên trang bị</label>
              <input
                name="ten_trang_bi"
                value={form.ten_trang_bi}
                onChange={handleChange}
                placeholder="Nhập tên trang bị"
                required
              />
            </div>

            <div className="form-group">
              <label>Loại trang bị</label>
              <input
                name="loai_trang_bi"
                value={form.loai_trang_bi}
                onChange={handleChange}
                placeholder="Nhập loại trang bị"
              />
            </div>

            <div className="form-group">
              <label>Vị trí lắp đặt</label>
              <input
                name="vi_tri_lap_dat"
                value={form.vi_tri_lap_dat}
                onChange={handleChange}
                placeholder="Nhập vị trí lắp đặt"
              />
            </div>

            <div className="form-group">
              <label>Nước sản xuất</label>
              <input
                name="nuoc_san_xuat"
                value={form.nuoc_san_xuat}
                onChange={handleChange}
                placeholder="Nhập nước sản xuất"
              />
            </div>

            <div className="form-group">
              <label>Năm sản xuất</label>
              <input
                name="nam_san_xuat"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={form.nam_san_xuat}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === "" || /^\d+$/.test(value)) {
                    setForm((current) => ({
                      ...current,
                      nam_san_xuat: value
                    }));
                  }
                }}
                onKeyDown={(e) => {
                  if (["-", "+", "e", "E", ".", ","].includes(e.key)) {
                    e.preventDefault();
                  }
                }}
                placeholder="Nhập năm sản xuất"
              />
            </div>

            <div className="form-group">
              <label>Tình trạng</label>
              <select
                name="tinh_trang"
                value={form.tinh_trang}
                onChange={handleChange}
              >
                <option value="">-- Chọn tình trạng --</option>
                <option value="Tốt">Tốt</option>
                <option value="Bình thường">Bình thường</option>
                <option value="Cần bảo dưỡng">Cần bảo dưỡng</option>
                <option value="Hỏng">Hỏng</option>
                <option value="Chờ sửa chữa">Chờ sửa chữa</option>
                <option value="Đang sửa chữa">Đang sửa chữa</option>
              </select>
            </div>

            <div className="form-group trangbi-note">
              <label>Ghi chú</label>
              <input
                name="ghi_chu"
                value={form.ghi_chu}
                onChange={handleChange}
                placeholder="Nhập ghi chú"
              />
            </div>

            <div className="form-actions">
              <button type="submit" className="save-btn">
                {editingId ? "Lưu cập nhật" : "Lưu trang bị"}
              </button>

              <button type="button" className="cancel-btn" onClick={resetForm}>
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      {assigningItem && (
        <PhanCongTrangBi
          user={user}
          trangBi={assigningItem}
          onClose={() => setAssigningItem(null)}
        />
      )}

      {repairRequestItem && (
        <div className="repair-request-modal-backdrop">
          <div className="repair-request-modal">
            <div className="repair-request-modal-header">
              <div>
                <h3>Đề nghị sửa chữa tại đơn vị</h3>
                <p>
                  {repairRequestItem.ma_trang_bi} - {repairRequestItem.ten_trang_bi}
                </p>
              </div>
              <button type="button" className="cancel-btn" onClick={closeRepairRequest}>
                Đóng
              </button>
            </div>

            <form className="repair-request-form" onSubmit={submitRepairRequest}>
              <label>
                Tên đề nghị
                <input
                  name="tieu_de"
                  value={repairForm.tieu_de}
                  onChange={handleRepairFormChange}
                  required
                />
              </label>

              <label>
                Địa danh
                <input
                  name="dia_diem"
                  value={repairForm.dia_diem}
                  onChange={handleRepairFormChange}
                />
              </label>

              <label className="repair-request-wide">
                Tình trạng kỹ thuật
                <textarea
                  name="tinh_trang_ky_thuat"
                  value={repairForm.tinh_trang_ky_thuat}
                  onChange={handleRepairFormChange}
                  required
                />
              </label>

              <label className="repair-request-wide">
                Nội dung kiểm tra sửa chữa
                <textarea
                  name="noi_dung_kiem_tra"
                  value={repairForm.noi_dung_kiem_tra}
                  onChange={handleRepairFormChange}
                  required
                />
              </label>

              <label className="repair-request-wide">
                Yêu cầu đạt được sau sửa chữa
                <textarea
                  name="yeu_cau_sau_sua_chua"
                  value={repairForm.yeu_cau_sau_sua_chua}
                  onChange={handleRepairFormChange}
                  required
                />
              </label>

              <label className="repair-request-wide">
                Ghi chú
                <textarea
                  name="ghi_chu"
                  value={repairForm.ghi_chu}
                  onChange={handleRepairFormChange}
                />
              </label>

              <div className="form-actions repair-request-wide">
                <button type="submit" className="save-btn" disabled={loadingRepairTemplate}>
                  {loadingRepairTemplate ? "Đang tải mẫu..." : "Gửi Thuyền trưởng"}
                </button>
                <button type="button" className="cancel-btn" onClick={closeRepairRequest}>
                  Hủy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {!selectedTrangBi && (
        <div className="equipment-tree-box">
          {filteredTrangBi.length > 0 ? (
            <div className="equipment-org-tree">
              <div className="equipment-tree-node">
                {renderBranchHeader({
                  level: "Tất cả",
                  name: "Tất cả trang bị",
                  total: filteredTrangBi.length,
                  branch: { type: "all", id: "all" },
                  nodeKey: "all:all",
                  hasChildren: false
                })}
              </div>

              {equipmentTree.map((haiDoiNode) => {
                const haiDoiKey = getBranchKey("haiDoi", haiDoiNode.id);
                const tauNodes = sortByName(
                  Array.from(haiDoiNode.tau.values()),
                  "name"
                ).filter(
                  (tauNode) =>
                    getTotalEquipmentInBranch({
                      type: "tau",
                      id: tauNode.id
                    }) > 0
                );

                return (
                  <div className="equipment-tree-node equipment-tree-node-haidoi" key={haiDoiNode.id}>
                    {renderBranchHeader({
                      level: "Hải đội",
                      name: haiDoiNode.name,
                      total: getTotalEquipmentInBranch({
                        type: "haiDoi",
                        id: haiDoiNode.id
                      }),
                      branch: { type: "haiDoi", id: haiDoiNode.id },
                      nodeKey: haiDoiKey,
                      hasChildren: tauNodes.length > 0
                    })}

                    {isNodeExpanded(haiDoiKey) && (
                      <div className="equipment-tree-children">
                        {tauNodes.map((tauNode) => (
                          <div className="equipment-tree-node" key={tauNode.id}>
                            {renderBranchHeader({
                              level: "Tàu",
                              name: tauNode.name,
                              total: getTotalEquipmentInBranch({
                                type: "tau",
                                id: tauNode.id
                              }),
                              branch: { type: "tau", id: tauNode.id },
                              nodeKey: getBranchKey("tau", tauNode.id),
                              hasChildren: false
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-row">
              Không tìm thấy trang bị kỹ thuật phù hợp
            </div>
          )}
        </div>
      )}

      {!selectedTrangBi && (
      <div className="table-box">
        <div className="selected-equipment-header">
          <h3>{selectedBranch.name}</h3>
          <p>
            {selectedBranch.level} - {selectedEquipment.length} trang bị
          </p>
        </div>

        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Mã</th>
              <th>Tên trang bị</th>
              <th>Hải đội</th>
              <th>Tàu</th>
              <th>Loại</th>
              <th>Vị trí</th>
              <th>Nước SX</th>
              <th>Năm SX</th>
              <th>Tình trạng</th>
              <th>Ghi chú</th>
              <th>Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {currentItems.length > 0 ? (
              currentItems.map((item) => (
                <tr
                  key={item.trang_bi_id}
                  className={selectedTrangBi?.trang_bi_id === item.trang_bi_id ? "selected-row" : ""}
                  onClick={() => handleSelectTrangBi(item)}
                >
                  <td>{item.trang_bi_id}</td>
                  <td>{item.ma_trang_bi}</td>
                  <td>{item.ten_trang_bi}</td>
                  <td>{item.ten_hai_doi || "-"}</td>
                  <td>{getTauDisplayName(item)}</td>
                  <td>{item.loai_trang_bi || "-"}</td>
                  <td>{item.vi_tri_lap_dat || "-"}</td>
                  <td>{item.nuoc_san_xuat || "-"}</td>
                  <td>{item.nam_san_xuat || "-"}</td>
                  <td>
                    <span>{item.tinh_trang || "-"}</span>
                    {item.trang_thai_de_nghi_sua_chua && (
                      <span className={`equipment-repair-status ${hasActiveRepairRequest(item) ? "active" : ""}`}>
                        {getRepairRequestStatusLabel(item)}
                      </span>
                    )}
                  </td>
                  <td>{item.ghi_chu || "-"}</td>
                  <td>
                    <button
                      type="button"
                      className="technology-form-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPhieuCongNghe(item);
                      }}
                    >
                      Phiếu CN BQĐP - KSĐK
                    </button>

                    {canManage && (
                      <>
                        <button
                          className="assign-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAssigningItem(item);
                          }}
                        >
                          Phân công
                        </button>

                        <button
                          className="edit-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEdit(item);
                          }}
                        >
                          Sửa
                        </button>

                        <button
                          className="lock-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(item.trang_bi_id);
                          }}
                        >
                          Xóa
                        </button>

                        {isBrokenEquipment(item) && !hasActiveRepairRequest(item) && (
                          <button
                            className="repair-request-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              openRepairRequest(item);
                            }}
                          >
                            Đề nghị sửa chữa
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="12" className="empty-row">
                  Không tìm thấy trang bị kỹ thuật phù hợp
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
      )}

      {selectedTrangBi && (
        <div className="equipment-detail-shell">
          <div className="equipment-detail-content">
            {renderEquipmentContent()}
          </div>
        </div>
      )}
    </div>
  );
}

export default TrangBiKyThuat;
