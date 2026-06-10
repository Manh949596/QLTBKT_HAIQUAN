import { useEffect, useState } from "react";
import axios from "axios";
import "./KeHoachChiTiet.css";

function KeHoachChiTiet({ plan, user, onBack }) {
  const [congViec, setCongViec] = useState([]);
  const canEditCongViec =
    (user?.ten_vai_tro === "Quản trị viên" ||
      user?.ten_vai_tro === "Admin") &&
    plan?.trang_thai !== "Đã ban hành";

  const [form, setForm] = useState({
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
  });

  useEffect(() => {
    if (plan?.plan_id) {
      loadCongViec();
    }
  }, [plan]);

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
    setForm({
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
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      await axios.post(
        `http://localhost:3000/api/kehoach/${plan.plan_id}/congviec`,
        form
      );

      alert("Thêm công việc thành công");
      resetForm();
      loadCongViec();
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
          </p>
        </div>

        <button className="back-btn" onClick={onBack}>
          ← Quay lại
        </button>
      </div>

      {canEditCongViec && (
      <div className="form-box">
        <h3>Thêm nội dung công việc</h3>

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
              Thêm công việc
            </button>

            <button type="button" className="cancel-btn" onClick={resetForm}>
              Xóa form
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
            </tr>
          </thead>

          <tbody>
            {congViec.length > 0 ? (
              congViec.map((item) => (
                <tr key={item.cong_viec_id}>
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
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="13" className="empty-row">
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
