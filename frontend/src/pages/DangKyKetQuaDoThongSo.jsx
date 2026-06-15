import { useEffect, useState } from "react";
import axios from "axios";

const API_URL = "http://localhost:3000/api";

const emptyForm = {
  thong_so_id: "",
  ngay_do: "",
  gia_tri_do: "",
  ghi_chu: ""
};

function formatDate(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function DangKyKetQuaDoThongSo({ user, trangBi }) {
  const [thongSo, setThongSo] = useState([]);
  const [ketQua, setKetQua] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user?.user_id || !trangBi?.trang_bi_id) return;
    loadData();
  }, [user, trangBi]);

  const loadData = async () => {
    setLoading(true);

    try {
      const params = { user_id: user.user_id };
      const [thongSoRes, ketQuaRes] = await Promise.all([
        axios.get(`${API_URL}/thongsokythuat/trangbi/${trangBi.trang_bi_id}`, { params }),
        axios.get(`${API_URL}/landothongso/trangbi/${trangBi.trang_bi_id}`, { params })
      ]);

      setThongSo(thongSoRes.data);
      setKetQua(ketQuaRes.data);
    } catch (err) {
      alert(err.response?.data?.error || "Không thể tải kết quả đo thông số.");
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

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const payload = {
        ...form,
        user_id: user.user_id
      };

      if (editingId) {
        await axios.put(`${API_URL}/landothongso/${editingId}`, payload);
        alert("Cập nhật kết quả đo thành công");
      } else {
        await axios.post(`${API_URL}/landothongso`, payload);
        alert("Thêm kết quả đo thành công");
      }

      resetForm();
      loadData();
    } catch (err) {
      alert(err.response?.data?.error || "Không thể lưu kết quả đo.");
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.measure_id);
    setForm({
      thong_so_id: String(item.thong_so_id || ""),
      ngay_do: formatDate(item.ngay_do),
      gia_tri_do: item.gia_tri_do || "",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Bạn có chắc muốn xóa kết quả đo này không?")) return;

    try {
      await axios.delete(`${API_URL}/landothongso/${id}`, {
        data: { user_id: user.user_id }
      });
      resetForm();
      loadData();
      alert("Xóa kết quả đo thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể xóa kết quả đo.");
    }
  };

  return (
    <div className="technical-registration">
      <div className="technical-heading">
        <div>
          <h3>ĐĂNG KÝ KẾT QUẢ</h3>
          <p>{trangBi.ma_trang_bi} - {trangBi.ten_trang_bi}</p>
        </div>

        {loading && <span className="technical-loading">Đang tải...</span>}
      </div>

      <section className="technical-section">
        <div className="technical-section-title">
          <h4>Kết quả đo thực tế theo thông số kỹ - chiến thuật</h4>
        </div>

        <form className="technical-form result-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Thông số</label>
            <select
              name="thong_so_id"
              value={form.thong_so_id}
              onChange={handleChange}
              required
            >
              <option value="">-- Chọn thông số --</option>
              {thongSo.map((item) => (
                <option key={item.thong_so_id} value={item.thong_so_id}>
                  {item.ten_tham_so}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Ngày đo</label>
            <input
              name="ngay_do"
              type="date"
              value={form.ngay_do}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label>Giá trị đo</label>
            <input
              name="gia_tri_do"
              value={form.gia_tri_do}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group technical-note">
            <label>Ghi chú</label>
            <input
              name="ghi_chu"
              value={form.ghi_chu}
              onChange={handleChange}
            />
          </div>

          <div className="form-actions">
            <button type="submit" className="save-btn">
              {editingId ? "Lưu cập nhật" : "Thêm kết quả"}
            </button>

            <button type="button" className="cancel-btn" onClick={resetForm}>
              Hủy
            </button>
          </div>
        </form>

        <div className="technical-table">
          <table>
            <thead>
              <tr>
                <th>TT</th>
                <th>Tham số</th>
                <th>Đơn vị đo</th>
                <th>Giá trị theo tính năng</th>
                <th>Ngày đo</th>
                <th>Giá trị đo</th>
                <th>Người đo</th>
                <th>Ghi chú</th>
                <th>Thao tác</th>
              </tr>
            </thead>

            <tbody>
              {ketQua.length > 0 ? (
                ketQua.map((item, index) => (
                  <tr key={item.measure_id}>
                    <td>{index + 1}</td>
                    <td>{item.ten_tham_so}</td>
                    <td>{item.don_vi_do || "-"}</td>
                    <td>{item.gia_tri_theo_tinh_nang || "-"}</td>
                    <td>{formatDate(item.ngay_do)}</td>
                    <td>{item.gia_tri_do}</td>
                    <td>{item.nguoi_do || item.nguoi_do_id}</td>
                    <td>{item.ghi_chu || "-"}</td>
                    <td>
                      <button className="edit-btn" onClick={() => handleEdit(item)}>Sửa</button>
                      <button className="lock-btn" onClick={() => handleDelete(item.measure_id)}>Xóa</button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" className="empty-row">Chưa có kết quả đo thực tế</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default DangKyKetQuaDoThongSo;
