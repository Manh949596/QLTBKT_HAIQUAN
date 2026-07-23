import { useEffect, useState } from "react";
import axios from "axios";
import "./NhatKyMoMay.css";

const API_URL = "http://localhost:3000/api";
const ITEMS_PER_PAGE = 5;

const emptyForm = {
  ngay_mo_may: "",
  ly_do_mo_may: "",
  che_do_lam_viec: "",
  so_gio_hoat_dong: "",
  tinh_trang_ky_thuat: "",
  hong_hoc_phat_hien: "",
  ghi_chu: ""
};

function getLocalDate() {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function formatDateInput(value) {
  if (!value) return "";
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value).slice(0, 10);
  }

  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function formatDateVN(value) {
  if (!value) return "-";
  const dateValue = formatDateInput(value);
  const dateParts = dateValue.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (dateParts) {
    const [, year, month, day] = dateParts;
    return `${day}/${month}/${year}`;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function NhatKyMoMay({ user, trangBi, readOnly = false, onEquipmentChanged }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({
    ...emptyForm,
    ngay_mo_may: getLocalDate()
  });
  const [filters, setFilters] = useState({
    keyword: "",
    ngay_mo_may: ""
  });
  const [editingId, setEditingId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(false);

  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE) || 1;

  useEffect(() => {
    if (!user?.user_id || !trangBi?.trang_bi_id) return;
    loadData();
  }, [user, trangBi, currentPage, filters]);

  const loadData = async () => {
    setLoading(true);

    try {
      const res = await axios.get(
        `${API_URL}/nhatkymomay/trangbi/${trangBi.trang_bi_id}`,
        {
          params: {
            user_id: user.user_id,
            keyword: filters.keyword,
            ngay_mo_may: filters.ngay_mo_may,
            page: currentPage,
            limit: ITEMS_PER_PAGE
          }
        }
      );

      setItems(res.data.data || []);
      setTotalItems(res.data.total || 0);
    } catch (err) {
      alert(err.response?.data?.error || "Không thể tải nhật ký mở máy.");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const handleFilterChange = (e) => {
    setFilters({
      ...filters,
      [e.target.name]: e.target.value
    });
    setCurrentPage(1);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      ngay_mo_may: getLocalDate()
    });
  };

  const resetFilters = () => {
    setFilters({
      keyword: "",
      ngay_mo_may: ""
    });
    setCurrentPage(1);
  };

  const submitForm = async (e) => {
    e.preventDefault();

    if (readOnly) return;

    try {
      const payload = {
        ...form,
        user_id: user.user_id,
        trang_bi_id: trangBi.trang_bi_id,
        so_gio_hoat_dong: form.so_gio_hoat_dong || null
      };

      if (editingId) {
        await axios.put(`${API_URL}/nhatkymomay/${editingId}`, payload);
        alert("Cập nhật nhật ký mở máy thành công");
      } else {
        await axios.post(`${API_URL}/nhatkymomay`, payload);
        alert("Thêm nhật ký mở máy thành công");
      }

      resetForm();
      await loadData();
      await onEquipmentChanged?.();
    } catch (err) {
      alert(err.response?.data?.error || "Không thể lưu nhật ký mở máy.");
    }
  };

  const editItem = (item) => {
    if (readOnly) return;

    setEditingId(item.operation_id);
    setForm({
      ngay_mo_may: formatDateInput(item.ngay_mo_may),
      ly_do_mo_may: item.ly_do_mo_may || "",
      che_do_lam_viec: item.che_do_lam_viec || "",
      so_gio_hoat_dong: item.so_gio_hoat_dong ?? "",
      tinh_trang_ky_thuat: item.tinh_trang_ky_thuat || "",
      hong_hoc_phat_hien: item.hong_hoc_phat_hien || "",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const deleteItem = async (id) => {
    if (readOnly) return;

    if (!window.confirm("Bạn có chắc muốn xóa nhật ký mở máy này không?")) return;

    try {
      await axios.delete(`${API_URL}/nhatkymomay/${id}`, {
        data: { user_id: user.user_id }
      });

      resetForm();
      loadData();
      alert("Xóa nhật ký mở máy thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể xóa nhật ký mở máy.");
    }
  };

  return (
    <div className="machine-operation-page">
      <div className="technical-heading">
        <div>
          <h3>{"ĐĂNG KÝ MỞ MÁY"}</h3>
          <p>{trangBi.ma_trang_bi} - {trangBi.ten_trang_bi}</p>
        </div>

        {loading && <span className="technical-loading">{"Đang tải..."}</span>}
      </div>

      {!readOnly && (
      <section className="technical-section machine-operation-section">
        <div className="technical-section-title">
          <h4>{"ĐĂNG KÝ MỞ MÁY"}</h4>
        </div>

        <form className="machine-operation-form" onSubmit={submitForm}>
          <div className="form-group">
            <label>{"Ngày tháng năm"}</label>
            <input
              name="ngay_mo_may"
              type="date"
              value={form.ngay_mo_may}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label>{"Lý do mở máy"}</label>
            <input
              name="ly_do_mo_may"
              value={form.ly_do_mo_may}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label>{"Chế độ làm việc"}</label>
            <input
              name="che_do_lam_viec"
              value={form.che_do_lam_viec}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label>{"Số giờ hoạt động"}</label>
            <input
              name="so_gio_hoat_dong"
              type="number"
              step="0.01"
              min="0"
              value={form.so_gio_hoat_dong}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label>{"Tình trạng kỹ thuật"}</label>
            <input
              name="tinh_trang_ky_thuat"
              value={form.tinh_trang_ky_thuat}
              onChange={handleChange}
            />
          </div>

          <div className="form-group machine-operation-wide">
            <label>{"Hỏng hóc phát hiện"}</label>
            <input
              name="hong_hoc_phat_hien"
              value={form.hong_hoc_phat_hien}
              onChange={handleChange}
            />
          </div>

          <div className="form-group machine-operation-wide">
            <label>{"Ghi chú"}</label>
            <input
              name="ghi_chu"
              value={form.ghi_chu}
              onChange={handleChange}
            />
          </div>

          <div className="form-actions">
            <button type="submit" className="save-btn">
              {editingId ? "Lưu cập nhật" : "Thêm nhật ký"}
            </button>
            <button type="button" className="cancel-btn" onClick={resetForm}>
              {"Hủy"}
            </button>
          </div>
        </form>
      </section>
      )}

      <section className="technical-section machine-operation-section">
        <div className="machine-operation-toolbar">
          <div>
            <h4>{"Lịch sử mở máy theo trang bị"}</h4>
            <p>{trangBi.ma_trang_bi} - {trangBi.ten_trang_bi}</p>
          </div>

          <div className="machine-operation-filters">
            <input
              name="keyword"
              value={filters.keyword}
              onChange={handleFilterChange}
              placeholder="Tìm theo mã hoặc tên trang bị"
            />
            <input
              name="ngay_mo_may"
              type="date"
              value={filters.ngay_mo_may}
              onChange={handleFilterChange}
            />
            <button type="button" className="cancel-btn" onClick={resetFilters}>
              {"Xóa lọc"}
            </button>
          </div>
        </div>

        <div className="technical-table machine-operation-table">
          <table>
            <thead>
              <tr>
                <th>{"Ngày tháng năm"}</th>
                <th>{"Lý do mở máy"}</th>
                <th>{"Chế độ làm việc"}</th>
                <th>{"Số giờ hoạt động"}</th>
                <th>{"TÌNH TRẠNG KỸ THUẬT"}</th>
                <th>{"Hỏng hóc được phát hiện"}</th>
                <th>{"Người thực hiện"}</th>
                <th>{"Ghi chú"}</th>
                {!readOnly && <th>{"Thao tác"}</th>}
              </tr>
            </thead>

            <tbody>
              {items.length > 0 ? (
                items.map((item) => (
                  <tr key={item.operation_id}>
                    <td>{formatDateVN(item.ngay_mo_may)}</td>
                    <td>{item.ly_do_mo_may || "-"}</td>
                    <td>{item.che_do_lam_viec || "-"}</td>
                    <td>{item.so_gio_hoat_dong ?? "-"}</td>
                    <td>{item.tinh_trang_ky_thuat || "-"}</td>
                    <td>{item.hong_hoc_phat_hien || "-"}</td>
                    <td>{item.nguoi_thuc_hien || item.nguoi_thuc_hien_id}</td>
                    <td>{item.ghi_chu || "-"}</td>
                    {!readOnly && (
                      <td>
                        <button className="edit-btn" onClick={() => editItem(item)}>{"Sửa"}</button>
                        <button className="lock-btn" onClick={() => deleteItem(item.operation_id)}>{"Xóa"}</button>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={readOnly ? "8" : "9"} className="empty-row">
                    {"Chưa có nhật ký mở máy phù hợp"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <button
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(currentPage - 1)}
          >
            {"Trước"}
          </button>

          <span>Trang {currentPage} / {totalPages}</span>

          <button
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage(currentPage + 1)}
          >
            {"Sau"}
          </button>
        </div>
      </section>
    </div>
  );
}

export default NhatKyMoMay;
