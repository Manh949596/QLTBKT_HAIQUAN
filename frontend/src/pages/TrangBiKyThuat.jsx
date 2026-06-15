import { useEffect, useState } from "react";
import axios from "axios";
import DangKyTinhNangKyChienThuat from "./DangKyTinhNangKyChienThuat";
import DangKyKetQuaDoThongSo from "./DangKyKetQuaDoThongSo";
import PhanCongTrangBi from "./PhanCongTrangBi";
import "./TrangBiKyThuat.css";

const equipmentFeatureTitles = {
  momay: "\u0110\u0103ng k\u00fd m\u1edf m\u00e1y",
  ketqua: "\u0110\u0103ng k\u00fd k\u1ebft qu\u1ea3",
  baoduong: "B\u1ea3o d\u01b0\u1ee1ng v\u00e0 ki\u1ec3m s\u1eeda \u0111\u1ecbnh k\u1ef3",
  ketquasuachua: "\u0110\u0103ng k\u00fd k\u1ebft qu\u1ea3 s\u1eeda ch\u1eefa"
};

function EquipmentFeaturePlaceholder({ title, trangBi }) {
  return (
    <div className="equipment-placeholder">
      <h3>{title}</h3>
      <p>
        {trangBi.ma_trang_bi} - {trangBi.ten_trang_bi}
      </p>
      <div className="notice-box">
        {"Ch\u1ee9c n\u0103ng n\u00e0y s\u1ebd \u0111\u01b0\u1ee3c tri\u1ec3n khai theo d\u1eef li\u1ec7u ri\u00eang c\u1ee7a trang b\u1ecb."}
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
  const itemsPerPage = 5;

  const isTruongNganh = [
    "Tr\u01b0\u1edfng ng\u00e0nh",
    "TrÆ°á»Ÿng ngÃ nh",
    "TrÃ†Â°Ã¡Â»Å¸ng ngÃƒÂ nh"
  ].includes(user?.ten_vai_tro);
  const isNhanVienKyThuat = [
    "Nh\u00e2n vi\u00ean k\u1ef9 thu\u1eadt",
    "NhÃ¢n viÃªn ká»¹ thuáº­t",
    "NhÃƒÂ¢n viÃƒÂªn kÃ¡Â»Â¹ thuÃ¡ÂºÂ­t"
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

  useEffect(() => {
    loadTrangBi();
  }, [user]);

  const loadTrangBi = async () => {
    if (!user?.user_id) return;

    if (isTruongNganh && user.nganh_id) {
      const res = await axios.get(
        `http://localhost:3000/api/trangbi/nganh/${user.nganh_id}`
      );
      setTrangBi(res.data);
      return;
    }

    if (isNhanVienKyThuat) {
      const res = await axios.get("http://localhost:3000/api/trangbi", {
        params: {
          user_id: user.user_id,
          ten_vai_tro: user.ten_vai_tro
        }
      });
      setTrangBi(res.data);
      return;
    }

    const res = await axios.get("http://localhost:3000/api/trangbi");
    setTrangBi(res.data);
  };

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

  const filteredTrangBi = trangBi.filter((item) => {
    const keyword = search.toLowerCase().trim();

    return (
      item.ma_trang_bi?.toLowerCase().includes(keyword) ||
      item.ten_trang_bi?.toLowerCase().includes(keyword) ||
      item.loai_trang_bi?.toLowerCase().includes(keyword) ||
      item.vi_tri_lap_dat?.toLowerCase().includes(keyword) ||
      item.tinh_trang?.toLowerCase().includes(keyword)
    );
  });

  const totalPages = Math.ceil(filteredTrangBi.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredTrangBi.slice(indexOfFirstItem, indexOfLastItem);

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
        <DangKyTinhNangKyChienThuat
          user={user}
          trangBi={selectedTrangBi}
          section="thongso"
        />
      );
    }

    if (equipmentPage === "ketqua") {
      return (
        <DangKyKetQuaDoThongSo
          user={user}
          trangBi={selectedTrangBi}
        />
      );
    }

    return (
      <EquipmentFeaturePlaceholder
        title={equipmentFeatureTitles[equipmentPage] || "Ch\u1ee9c n\u0103ng trang b\u1ecb"}
        trangBi={selectedTrangBi}
      />
    );
  };

  return (
    <div className="trangbi-page">
      <div className="page-header">
        <div>
          <h2>{"Trang b\u1ecb k\u1ef9 thu\u1eadt"}</h2>
          <p>
            {selectedTrangBi
              ? `${selectedTrangBi.ma_trang_bi} - ${selectedTrangBi.ten_trang_bi}`
              : isNhanVienKyThuat
                ? "Danh s\u00e1ch trang b\u1ecb \u0111\u01b0\u1ee3c ph\u00e2n c\u00f4ng cho nh\u00e2n vi\u00ean k\u1ef9 thu\u1eadt."
                : "Qu\u1ea3n l\u00fd trang b\u1ecb k\u1ef9 thu\u1eadt thu\u1ed9c ng\u00e0nh c\u1ee7a tr\u01b0\u1edfng ng\u00e0nh."}
          </p>
        </div>

        <div className="header-actions">
          {selectedTrangBi ? (
            <button
              className="equipment-back-btn header-back-btn"
              onClick={onBackToList}
            >
              {"Quay l\u1ea1i danh s\u00e1ch trang b\u1ecb"}
            </button>
          ) : (
            <>
              <input
                className="search-input"
                type="text"
                placeholder={"T\u00ecm m\u00e3, t\u00ean, lo\u1ea1i, v\u1ecb tr\u00ed ho\u1eb7c t\u00ecnh tr\u1ea1ng..."}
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
                  {"+ Th\u00eam trang b\u1ecb"}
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

      {canManage && !selectedTrangBi && (
        <div className="scope-box">
          <span>Tàu: {user.ten_tau || user.tau_id}</span>
          <span>Ngành: {user.ten_nganh || user.nganh_id}</span>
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
      <div className="table-box">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Mã</th>
              <th>Tên trang bị</th>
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
                <td colSpan={canManage ? "10" : "9"} className="empty-row">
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
