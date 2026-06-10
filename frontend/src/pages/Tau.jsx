import { useEffect, useState } from "react";
import axios from "axios";
import Nganh from "./Nganh";
import "./Tau.css";

function Tau() {
  const [tau, setTau] = useState([]);
  const [haiDoi, setHaiDoi] = useState([]);
  const [selectedTau, setSelectedTau] = useState(null);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const tauPerPage = 5;

  const [form, setForm] = useState({
    hai_doi_id: "",
    ten_tau: "",
    ky_hieu_tau: "",
    mo_ta: ""
  });

  useEffect(() => {
    loadTau();
    loadHaiDoi();
  }, []);

  const loadTau = async () => {
    const res = await axios.get("http://localhost:3000/api/tau");
    setTau(res.data);
  };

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
      hai_doi_id: "",
      ten_tau: "",
      ky_hieu_tau: "",
      mo_ta: ""
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      if (editingId) {
        await axios.put(`http://localhost:3000/api/tau/${editingId}`, form);
        alert("Cập nhật tàu thành công");
      } else {
        await axios.post("http://localhost:3000/api/tau", form);
        alert("Thêm tàu thành công");
      }

      resetForm();
      loadTau();
      setCurrentPage(1);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.tau_id);
    setShowForm(true);
    setForm({
      hai_doi_id: item.hai_doi_id || "",
      ten_tau: item.ten_tau || "",
      ky_hieu_tau: item.ky_hieu_tau || "",
      mo_ta: item.mo_ta || ""
    });
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Bạn có chắc muốn xóa tàu này không?")) return;

    try {
      await axios.delete(`http://localhost:3000/api/tau/${id}`);
      loadTau();
      setCurrentPage(1);
      alert("Xóa tàu thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể xóa tàu này.");
    }
  };

  const filteredTau = tau.filter((item) => {
    const keyword = search.toLowerCase().trim();

    return (
      item.ten_tau?.toLowerCase().includes(keyword) ||
      item.ky_hieu_tau?.toLowerCase().includes(keyword) ||
      item.ten_hai_doi?.toLowerCase().includes(keyword) ||
      item.mo_ta?.toLowerCase().includes(keyword)
    );
  });

  const totalPages = Math.ceil(filteredTau.length / tauPerPage);
  const indexOfLastTau = currentPage * tauPerPage;
  const indexOfFirstTau = indexOfLastTau - tauPerPage;
  const currentTau = filteredTau.slice(indexOfFirstTau, indexOfLastTau);

  if (selectedTau) {
    return (
      <Nganh
        selectedTau={selectedTau}
        onBack={() => {
          setSelectedTau(null);
          loadTau();
        }}
      />
    );
  }

  return (
    <div className="tau-page">
      <div className="page-header">
        <div>
          <h2>⚓ Quản lý Tàu, Ngành</h2>
          <p>Quản lý danh sách tàu và bấm vào từng tàu để quản lý ngành trực thuộc.</p>
        </div>

        <div className="header-actions">
          <input
            className="search-input"
            type="text"
            placeholder="Tìm tên tàu, ký hiệu hoặc hải đội..."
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
            + Thêm tàu
          </button>
        </div>
      </div>

      {showForm && (
        <div className="form-box">
          <h3>{editingId ? "Cập nhật tàu" : "Thêm tàu mới"}</h3>

          <form className="tau-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Hải đội</label>
              <select
                name="hai_doi_id"
                value={form.hai_doi_id}
                onChange={handleChange}
                required
              >
                <option value="">-- Chọn hải đội --</option>
                {haiDoi.map((item) => (
                  <option key={item.hai_doi_id} value={item.hai_doi_id}>
                    {item.ten_hai_doi}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Tên tàu</label>
              <input
                name="ten_tau"
                value={form.ten_tau}
                onChange={handleChange}
                placeholder="Nhập tên tàu"
                required
              />
            </div>

            <div className="form-group">
              <label>Ký hiệu tàu</label>
              <input
                name="ky_hieu_tau"
                value={form.ky_hieu_tau}
                onChange={handleChange}
                placeholder="Nhập ký hiệu tàu"
                required
              />
            </div>

            <div className="form-group tau-description">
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
                {editingId ? "Lưu cập nhật" : "Lưu tàu"}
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
              <th>Hải đội</th>
              <th>Tên tàu</th>
              <th>Ký hiệu</th>
              <th>Mô tả</th>
              <th>Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {currentTau.length > 0 ? (
              currentTau.map((item) => (
                <tr
                  key={item.tau_id}
                  className="clickable-row"
                  onClick={() => setSelectedTau(item)}
                >
                  <td>{item.tau_id}</td>
                  <td>{item.ten_hai_doi || "-"}</td>
                  <td>{item.ten_tau}</td>
                  <td>{item.ky_hieu_tau}</td>
                  <td>{item.mo_ta || "-"}</td>
                  <td>
                    <button
                      className="view-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTau(item);
                      }}
                    >
                      Ngành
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
                        handleDelete(item.tau_id);
                      }}
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" className="empty-row">
                  Không tìm thấy tàu phù hợp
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

export default Tau;
