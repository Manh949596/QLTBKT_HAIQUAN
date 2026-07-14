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
  const [selectedBranch, setSelectedBranch] = useState({
    type: "all",
    id: "all",
    level: "Tất cả",
    name: "Tất cả tài khoản"
  });
  const [expandedNodes, setExpandedNodes] = useState(() => new Set(["luDoan:1"]));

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

  const loadUsers = async () => {
    const res = await axios.get("http://localhost:3000/api/nguoidung");
    setUsers(res.data);
  };

  useEffect(() => {
    if (!isAdmin) return;

    const loadInitialData = async () => {
      const [usersRes, vaiTroRes, haiDoiRes, tauRes, nganhRes] =
        await Promise.all([
          axios.get("http://localhost:3000/api/nguoidung"),
          axios.get("http://localhost:3000/api/vaitro"),
          axios.get("http://localhost:3000/api/haidoi"),
          axios.get("http://localhost:3000/api/tau"),
          axios.get("http://localhost:3000/api/nganh")
        ]);

      setUsers(usersRes.data);
      setVaiTro(vaiTroRes.data);
      setHaiDoi(haiDoiRes.data);
      setTau(tauRes.data);
      setNganh(nganhRes.data);
    };

    loadInitialData();
  }, [isAdmin]);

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
      item.ho_ten?.toLowerCase().includes(keyword) ||
      item.ten_vai_tro?.toLowerCase().includes(keyword) ||
      item.ten_lu_doan?.toLowerCase().includes(keyword) ||
      item.ten_hai_doi?.toLowerCase().includes(keyword) ||
      item.ten_tau?.toLowerCase().includes(keyword) ||
      item.ten_nganh?.toLowerCase().includes(keyword)
    );
  });

  const sortByName = (items, field) =>
    [...items].sort((a, b) =>
      String(a[field] || "").localeCompare(String(b[field] || ""), "vi")
    );

  const getTauDisplayName = (item, fallbackId = item?.tau_id) =>
    item?.ten_tau || (item?.ky_hieu_tau ? `Tàu ${item.ky_hieu_tau}` : `Tàu ${fallbackId}`);

  const buildUserTree = () => {
    const luDoanMap = new Map();

    const ensureLuDoan = (luDoanId, tenLuDoan) => {
      const id = String(luDoanId || 1);

      if (!luDoanMap.has(id)) {
        luDoanMap.set(id, {
          id,
          name: tenLuDoan || `Lữ đoàn ${id}`,
          haiDoi: new Map()
        });
      }

      return luDoanMap.get(id);
    };

    const ensureHaiDoi = (luDoanNode, item) => {
      const id = String(item.hai_doi_id);

      if (!luDoanNode.haiDoi.has(id)) {
        luDoanNode.haiDoi.set(id, {
          ...item,
          id,
          name: item.ten_hai_doi || `Hải đội ${id}`,
          tau: new Map()
        });
      }

      return luDoanNode.haiDoi.get(id);
    };

    const ensureTau = (haiDoiNode, item) => {
      const id = String(item.tau_id);

      if (!haiDoiNode.tau.has(id)) {
        haiDoiNode.tau.set(id, {
          ...item,
          id,
          name: getTauDisplayName(item, id),
          nganh: new Map()
        });
      }

      return haiDoiNode.tau.get(id);
    };

    haiDoi.forEach((item) => {
      const luDoanNode = ensureLuDoan(item.lu_doan_id, item.ten_lu_doan);
      ensureHaiDoi(luDoanNode, item);
    });

    tau.forEach((item) => {
      const matchedHaiDoi = haiDoi.find(
        (hd) => String(hd.hai_doi_id) === String(item.hai_doi_id)
      );
      const luDoanNode = ensureLuDoan(
        matchedHaiDoi?.lu_doan_id || 1,
        matchedHaiDoi?.ten_lu_doan
      );
      const haiDoiNode = ensureHaiDoi(luDoanNode, {
        ...matchedHaiDoi,
        hai_doi_id: item.hai_doi_id,
        ten_hai_doi: item.ten_hai_doi || matchedHaiDoi?.ten_hai_doi
      });

      ensureTau(haiDoiNode, item);
    });

    nganh.forEach((item) => {
      const matchedTau = tau.find(
        (tauItem) => String(tauItem.tau_id) === String(item.tau_id)
      );
      const matchedHaiDoi = haiDoi.find(
        (hd) => String(hd.hai_doi_id) === String(matchedTau?.hai_doi_id)
      );
      const luDoanNode = ensureLuDoan(
        matchedHaiDoi?.lu_doan_id || 1,
        matchedHaiDoi?.ten_lu_doan
      );
      const haiDoiNode = ensureHaiDoi(luDoanNode, {
        ...matchedHaiDoi,
        hai_doi_id: matchedTau?.hai_doi_id,
        ten_hai_doi: matchedTau?.ten_hai_doi || matchedHaiDoi?.ten_hai_doi
      });
      const tauNode = ensureTau(haiDoiNode, {
        ...matchedTau,
        tau_id: item.tau_id,
        ten_tau: item.ten_tau || matchedTau?.ten_tau,
        ky_hieu_tau: item.ky_hieu_tau || matchedTau?.ky_hieu_tau
      });

      tauNode.nganh.set(String(item.nganh_id), {
        ...item,
        id: String(item.nganh_id),
        name: item.ten_nganh || `Ngành ${item.nganh_id}`
      });
    });

    filteredUsers.forEach((item) => {
      const luDoanNode = ensureLuDoan(item.lu_doan_id || 1, item.ten_lu_doan);

      if (item.hai_doi_id) {
        const haiDoiNode = ensureHaiDoi(luDoanNode, item);

        if (item.tau_id) {
          const tauNode = ensureTau(haiDoiNode, item);

          if (item.nganh_id) {
            tauNode.nganh.set(String(item.nganh_id), {
              id: String(item.nganh_id),
              name: item.ten_nganh || `Ngành ${item.nganh_id}`
            });
          }
        }
      }
    });

    return Array.from(luDoanMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "vi")
    );
  };

  const userTree = buildUserTree();
  const isSearching = search.trim().length > 0;

  const getBranchKey = (type, id) => `${type}:${id}`;

  const isBranchSelected = (branch) =>
    selectedBranch.type === branch.type &&
    String(selectedBranch.id) === String(branch.id);

  const isNodeExpanded = (key) => isSearching || expandedNodes.has(key);

  const toggleNode = (key) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);

      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }

      return next;
    });
  };

  const getUsersForBranch = (branch) =>
    filteredUsers.filter((item) => {
      if (branch.type === "all") return true;

      if (branch.type === "luDoan") {
        return String(item.lu_doan_id || 1) === String(branch.id);
      }

      if (branch.type === "haiDoi") {
        return String(item.hai_doi_id) === String(branch.id);
      }

      if (branch.type === "tau") {
        return String(item.tau_id) === String(branch.id);
      }

      return String(item.nganh_id) === String(branch.id);
    });

  const selectedUsers = getUsersForBranch(selectedBranch);

  const getTotalUsersInBranch = (branch) =>
    getUsersForBranch(branch).length;

  const renderBranchHeader = ({ level, name, total, branch, nodeKey, hasChildren }) => (
    <div className={`tree-summary ${isBranchSelected(branch) ? "selected" : ""}`}>
      <button
        type="button"
        className="tree-toggle"
        disabled={!hasChildren}
        onClick={() => toggleNode(nodeKey)}
      >
        {hasChildren && isNodeExpanded(nodeKey) ? "▾" : "▸"}
      </button>

      <button
        type="button"
        className="tree-select"
        onClick={() => setSelectedBranch({ ...branch, level, name })}
      >
        <span className="tree-level">{level}</span>
        <span className="tree-name">{name}</span>
        <span className="tree-count">{total} tài khoản</span>
      </button>
    </div>
  );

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
            placeholder="Tìm tài khoản, họ tên hoặc đơn vị..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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
                      {getTauDisplayName(item)}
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

      <div className="tree-box">
        {filteredUsers.length > 0 ? (
          <div className="org-tree">
            <div className="tree-node">
              {renderBranchHeader({
                level: "Tất cả",
                name: "Tất cả tài khoản",
                total: filteredUsers.length,
                branch: { type: "all", id: "all" },
                nodeKey: "all:all",
                hasChildren: false
              })}
            </div>

            {userTree.map((luDoanNode) => {
              const luDoanKey = getBranchKey("luDoan", luDoanNode.id);
              const haiDoiNodes = sortByName(
                Array.from(luDoanNode.haiDoi.values()),
                "name"
              ).filter(
                (haiDoiNode) =>
                  getTotalUsersInBranch({
                    type: "haiDoi",
                    id: haiDoiNode.id
                  }) > 0
              );

              return (
                <div className="tree-node tree-node-ludoan" key={luDoanNode.id}>
                  {renderBranchHeader({
                    level: "Lữ đoàn",
                    name: luDoanNode.name,
                    total: getTotalUsersInBranch({
                      type: "luDoan",
                      id: luDoanNode.id
                    }),
                    branch: { type: "luDoan", id: luDoanNode.id },
                    nodeKey: luDoanKey,
                    hasChildren: haiDoiNodes.length > 0
                  })}

                  {isNodeExpanded(luDoanKey) && (
                    <div className="tree-children">
                      {haiDoiNodes.map((haiDoiNode) => {
                        const haiDoiKey = getBranchKey("haiDoi", haiDoiNode.id);
                        const tauNodes = sortByName(
                          Array.from(haiDoiNode.tau.values()),
                          "name"
                        ).filter(
                          (tauNode) =>
                            getTotalUsersInBranch({
                              type: "tau",
                              id: tauNode.id
                            }) > 0
                        );

                        return (
                          <div className="tree-node" key={haiDoiNode.id}>
                            {renderBranchHeader({
                              level: "Hải đội",
                              name: haiDoiNode.name,
                              total: getTotalUsersInBranch({
                                type: "haiDoi",
                                id: haiDoiNode.id
                              }),
                              branch: { type: "haiDoi", id: haiDoiNode.id },
                              nodeKey: haiDoiKey,
                              hasChildren: tauNodes.length > 0
                            })}

                            {isNodeExpanded(haiDoiKey) && (
                              <div className="tree-children">
                                {tauNodes.map((tauNode) => {
                                  const tauKey = getBranchKey("tau", tauNode.id);
                                  const nganhNodes = sortByName(
                                    Array.from(tauNode.nganh.values()),
                                    "name"
                                  ).filter(
                                    (nganhNode) =>
                                      getTotalUsersInBranch({
                                        type: "nganh",
                                        id: nganhNode.id
                                      }) > 0
                                  );

                                  return (
                                    <div className="tree-node" key={tauNode.id}>
                                      {renderBranchHeader({
                                        level: "Tàu",
                                        name: tauNode.name,
                                        total: getTotalUsersInBranch({
                                          type: "tau",
                                          id: tauNode.id
                                        }),
                                        branch: { type: "tau", id: tauNode.id },
                                        nodeKey: tauKey,
                                        hasChildren: nganhNodes.length > 0
                                      })}

                                      {isNodeExpanded(tauKey) && (
                                        <div className="tree-children">
                                          {nganhNodes.map((nganhNode) => {
                                            const nganhKey = getBranchKey(
                                              "nganh",
                                              nganhNode.id
                                            );

                                            return (
                                              <div
                                                className="tree-node tree-node-nganh"
                                                key={nganhNode.id}
                                              >
                                                {renderBranchHeader({
                                                  level: "Ngành",
                                                  name: nganhNode.name,
                                                  total: getTotalUsersInBranch({
                                                    type: "nganh",
                                                    id: nganhNode.id
                                                  }),
                                                  branch: {
                                                    type: "nganh",
                                                    id: nganhNode.id
                                                  },
                                                  nodeKey: nganhKey,
                                                  hasChildren: false
                                                })}
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-row">
            Không tìm thấy người dùng phù hợp
          </div>
        )}
      </div>

      <div className="table-box selected-users-box">
        <div className="selected-users-header">
          <div>
            <h3>{selectedBranch.name}</h3>
            <p>
              {selectedBranch.level} - {selectedUsers.length} tài khoản
            </p>
          </div>
        </div>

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
            {selectedUsers.length > 0 ? (
              selectedUsers.map((item) => (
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
                  Không có tài khoản trong mục đang chọn
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default NguoiDung;
