import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import DangKyTinhNangKyChienThuat from "./DangKyTinhNangKyChienThuat";
import DangKyThamSoVaKetQua from "./DangKyThamSoVaKetQua";
import NhatKyMoMay from "./NhatKyMoMay";
import PhanCongTrangBi from "./PhanCongTrangBi";
import "./TrangBiKyThuat.css";

const equipmentFeatureTitles = {
  momay: "Đăng ký mở máy",
  baoduong: "Bảo dưỡng và kiểm sửa định kỳ",
  ketquasuachua: "Đăng ký kết quả sửa chữa"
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
  onBackToList
}) {
  const [trangBi, setTrangBi] = useState([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [assigningItem, setAssigningItem] = useState(null);
  const [selectedBranch, setSelectedBranch] = useState({
    type: "all",
    id: "all",
    level: "Tất cả",
    name: "Tất cả trang bị"
  });
  const [expandedNodes, setExpandedNodes] = useState(() => new Set(["all:all"]));
  const itemsPerPage = 5;

  const isTruongNganh = [
    "Trưởng ngành"
  ].includes(user?.ten_vai_tro);
  const isNhanVienKyThuat = [
    "Nhân viên kỹ thuật"
  ].includes(user?.ten_vai_tro);
  const canManage = isTruongNganh && user?.tau_id && user?.nganh_id;
  const canOpenTechnicalModule = isTruongNganh || isNhanVienKyThuat;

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

    const res = await axios.get("http://localhost:3000/api/trangbi");
    setTrangBi(enrichTrangBiWithTau(res.data, tauItems));
  }, [isNhanVienKyThuat, isTruongNganh, user]);

  useEffect(() => {
    loadTrangBi();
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

  const buildPayload = () => ({
    ...form,
    tau_id: user.tau_id,
    nganh_id: user.nganh_id,
    nguoi_phu_trach_id: user.user_id,
    nam_san_xuat: form.nam_san_xuat || null
  });

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!canManage) {
      alert("Tài khoản trưởng ngành cần có thông tin tàu và ngành.");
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

    onSelectTrangBi(item);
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
      item.tinh_trang?.toLowerCase().includes(keyword)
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
        />
      );
    }

    if (equipmentPage === "thongso") {
      return (
        <DangKyThamSoVaKetQua
          user={user}
          trangBi={selectedTrangBi}
        />
      );
    }

    if (equipmentPage === "momay") {
      return (
        <NhatKyMoMay
          user={user}
          trangBi={selectedTrangBi}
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
                value={form.nam_san_xuat}
                onChange={handleChange}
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
              {canManage && <th>Thao tác</th>}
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
                  <td>{item.tinh_trang || "-"}</td>
                  <td>{item.ghi_chu || "-"}</td>
                  {canManage && (
                    <td>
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
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={canManage ? "12" : "11"} className="empty-row">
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
