import { useEffect, useRef, useState } from "react";
import axios from "axios";
import "./KeHoachChiTiet.css";

const EMPTY_FORM = {
  noi_dung_cong_viec: "",
  thanh_phan_tham_gia: "",
  nguoi_phu_trach_id: "",
  so_gio: "",
  thu_2: "",
  thu_3: "",
  thu_4: "",
  thu_5: "",
  thu_6: "",
  thu_7: "",
  dia_diem: "",
  bien_phap_tien_hanh: "",
  ghi_chu: ""
};

function KeHoachChiTiet({ plan, user, onBack }) {
  const [congViec, setCongViec] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const formBoxRef = useRef(null);
  const canEditCongViec =
    (user?.ten_vai_tro === "Quản trị viên" ||
      user?.ten_vai_tro === "Admin") &&
    ["Soạn thảo", "Từ chối"].includes(plan?.trang_thai);

  const [form, setForm] = useState({ ...EMPTY_FORM });

  useEffect(() => {
    if (!plan?.plan_id) return undefined;

    let cancelled = false;
    axios
      .get(`http://localhost:3000/api/kehoach/${plan.plan_id}/congviec`)
      .then((res) => {
        if (!cancelled) setCongViec(res.data);
      });

    return () => {
      cancelled = true;
    };
  }, [plan?.plan_id]);

  const loadCongViec = async () => {
    const res = await axios.get(
      `http://localhost:3000/api/kehoach/${plan.plan_id}/congviec`
    );
    setCongViec(res.data);
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
  };

  const handleEdit = (item) => {
    if (!canEditCongViec) return;

    setEditingId(item.cong_viec_id);
    setForm({
      noi_dung_cong_viec: item.noi_dung_cong_viec || "",
      thanh_phan_tham_gia: item.thanh_phan_tham_gia || "",
      nguoi_phu_trach_id: item.nguoi_phu_trach_id || "",
      so_gio: item.so_gio || "",
      thu_2: item.thu_2 || "",
      thu_3: item.thu_3 || "",
      thu_4: item.thu_4 || "",
      thu_5: item.thu_5 || "",
      thu_6: item.thu_6 || "",
      thu_7: item.thu_7 || "",
      dia_diem: item.dia_diem || "",
      bien_phap_tien_hanh: item.bien_phap_tien_hanh || "",
      ghi_chu: item.ghi_chu || ""
    });

    requestAnimationFrame(() => {
      formBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const handleDelete = async (item) => {
    if (!canEditCongViec) return;

    if (!window.confirm(`Xóa công việc "${item.noi_dung_cong_viec}"?`)) {
      return;
    }

    try {
      await axios.delete(
        `http://localhost:3000/api/kehoach/${plan.plan_id}/congviec/${item.cong_viec_id}`
      );

      if (editingId === item.cong_viec_id) resetForm();
      await loadCongViec();
      alert("Xóa công việc thành công");
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      if (editingId) {
        await axios.put(
          `http://localhost:3000/api/kehoach/${plan.plan_id}/congviec/${editingId}`,
          form
        );
      } else {
        await axios.post(
          `http://localhost:3000/api/kehoach/${plan.plan_id}/congviec`,
          form
        );
      }

      alert(editingId ? "Cập nhật công việc thành công" : "Thêm công việc thành công");
      resetForm();
      await loadCongViec();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  return (
    <div className="kehoach-detail-page">
      <div className="detail-header">
        <div>
          <h2>📋 Nội dung kế hoạch tuần</h2>
          <p>
            <b>{plan?.ten_ke_hoach}</b>
            <span className="detail-plan-status">{plan?.trang_thai}</span>
          </p>
        </div>

        <button className="back-btn" onClick={onBack}>
          ← Quay lại
        </button>
      </div>

      {canEditCongViec && (
      <div className="form-box" ref={formBoxRef}>
        <h3>{editingId ? "Sửa nội dung công việc" : "Thêm nội dung công việc"}</h3>

        <form className="detail-form" onSubmit={handleSubmit}>
          <div className="form-group form-full">
            <label>Nội dung công việc</label>
            <textarea
              name="noi_dung_cong_viec"
              value={form.noi_dung_cong_viec}
              onChange={handleChange}
              placeholder="Ví dụ: Thao tác, sấy TBKT buổi sáng"
              required
            />
          </div>

          <div className="form-group">
            <label>Thành phần tham gia</label>
            <input
              name="thanh_phan_tham_gia"
              value={form.thanh_phan_tham_gia}
              onChange={handleChange}
              placeholder="Ví dụ: Khối tàu"
            />
          </div>

          <div className="form-group">
            <label>Người phụ trách</label>
            <input
              name="nguoi_phu_trach_id"
              value={form.nguoi_phu_trach_id}
              onChange={handleChange}
              placeholder="Nhập ID người phụ trách nếu có"
            />
          </div>

          <div className="form-group">
            <label>Số giờ</label>
            <input
              name="so_gio"
              value={form.so_gio}
              onChange={handleChange}
              placeholder="Ví dụ: 04"
            />
          </div>

          <div className="form-group">
            <label>Thứ 2</label>
            <input name="thu_2" value={form.thu_2} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Thứ 3</label>
            <input name="thu_3" value={form.thu_3} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Thứ 4</label>
            <input name="thu_4" value={form.thu_4} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Thứ 5</label>
            <input name="thu_5" value={form.thu_5} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Thứ 6</label>
            <input name="thu_6" value={form.thu_6} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Thứ 7</label>
            <input name="thu_7" value={form.thu_7} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Địa điểm</label>
            <input
              name="dia_diem"
              value={form.dia_diem}
              onChange={handleChange}
              placeholder="Ví dụ: Tại tàu"
            />
          </div>

          <div className="form-group">
            <label>Biện pháp tiến hành</label>
            <input
              name="bien_phap_tien_hanh"
              value={form.bien_phap_tien_hanh}
              onChange={handleChange}
              placeholder="Ví dụ: Cấp tàu tổ chức"
            />
          </div>

          <div className="form-group form-full">
            <label>Ghi chú</label>
            <textarea
              name="ghi_chu"
              value={form.ghi_chu}
              onChange={handleChange}
              placeholder="Ví dụ: T2: 08.00-09.00; T3,4,5: 07.00-08.00"
            />
          </div>

          <div className="form-actions">
            <button type="submit" className="save-btn">
              {editingId ? "Lưu thay đổi" : "Thêm công việc"}
            </button>

            <button type="button" className="cancel-btn" onClick={resetForm}>
              {editingId ? "Hủy sửa" : "Xóa form"}
            </button>
          </div>
        </form>
      </div>
      )}

      <div className="table-box">
        <table className="lich-table">
          <thead>
            <tr>
              <th>Nội dung</th>
              <th>Thành phần tham gia</th>
              <th>Người phụ trách</th>
              <th>Số giờ</th>
              <th>Thứ 2</th>
              <th>Thứ 3</th>
              <th>Thứ 4</th>
              <th>Thứ 5</th>
              <th>Thứ 6</th>
              <th>Thứ 7</th>
              <th>Địa điểm</th>
              <th>Biện pháp tiến hành</th>
              <th>Ghi chú</th>
              {canEditCongViec && <th>Thao tác</th>}
            </tr>
          </thead>

          <tbody>
            {congViec.length > 0 ? (
              congViec.map((item) => (
                <tr
                  key={item.cong_viec_id}
                  className={editingId === item.cong_viec_id ? "editing-row" : ""}
                >
                  <td>{item.noi_dung_cong_viec}</td>
                  <td>{item.thanh_phan_tham_gia}</td>
                  <td>{item.nguoi_phu_trach || "-"}</td>
                  <td>{item.so_gio}</td>
                  <td>{item.thu_2}</td>
                  <td>{item.thu_3}</td>
                  <td>{item.thu_4}</td>
                  <td>{item.thu_5}</td>
                  <td>{item.thu_6}</td>
                  <td>{item.thu_7}</td>
                  <td>{item.dia_diem}</td>
                  <td>{item.bien_phap_tien_hanh}</td>
                  <td>{item.ghi_chu}</td>
                  {canEditCongViec && (
                    <td className="task-actions">
                      <button
                        type="button"
                        className="task-edit-btn"
                        onClick={() => handleEdit(item)}
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        className="task-delete-btn"
                        onClick={() => handleDelete(item)}
                      >
                        Xóa
                      </button>
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={canEditCongViec ? 14 : 13} className="empty-row">
                  Chưa có nội dung công việc trong kế hoạch
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default KeHoachChiTiet;
