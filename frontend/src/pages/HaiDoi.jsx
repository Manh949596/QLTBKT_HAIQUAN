import { useEffect, useState } from "react";
import axios from "axios";
import "./HaiDoi.css";

function HaiDoi() {
  const [haiDoi, setHaiDoi] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    lu_doan_id: 1,
    ten_hai_doi: "",
    mo_ta: ""
  });

  useEffect(() => {
    loadHaiDoi();
  }, []);

  const loadHaiDoi = async () => {
    const res = await axios.get("http://localhost:3000/api/haidoi");
    setHaiDoi(res.data);
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    setForm({
      lu_doan_id: 1,
      ten_hai_doi: "",
      mo_ta: ""
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      if (editingId) {
        await axios.put(
          `http://localhost:3000/api/haidoi/${editingId}`,
          form
        );
        alert("Cập nhật hải đội thành công");
      } else {
        await axios.post("http://localhost:3000/api/haidoi", form);
        alert("Thêm hải đội thành công");
      }

      resetForm();
      loadHaiDoi();

    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.hai_doi_id);
    setShowForm(true);

    setForm({
      lu_doan_id: item.lu_doan_id || 1,
      ten_hai_doi: item.ten_hai_doi || "",
      mo_ta: item.mo_ta || ""
    });
  };

  const handleDelete = async (id) => {
    if (window.confirm("Bạn có chắc muốn xóa hải đội này không?")) {
      try {
        await axios.delete(`http://localhost:3000/api/haidoi/${id}`);
        loadHaiDoi();
      } catch (err) {
        alert("Không thể xóa vì hải đội này có dữ liệu liên quan.");
      }
    }
  };

  return (
    <div className="haidoi-page">
      <div className="page-header">
        <div>
          <h2>🚢 Quản lý Hải đội</h2>
          <p>Quản lý các hải đội trực thuộc Lữ đoàn 175.</p>
        </div>

        <button
          className="add-btn"
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
        >
          + Thêm hải đội
        </button>
      </div>

      {showForm && (
        <div className="form-box">
          <h3>{editingId ? "Cập nhật hải đội" : "Thêm hải đội mới"}</h3>

          <form className="haidoi-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Tên hải đội</label>
              <input
                name="ten_hai_doi"
                value={form.ten_hai_doi}
                onChange={handleChange}
                placeholder="Nhập tên hải đội"
                required
              />
            </div>

            <div className="form-group">
              <label>Mô tả</label>
              <input
                name="mo_ta"
                value={form.mo_ta}
                onChange={handleChange}
                placeholder="Nhập mô tả"
              />
            </div>

            <div className="form-actions">
              <button type="submit" className="save-btn">
                {editingId ? "Lưu cập nhật" : "Lưu hải đội"}
              </button>

              <button type="button" className="cancel-btn" onClick={resetForm}>
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="table-box">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Lữ đoàn</th>
              <th>Tên hải đội</th>
              <th>Mô tả</th>
              <th>Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {haiDoi.map((item) => (
              <tr key={item.hai_doi_id}>
                <td>{item.hai_doi_id}</td>
                <td>{item.ten_lu_doan}</td>
                <td>{item.ten_hai_doi}</td>
                <td>{item.mo_ta}</td>
                <td>
                  <button className="edit-btn" onClick={() => handleEdit(item)}>
                    Sửa
                  </button>

                  <button
                    className="lock-btn"
                    onClick={() => handleDelete(item.hai_doi_id)}
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default HaiDoi;