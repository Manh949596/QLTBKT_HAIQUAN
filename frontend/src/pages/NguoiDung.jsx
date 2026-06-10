import { useEffect, useState } from "react";
import axios from "axios";
import "./NguoiDung.css";

function NguoiDung({ user }) {
  const isAdmin = ["Admin", "Quản trị viên"].includes(user?.ten_vai_tro);
  const [users, setUsers] = useState([]);
  const [vaiTro, setVaiTro] = useState([]);
  const [haiDoi, setHaiDoi] = useState([]);
  const [tau, setTau] = useState([]);
  const [nganh, setNganh] = useState([]);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const usersPerPage = 5;

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    vai_tro_id: 2,
    lu_doan_id: 1,
    hai_doi_id: "",
    tau_id: "",
    nganh_id: "",
    username: "",
    password_hash: "",
    ho_ten: "",
    cap_bac: "",
    chuc_vu: "",
    trang_thai: 1
  });

  useEffect(() => {
    if (!isAdmin) return;

    loadUsers();
    loadVaiTro();
    loadDataPhanCap();
  }, [isAdmin]);

  const loadUsers = async () => {
    const res = await axios.get("http://localhost:3000/api/nguoidung");
    setUsers(res.data);
  };

  const loadVaiTro = async () => {
    const res = await axios.get("http://localhost:3000/api/vaitro");
    setVaiTro(res.data);
  };

  const loadDataPhanCap = async () => {
    const hd = await axios.get("http://localhost:3000/api/haidoi");
    const t = await axios.get("http://localhost:3000/api/tau");
    const n = await axios.get("http://localhost:3000/api/nganh");

    setHaiDoi(hd.data);
    setTau(t.data);
    setNganh(n.data);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "vai_tro_id") {
      setForm({
        ...form,
        vai_tro_id: value,
        hai_doi_id: "",
        tau_id: "",
        nganh_id: ""
      });
      return;
    }

    if (name === "hai_doi_id") {
      setForm({
        ...form,
        hai_doi_id: value,
        tau_id: "",
        nganh_id: ""
      });
      return;
    }

    if (name === "tau_id") {
      setForm({
        ...form,
        tau_id: value,
        nganh_id: ""
      });
      return;
    }

    setForm({
      ...form,
      [name]: value
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    setForm({
      vai_tro_id: 2,
      lu_doan_id: 1,
      hai_doi_id: "",
      tau_id: "",
      nganh_id: "",
      username: "",
      password_hash: "",
      ho_ten: "",
      cap_bac: "",
      chuc_vu: "",
      trang_thai: 1
    });
  };

  const selectedRole = vaiTro.find(
    (item) => String(item.vai_tro_id) === String(form.vai_tro_id)
  );
  const selectedRoleName = selectedRole?.ten_vai_tro || "";

  const needsHaiDoi = [
    "Nghiệp vụ hải đội",
    "Thuyền trưởng",
    "Trưởng ngành",
    "Nhân viên kỹ thuật"
  ].includes(selectedRoleName);

  const needsTau = [
    "Thuyền trưởng",
    "Trưởng ngành",
    "Nhân viên kỹ thuật"
  ].includes(selectedRoleName);

  const needsNganh = [
    "Trưởng ngành",
    "Nhân viên kỹ thuật"
  ].includes(selectedRoleName);

  const buildPayload = () => {
    return {
      ...form,
      lu_doan_id: 1,
      hai_doi_id: needsHaiDoi ? form.hai_doi_id || null : null,
      tau_id: needsTau ? form.tau_id || null : null,
      nganh_id: needsNganh ? form.nganh_id || null : null
    };
  };

  const validateForm = () => {
    if (needsHaiDoi && !form.hai_doi_id) {
      alert("Vui lòng chọn Hải đội");
      return false;
    }

    if (needsTau && !form.tau_id) {
      alert("Vui lòng chọn Tàu");
      return false;
    }

    if (needsNganh && !form.nganh_id) {
      alert("Vui lòng chọn Ngành");
      return false;
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    const payload = buildPayload();

    try {
      if (editingId) {
        await axios.put(
          `http://localhost:3000/api/nguoidung/${editingId}`,
          payload
        );
        alert("Cập nhật người dùng thành công");
      } else {
        await axios.post("http://localhost:3000/api/nguoidung", payload);
        alert("Thêm người dùng thành công");
      }

      resetForm();
      loadUsers();
      setCurrentPage(1);

    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.user_id);
    setShowForm(true);

    setForm({
      vai_tro_id: item.vai_tro_id || 2,
      lu_doan_id: item.lu_doan_id || 1,
      hai_doi_id: item.hai_doi_id || "",
      tau_id: item.tau_id || "",
      nganh_id: item.nganh_id || "",
      username: item.username || "",
      password_hash: item.password_hash || "",
      ho_ten: item.ho_ten || "",
      cap_bac: item.cap_bac || "",
      chuc_vu: item.chuc_vu || "",
      trang_thai: item.trang_thai ? 1 : 0
    });
  };

  const handleKhoa = async (id) => {
    if (window.confirm("Bạn có chắc muốn khóa tài khoản này không?")) {
      await axios.put(`http://localhost:3000/api/nguoidung/khoa/${id}`);
      loadUsers();
    }
  };

  const handleMoKhoa = async (id) => {
    await axios.put(`http://localhost:3000/api/nguoidung/mokhoa/${id}`);
    loadUsers();
  };

  const filteredTau = tau.filter(
    (item) => String(item.hai_doi_id) === String(form.hai_doi_id)
  );

  const filteredNganh = nganh.filter(
    (item) => String(item.tau_id) === String(form.tau_id)
  );

  const filteredUsers = users.filter((item) => {
    const keyword = search.toLowerCase().trim();

    return (
      item.username?.toLowerCase().includes(keyword) ||
      item.ho_ten?.toLowerCase().includes(keyword)
    );
  });

  const totalPages = Math.ceil(filteredUsers.length / usersPerPage);
  const indexOfLastUser = currentPage * usersPerPage;
  const indexOfFirstUser = indexOfLastUser - usersPerPage;
  const currentUsers = filteredUsers.slice(indexOfFirstUser, indexOfLastUser);

  if (!isAdmin) {
    return (
      <div className="user-page">
        <div className="form-box">
          <h3>Không có quyền truy cập</h3>
          <p>Chỉ tài khoản Admin hoặc Quản trị viên mới được quản lý người dùng.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="user-page">
      <div className="page-header">
        <div>
          <h2>👥 Quản lý người dùng</h2>
          <p>Quản lý tài khoản, mật khẩu, vai trò và trạng thái người dùng.</p>
        </div>

        <div className="header-actions">
          <input
            className="search-input"
            type="text"
            placeholder="Tìm tài khoản hoặc họ tên..."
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
            + Thêm người dùng
          </button>
        </div>
      </div>

      {showForm && (
        <div className="form-box">
          <h3>
            {editingId ? "Cập nhật người dùng" : "Thêm người dùng mới"}
          </h3>

          <form onSubmit={handleSubmit} className="user-form">
            <div className="form-group">
              <label>Vai trò</label>
              <select
                name="vai_tro_id"
                value={form.vai_tro_id}
                onChange={handleChange}
              >
                {vaiTro.map((item) => (
                  <option key={item.vai_tro_id} value={item.vai_tro_id}>
                    {item.ten_vai_tro}
                  </option>
                ))}
              </select>
            </div>

            {needsHaiDoi && (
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
            )}

            {needsTau && (
              <div className="form-group">
                <label>Tàu</label>
                <select
                  name="tau_id"
                  value={form.tau_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">-- Chọn tàu --</option>
                  {filteredTau.map((item) => (
                    <option key={item.tau_id} value={item.tau_id}>
                      {item.ten_tau} - {item.ky_hieu_tau}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {needsNganh && (
              <div className="form-group">
                <label>Ngành</label>
                <select
                  name="nganh_id"
                  value={form.nganh_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">-- Chọn ngành --</option>
                  {filteredNganh.map((item) => (
                    <option key={item.nganh_id} value={item.nganh_id}>
                      {item.ten_nganh}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <label>Tên đăng nhập</label>
              <input
                name="username"
                value={form.username}
                onChange={handleChange}
                placeholder="Nhập username"
                required
              />
            </div>

            <div className="form-group">
              <label>Mật khẩu</label>
              <input
                name="password_hash"
                value={form.password_hash}
                onChange={handleChange}
                placeholder="Nhập mật khẩu"
                required
              />
            </div>

            <div className="form-group">
              <label>Họ tên</label>
              <input
                name="ho_ten"
                value={form.ho_ten}
                onChange={handleChange}
                placeholder="Nhập họ tên"
                required
              />
            </div>

            <div className="form-group">
              <label>Cấp bậc</label>
              <input
                name="cap_bac"
                value={form.cap_bac}
                onChange={handleChange}
                placeholder="Nhập cấp bậc"
              />
            </div>

            <div className="form-group">
              <label>Chức vụ</label>
              <input
                name="chuc_vu"
                value={form.chuc_vu}
                onChange={handleChange}
                placeholder="Nhập chức vụ"
              />
            </div>

            <div className="form-group">
              <label>Trạng thái</label>
              <select
                name="trang_thai"
                value={form.trang_thai}
                onChange={handleChange}
              >
                <option value={1}>Hoạt động</option>
                <option value={0}>Đã khóa</option>
              </select>
            </div>

            <div className="form-actions">
              <button type="submit" className="save-btn">
                {editingId ? "Lưu cập nhật" : "Lưu người dùng"}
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
              <th>Tài khoản</th>
              <th>Mật khẩu</th>
              <th>Họ tên</th>
              <th>Vai trò</th>
              <th>Hải đội</th>
              <th>Tàu</th>
              <th>Ngành</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>

          <tbody>
            {currentUsers.length > 0 ? (
              currentUsers.map((item) => (
                <tr key={item.user_id}>
                  <td>{item.user_id}</td>
                  <td>{item.username}</td>
                  <td>{item.password_hash}</td>
                  <td>{item.ho_ten}</td>
                  <td>{item.ten_vai_tro}</td>
                  <td>{item.ten_hai_doi || "-"}</td>
                  <td>{item.ten_tau || "-"}</td>
                  <td>{item.ten_nganh || "-"}</td>
                  <td>
                    {item.trang_thai ? (
                      <span className="status active">Hoạt động</span>
                    ) : (
                      <span className="status locked">Đã khóa</span>
                    )}
                  </td>
                  <td>
                    <button
                      className="edit-btn"
                      onClick={() => handleEdit(item)}
                    >
                      Sửa
                    </button>

                    {item.trang_thai ? (
                      <button
                        className="lock-btn"
                        onClick={() => handleKhoa(item.user_id)}
                      >
                        Khóa
                      </button>
                    ) : (
                      <button
                        className="unlock-btn"
                        onClick={() => handleMoKhoa(item.user_id)}
                      >
                        Mở khóa
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="10" className="empty-row">
                  Không tìm thấy người dùng phù hợp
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

export default NguoiDung;
