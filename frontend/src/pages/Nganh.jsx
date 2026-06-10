import { useEffect, useState } from "react";
import axios from "axios";
import "./Nganh.css";

function Nganh({ selectedTau = null, onBack }) {
  const [nganh, setNganh] = useState([]);
  const [tau, setTau] = useState([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const nganhPerPage = 5;

  const [form, setForm] = useState({
    tau_id: selectedTau?.tau_id || "",
    ten_nganh: "",
    mo_ta: ""
  });

  useEffect(() => {
    loadNganh();
    if (!selectedTau) {
      loadTau();
    }
  }, [selectedTau]);

  const loadNganh = async () => {
    const res = await axios.get("http://localhost:3000/api/nganh");
    setNganh(res.data);
  };

  const loadTau = async () => {
    const res = await axios.get("http://localhost:3000/api/tau");
    setTau(res.data);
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
      tau_id: selectedTau?.tau_id || "",
      ten_nganh: "",
      mo_ta: ""
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      tau_id: selectedTau?.tau_id || form.tau_id
    };

    try {
      if (editingId) {
        await axios.put(`http://localhost:3000/api/nganh/${editingId}`, payload);
        alert("Cập nhật ngành thành công");
      } else {
        await axios.post("http://localhost:3000/api/nganh", payload);
        alert("Thêm ngành thành công");
      }

      resetForm();
      loadNganh();
      setCurrentPage(1);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.nganh_id);
    setShowForm(true);
    setForm({
      tau_id: item.tau_id || "",
      ten_nganh: item.ten_nganh || "",
      mo_ta: item.mo_ta || ""
    });
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Bạn có chắc muốn xóa ngành này không?")) return;

    try {
      await axios.delete(`http://localhost:3000/api/nganh/${id}`);
      loadNganh();
      setCurrentPage(1);
      alert("Xóa ngành thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể xóa ngành này.");
    }
  };

  const filteredNganh = nganh.filter((item) => {
    const keyword = search.toLowerCase().trim();
    const tauLabel = `${item.ten_tau || ""} ${item.ky_hieu_tau || ""}`;
    const sameTau = selectedTau
      ? String(item.tau_id) === String(selectedTau.tau_id)
      : true;

    return sameTau && (
      item.ten_nganh?.toLowerCase().includes(keyword) ||
      item.mo_ta?.toLowerCase().includes(keyword) ||
      tauLabel.toLowerCase().includes(keyword)
    );
  });

  const totalPages = Math.ceil(filteredNganh.length / nganhPerPage);
  const indexOfLastNganh = currentPage * nganhPerPage;
  const indexOfFirstNganh = indexOfLastNganh - nganhPerPage;
  const currentNganh = filteredNganh.slice(indexOfFirstNganh, indexOfLastNganh);

  return (
    <div className="nganh-page">
      <div className="page-header">
        <div>
          <h2>
            🔧 Quản lý Ngành
            {selectedTau ? ` - ${selectedTau.ten_tau}` : ""}
          </h2>
          <p>
            {selectedTau
              ? `Quản lý danh sách ngành kỹ thuật của tàu ${selectedTau.ten_tau} - ${selectedTau.ky_hieu_tau}.`
              : "Quản lý danh sách ngành kỹ thuật theo từng tàu."}
          </p>
        </div>

        <div className="header-actions">
          {selectedTau && (
            <button className="back-btn" onClick={onBack}>
              ← Danh sách tàu
            </button>
          )}

          <input
            className="search-input"
            type="text"
            placeholder={
              selectedTau
                ? "Tìm tên ngành hoặc mô tả..."
                : "Tìm tên ngành, tàu hoặc mô tả..."
            }
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
          />

          <button
            className="add-btn"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
          >
            + Thêm ngành
          </button>
        </div>
      </div>

      {showForm && (
        <div className="form-box">
          <h3>{editingId ? "Cập nhật ngành" : "Thêm ngành mới"}</h3>

          <form className="nganh-form" onSubmit={handleSubmit}>
            {selectedTau ? (
              <div className="form-group">
                <label>Tàu</label>
                <div className="readonly-field">
                  {selectedTau.ten_tau} - {selectedTau.ky_hieu_tau}
                </div>
              </div>
            ) : (
              <div className="form-group">
                <label>Tàu</label>
                <select
                  name="tau_id"
                  value={form.tau_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">-- Chọn tàu --</option>
                  {tau.map((item) => (
                    <option key={item.tau_id} value={item.tau_id}>
                      {item.ten_tau} - {item.ky_hieu_tau}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <label>Tên ngành</label>
              <input
                name="ten_nganh"
                value={form.ten_nganh}
                onChange={handleChange}
                placeholder="Nhập tên ngành"
                required
              />
            </div>

            <div className="form-group nganh-description">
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
                {editingId ? "Lưu cập nhật" : "Lưu ngành"}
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
              {!selectedTau && <th>Tàu</th>}
              <th>Tên ngành</th>
              <th>Mô tả</th>
              <th>Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {currentNganh.length > 0 ? (
              currentNganh.map((item) => (
                <tr key={item.nganh_id}>
                  <td>{item.nganh_id}</td>
                  {!selectedTau && (
                    <td>
                      {item.ten_tau
                        ? `${item.ten_tau} - ${item.ky_hieu_tau || ""}`
                        : "-"}
                    </td>
                  )}
                  <td>{item.ten_nganh}</td>
                  <td>{item.mo_ta || "-"}</td>
                  <td>
                    <button
                      className="edit-btn"
                      onClick={() => handleEdit(item)}
                    >
                      Sửa
                    </button>

                    <button
                      className="lock-btn"
                      onClick={() => handleDelete(item.nganh_id)}
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={selectedTau ? "4" : "5"} className="empty-row">
                  Không tìm thấy ngành phù hợp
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
    </div>
  );
}

export default Nganh;
