import { useEffect, useState } from "react";
import axios from "axios";

function PhanCongTrangBi({ user, trangBi, onClose }) {
  const [nhanVien, setNhanVien] = useState([]);
  const [phanCong, setPhanCong] = useState([]);
  const [nhanVienError, setNhanVienError] = useState("");
  const [form, setForm] = useState({
    nhan_vien_id: "",
    nhiem_vu: ""
  });

  useEffect(() => {
    let active = true;

    const loadInitialData = async () => {
      if (user?.nganh_id) {
        try {
          const employeeResponse = await axios.get(
            `http://localhost:3000/api/phancong/nhanvien/nganh/${user.nganh_id}`
          );
          if (active) {
            setNhanVien(Array.isArray(employeeResponse.data) ? employeeResponse.data : []);
            setNhanVienError("");
          }
        } catch (err) {
          if (active) {
            setNhanVien([]);
            setNhanVienError(
              err.response?.data?.error || "Không tải được danh sách nhân viên kỹ thuật."
            );
          }
        }
      }

      if (trangBi?.trang_bi_id) {
        const assignmentResponse = await axios.get(
          `http://localhost:3000/api/phancong/trangbi/${trangBi.trang_bi_id}`
        );
        if (active) setPhanCong(assignmentResponse.data);
      }
    };

    const timer = window.setTimeout(loadInitialData, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [user?.nganh_id, trangBi?.trang_bi_id]);

  const loadPhanCong = async () => {
    if (!trangBi?.trang_bi_id) return;

    const res = await axios.get(
      `http://localhost:3000/api/phancong/trangbi/${trangBi.trang_bi_id}`
    );
    setPhanCong(res.data);
  };

  const resetForm = () => {
    setForm({
      nhan_vien_id: "",
      nhiem_vu: ""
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

    try {
      await axios.post("http://localhost:3000/api/phancong", {
        trang_bi_id: trangBi.trang_bi_id,
        nhan_vien_id: form.nhan_vien_id,
        nguoi_phan_cong_id: user.user_id,
        nhiem_vu: form.nhiem_vu
      });

      alert("Phân công trang bị thành công");
      resetForm();
      loadPhanCong();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Bạn có chắc muốn xóa phân công này không?")) return;

    try {
      await axios.delete(`http://localhost:3000/api/phancong/${id}`);
      loadPhanCong();
      alert("Xóa phân công thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể xóa phân công này.");
    }
  };

  return (
    <div className="assignment-panel">
      <div className="assignment-header">
        <div>
          <h3>Phân công trang bị: {trangBi.ten_trang_bi}</h3>
          <p>
            Mã {trangBi.ma_trang_bi} - {trangBi.vi_tri_lap_dat || "Chưa có vị trí"}
          </p>
        </div>

        <button className="cancel-btn" onClick={onClose}>
          Đóng
        </button>
      </div>

      <form className="assignment-form" onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Nhân viên kỹ thuật</label>
          <select
            name="nhan_vien_id"
            value={form.nhan_vien_id}
            onChange={handleChange}
            required
          >
            <option value="">
              {nhanVien.length > 0
                ? "-- Chọn nhân viên kỹ thuật --"
                : "-- Ngành chưa có nhân viên kỹ thuật --"}
            </option>
            {nhanVien.map((item) => (
              <option key={item.user_id} value={item.user_id}>
                {item.ho_ten} - {item.ten_vai_tro || "Nhân viên kỹ thuật"}
              </option>
            ))}
          </select>
          <small className={nhanVienError ? "assignment-employee-error" : "assignment-employee-count"}>
            {nhanVienError || `${nhanVien.length} nhân viên kỹ thuật thuộc ngành này`}
          </small>
        </div>

        <div className="form-group assignment-task">
          <label>Nhiệm vụ</label>
          <input
            name="nhiem_vu"
            value={form.nhiem_vu}
            onChange={handleChange}
            placeholder="Nhập nhiệm vụ được giao"
          />
        </div>

        <div className="form-actions">
          <button type="submit" className="save-btn">
            Lưu phân công
          </button>
        </div>
      </form>

      <div className="assignment-list">
        <table>
          <thead>
            <tr>
              <th>Nhân viên</th>
              <th>Nhiệm vụ</th>
              <th>Người phân công</th>
              <th>Ngày phân công</th>
              <th>Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {phanCong.length > 0 ? (
              phanCong.map((item) => (
                <tr key={item.phan_cong_id}>
                  <td>{item.ten_nhan_vien}</td>
                  <td>{item.nhiem_vu || "-"}</td>
                  <td>{item.nguoi_phan_cong || "-"}</td>
                  <td>
                    {item.ngay_phan_cong
                      ? new Date(item.ngay_phan_cong).toLocaleDateString("vi-VN")
                      : "-"}
                  </td>
                  <td>
                    <button
                      className="lock-btn"
                      onClick={() => handleDelete(item.phan_cong_id)}
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="5" className="empty-row">
                  Chưa có nhân viên được phân công
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default PhanCongTrangBi;
