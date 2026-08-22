import { useEffect, useState } from "react";
import axios from "axios";

const API_URL = "http://localhost:3000/api";

const emptyKhoiMayForm = {
  ten_khoi: "",
  ma_so: "",
  don_vi_tinh: "",
  so_luong: "",
  so_may: "",
  nam_san_xuat: "",
  ghi_chu: ""
};

const emptyThongSoForm = {
  ten_tham_so: "",
  don_vi_do: "",
  gia_tri_theo_tinh_nang: "",
  ghi_chu: ""
};

const isPositiveInteger = (value) => {
  const normalized = String(value ?? "").trim();
  const parsed = Number(normalized);

  return /^\d+$/.test(normalized)
    && Number.isSafeInteger(parsed)
    && parsed > 0;
};

function buildUserParams(user) {
  return {
    user_id: user?.user_id
  };
}

function DangKyTinhNangKyChienThuat({ user, trangBi, section = "all" }) {
  const [khoiMay, setKhoiMay] = useState([]);
  const [thongSo, setThongSo] = useState([]);
  const [khoiMayForm, setKhoiMayForm] = useState(emptyKhoiMayForm);
  const [thongSoForm, setThongSoForm] = useState(emptyThongSoForm);
  const [editingKhoiMayId, setEditingKhoiMayId] = useState(null);
  const [editingThongSoId, setEditingThongSoId] = useState(null);
  const [loading, setLoading] = useState(false);
  const pageTitle = section === "khoimay"
    ? "ĐĂNG KÝ KHỐI MÁY"
    : section === "thongso"
      ? "ĐĂNG KÝ THAM SỐ KỸ - CHIẾN THUẬT CỦA MÁY"
      : "ĐĂNG KÝ TÍNH NĂNG KỸ - CHIẾN THUẬT CỦA MÁY";
  useEffect(() => {
    if (!trangBi?.trang_bi_id || !user?.user_id) return;
    loadData();
  }, [trangBi, user, section]);

  const loadData = async () => {
    setLoading(true);

    try {
      const params = buildUserParams(user);

      if (section !== "thongso") {
        const khoiMayRes = await axios.get(
          `${API_URL}/khoimay/trangbi/${trangBi.trang_bi_id}`,
          { params }
        );
        setKhoiMay(khoiMayRes.data);
      }

      if (section !== "khoimay") {
        const thongSoRes = await axios.get(
          `${API_URL}/thongsokythuat/trangbi/${trangBi.trang_bi_id}`,
          { params }
        );
        setThongSo(thongSoRes.data);
      }
    } catch (err) {
      alert(err.response?.data?.error || "Không thể tải dữ liệu kỹ - chiến thuật.");
    } finally {
      setLoading(false);
    }
  };

  const handleKhoiMayChange = (e) => {
    setKhoiMayForm({
      ...khoiMayForm,
      [e.target.name]: e.target.value
    });
  };

  const handleThongSoChange = (e) => {
    setThongSoForm({
      ...thongSoForm,
      [e.target.name]: e.target.value
    });
  };

  const handlePositiveIntegerChange = (e) => {
    const { name, value } = e.target;

    if (value === "" || /^\d+$/.test(value)) {
      setKhoiMayForm((current) => ({
        ...current,
        [name]: value
      }));
    }
  };

  const preventNonIntegerKeys = (e) => {
    if (["-", "+", "e", "E", ".", ","].includes(e.key)) {
      e.preventDefault();
    }
  };

  const resetKhoiMayForm = () => {
    setEditingKhoiMayId(null);
    setKhoiMayForm(emptyKhoiMayForm);
  };

  const resetThongSoForm = () => {
    setEditingThongSoId(null);
    setThongSoForm(emptyThongSoForm);
  };

  const submitKhoiMay = async (e) => {
    e.preventDefault();

    const quantity = String(khoiMayForm.so_luong ?? "").trim();
    const productionYear = String(khoiMayForm.nam_san_xuat ?? "").trim();

    if (quantity && !isPositiveInteger(quantity)) {
      alert("Số lượng phải là số nguyên lớn hơn 0.");
      return;
    }

    if (productionYear && !isPositiveInteger(productionYear)) {
      alert("Năm sản xuất phải là số nguyên lớn hơn 0.");
      return;
    }

    try {
      const payload = {
        ...khoiMayForm,
        user_id: user.user_id,
        trang_bi_id: trangBi.trang_bi_id,
        so_luong: quantity ? Number(quantity) : null,
        nam_san_xuat: productionYear ? Number(productionYear) : null
      };

      if (editingKhoiMayId) {
        await axios.put(`${API_URL}/khoimay/${editingKhoiMayId}`, payload);
        alert("Cập nhật khối máy thành công");
      } else {
        await axios.post(`${API_URL}/khoimay`, payload);
        alert("Thêm khối máy thành công");
      }

      resetKhoiMayForm();
      loadData();
    } catch (err) {
      alert(err.response?.data?.error || "Không thể lưu khối máy.");
    }
  };

  const submitThongSo = async (e) => {
    e.preventDefault();

    try {
      const payload = {
        ...thongSoForm,
        user_id: user.user_id,
        trang_bi_id: trangBi.trang_bi_id
      };

      if (editingThongSoId) {
        await axios.put(`${API_URL}/thongsokythuat/${editingThongSoId}`, payload);
        alert("Cập nhật thông số kỹ thuật thành công");
      } else {
        await axios.post(`${API_URL}/thongsokythuat`, payload);
        alert("Thêm thông số kỹ thuật thành công");
      }

      resetThongSoForm();
      loadData();
    } catch (err) {
      alert(err.response?.data?.error || "Không thể lưu thông số kỹ thuật.");
    }
  };

  const editKhoiMay = (item) => {
    setEditingKhoiMayId(item.khoi_may_id);
    setKhoiMayForm({
      ten_khoi: item.ten_khoi || "",
      ma_so: item.ma_so || "",
      don_vi_tinh: item.don_vi_tinh || "",
      so_luong: item.so_luong || "",
      so_may: item.so_may || "",
      nam_san_xuat: item.nam_san_xuat || "",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const editThongSo = (item) => {
    setEditingThongSoId(item.thong_so_id);
    setThongSoForm({
      ten_tham_so: item.ten_tham_so || "",
      don_vi_do: item.don_vi_do || "",
      gia_tri_theo_tinh_nang: item.gia_tri_theo_tinh_nang || "",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const deleteKhoiMay = async (id) => {
    if (!window.confirm("Bạn có chắc muốn xóa khối máy này không?")) return;

    try {
      await axios.delete(`${API_URL}/khoimay/${id}`, {
        data: buildUserParams(user)
      });
      resetKhoiMayForm();
      loadData();
      alert("Xóa khối máy thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể xóa khối máy.");
    }
  };

  const deleteThongSo = async (id) => {
    if (!window.confirm("Bạn có chắc muốn xóa thông số này không?")) return;

    try {
      await axios.delete(`${API_URL}/thongsokythuat/${id}`, {
        data: buildUserParams(user)
      });
      resetThongSoForm();
      loadData();
      alert("Xóa thông số kỹ thuật thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể xóa thông số kỹ thuật.");
    }
  };

  return (
    <div className="technical-registration">
      <div className="technical-heading">
        <div>
          <h3>{pageTitle}</h3>
          <p>{trangBi.ma_trang_bi} - {trangBi.ten_trang_bi}</p>
        </div>

        {loading && <span className="technical-loading">Đang tải...</span>}
      </div>

      {section !== "thongso" && (
      <section className="technical-section">
        <form className="technical-form" onSubmit={submitKhoiMay}>
          <div className="form-group">
            <label>Tên khối</label>
            <input
              name="ten_khoi"
              value={khoiMayForm.ten_khoi}
              onChange={handleKhoiMayChange}
              required
            />
          </div>

          <div className="form-group">
            <label>Mã số</label>
            <input name="ma_so" value={khoiMayForm.ma_so} onChange={handleKhoiMayChange} />
          </div>

          <div className="form-group">
            <label>Đơn vị tính</label>
            <input name="don_vi_tinh" value={khoiMayForm.don_vi_tinh} onChange={handleKhoiMayChange} />
          </div>

          <div className="form-group">
            <label>Số lượng</label>
            <input
              name="so_luong"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={khoiMayForm.so_luong}
              onChange={handlePositiveIntegerChange}
              onKeyDown={preventNonIntegerKeys}
            />
          </div>

          <div className="form-group">
            <label>Số máy</label>
            <input name="so_may" value={khoiMayForm.so_may} onChange={handleKhoiMayChange} />
          </div>

          <div className="form-group">
            <label>Năm sản xuất</label>
            <input
              name="nam_san_xuat"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={khoiMayForm.nam_san_xuat}
              onChange={handlePositiveIntegerChange}
              onKeyDown={preventNonIntegerKeys}
            />
          </div>

          <div className="form-group technical-note">
            <label>Ghi chú</label>
            <input name="ghi_chu" value={khoiMayForm.ghi_chu} onChange={handleKhoiMayChange} />
          </div>

          <div className="form-actions">
            <button type="submit" className="save-btn">
              {editingKhoiMayId ? "Lưu cập nhật" : "Thêm khối máy"}
            </button>
            <button type="button" className="cancel-btn" onClick={resetKhoiMayForm}>
              Hủy
            </button>
          </div>
        </form>

        <div className="technical-table">
          <table>
            <thead>
              <tr>
                <th>Tên khối</th>
                <th>Mã số</th>
                <th>Đơn vị</th>
                <th>Số lượng</th>
                <th>Số máy</th>
                <th>Năm SX</th>
                <th>Ghi chú</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {khoiMay.length > 0 ? (
                khoiMay.map((item) => (
                  <tr key={item.khoi_may_id}>
                    <td>{item.ten_khoi}</td>
                    <td>{item.ma_so || "-"}</td>
                    <td>{item.don_vi_tinh || "-"}</td>
                    <td>{item.so_luong || "-"}</td>
                    <td>{item.so_may || "-"}</td>
                    <td>{item.nam_san_xuat || "-"}</td>
                    <td>{item.ghi_chu || "-"}</td>
                    <td>
                      <button className="edit-btn" onClick={() => editKhoiMay(item)}>Sửa</button>
                      <button className="lock-btn" onClick={() => deleteKhoiMay(item.khoi_may_id)}>Xóa</button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="empty-row">Chưa có khối máy</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {section !== "khoimay" && (
      <section className="technical-section">
        <form className="technical-form" onSubmit={submitThongSo}>
          <div className="form-group">
            <label>Tên tham số</label>
            <input
              name="ten_tham_so"
              value={thongSoForm.ten_tham_so}
              onChange={handleThongSoChange}
              required
            />
          </div>

          <div className="form-group">
            <label>Đơn vị đo</label>
            <input name="don_vi_do" value={thongSoForm.don_vi_do} onChange={handleThongSoChange} />
          </div>

          <div className="form-group">
            <label>Giá trị theo tính năng</label>
            <input name="gia_tri_theo_tinh_nang" value={thongSoForm.gia_tri_theo_tinh_nang} onChange={handleThongSoChange} />
          </div>

          <div className="form-group technical-note">
            <label>Ghi chú</label>
            <input name="ghi_chu" value={thongSoForm.ghi_chu} onChange={handleThongSoChange} />
          </div>

          <div className="form-actions">
            <button type="submit" className="save-btn">
              {editingThongSoId ? "Lưu cập nhật" : "Thêm thông số"}
            </button>
            <button type="button" className="cancel-btn" onClick={resetThongSoForm}>
              Hủy
            </button>
          </div>
        </form>

        <div className="technical-table">
          <table>
            <thead>
              <tr>
                <th>Tên tham số</th>
                <th>Đơn vị đo</th>
                <th>Giá trị theo tính năng</th>
                <th>Ghi chú</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {thongSo.length > 0 ? (
                thongSo.map((item) => (
                  <tr key={item.thong_so_id}>
                    <td>{item.ten_tham_so}</td>
                    <td>{item.don_vi_do || "-"}</td>
                    <td>{item.gia_tri_theo_tinh_nang || "-"}</td>
                    <td>{item.ghi_chu || "-"}</td>
                    <td>
                      <button className="edit-btn" onClick={() => editThongSo(item)}>Sửa</button>
                      <button className="lock-btn" onClick={() => deleteThongSo(item.thong_so_id)}>Xóa</button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="empty-row">Chưa có thông số kỹ thuật</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      )}
    </div>
  );
}

export default DangKyTinhNangKyChienThuat;
