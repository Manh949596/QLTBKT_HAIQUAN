import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./PhieuCongNgheBaoQuan.css";

const API_URL = "http://localhost:3000/api/phieucongnghebaotri";
const CYCLES = ["Tuần", "Tháng", "Quý"];
const EQUIPMENT_PER_PAGE = 5;

const emptyPhieuForm = {
  trang_bi_id: "",
  chu_ky: "Tuần",
  so_phieu: "",
  ten_phieu: "PHIẾU CÔNG NGHỆ BQĐP - KSĐK",
  ghi_chu: ""
};

const emptyDetailForm = {
  stt: "",
  is_nhom: false,
  nhom_cong_viec: "",
  noi_dung_va_phuong_phap: "",
  du_tinh_so_nguoi: "",
  du_tinh_thoi_gian: "",
  phuong_tien_dung_cu: "",
  vat_tu: "",
  tckt: "",
  ket_qua: "",
  ghi_chu: ""
};

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

const splitLegacyBaoDam = (value = "") => {
  const text = String(value || "");
  const vatTuMatch = text.match(/vật tư\s*:\s*([^\n.]+)/i);
  const phuongTienMatch = text.match(/phương tiện dụng cụ\s*:\s*([^\n.]+)/i);

  return {
    phuong_tien_dung_cu: phuongTienMatch?.[1]?.trim() || "",
    vat_tu: vatTuMatch?.[1]?.trim() || ""
  };
};

function PhieuCongNgheBaoQuan({ user }) {
  const [equipment, setEquipment] = useState([]);
  const [forms, setForms] = useState([]);
  const [selectedForm, setSelectedForm] = useState(null);
  const [phieuForm, setPhieuForm] = useState(emptyPhieuForm);
  const [showPhieuForm, setShowPhieuForm] = useState(false);
  const [editingPhieuId, setEditingPhieuId] = useState(null);
  const [detailForm, setDetailForm] = useState(emptyDetailForm);
  const [editingDetailId, setEditingDetailId] = useState(null);
  const [search, setSearch] = useState("");
  const [equipmentPage, setEquipmentPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const role = normalizeRole(user?.ten_vai_tro);
  const isTruongNganh = role.includes("truong nganh");
  const canManage = isTruongNganh || role.includes("admin") || role.includes("quan tri");

  useEffect(() => {
    loadEquipment();
    loadForms();
  }, [user]);

  async function loadEquipment() {
    try {
      if (user?.nganh_id) {
        const res = await axios.get(`http://localhost:3000/api/trangbi/nganh/${user.nganh_id}`);
        setEquipment(res.data);
        return;
      }

      const res = await axios.get("http://localhost:3000/api/trangbi");
      setEquipment(res.data);
    } catch (err) {
      alert("Lỗi tải trang bị: " + (err.response?.data?.error || err.message));
    }
  }

  async function loadForms() {
    setLoading(true);
    try {
      const res = await axios.get(API_URL, {
        params: user?.nganh_id ? { nganh_id: user.nganh_id } : {}
      });
      setForms(res.data);
    } catch (err) {
      alert("Lỗi tải phiếu công nghệ: " + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  }

  async function loadFormDetail(phieuId) {
    try {
      const res = await axios.get(`${API_URL}/${phieuId}`);
      setSelectedForm(res.data);
      setShowPhieuForm(false);
      setEditingDetailId(null);
      setDetailForm(emptyDetailForm);
    } catch (err) {
      alert("Lỗi tải chi tiết phiếu: " + (err.response?.data?.error || err.message));
    }
  }

  const handlePhieuChange = (e) => {
    setPhieuForm({
      ...phieuForm,
      [e.target.name]: e.target.value
    });
  };

  const handleDetailChange = (e) => {
    const { name, value, type, checked } = e.target;
    setDetailForm({
      ...detailForm,
      [name]: type === "checkbox" ? checked : value
    });
  };

  const resetPhieuForm = () => {
    setPhieuForm(emptyPhieuForm);
    setEditingPhieuId(null);
    setShowPhieuForm(false);
    setSelectedForm(null);
  };

  const resetDetailForm = () => {
    setEditingDetailId(null);
    setDetailForm(emptyDetailForm);
  };

  const backToList = () => {
    setShowPhieuForm(false);
    setEditingPhieuId(null);
    setSelectedForm(null);
    setEditingDetailId(null);
    setPhieuForm(emptyPhieuForm);
    setDetailForm(emptyDetailForm);
  };

  const openCreatePhieu = (item) => {
    const nextCycle = getNextCycle(item.trang_bi_id);

    if (!nextCycle) {
      alert("Trang bị này đã có đủ phiếu Tuần, Tháng, Quý.");
      return;
    }

    setEditingPhieuId(null);
    setSelectedForm(null);
    resetDetailForm();
    setPhieuForm({
      ...emptyPhieuForm,
      trang_bi_id: String(item.trang_bi_id),
      chu_ky: nextCycle
    });
    setShowPhieuForm(true);
  };

  const openEditPhieu = (item) => {
    setEditingPhieuId(item.phieu_id);
    setSelectedForm(null);
    resetDetailForm();
    setPhieuForm({
      trang_bi_id: String(item.trang_bi_id),
      chu_ky: item.chu_ky || "Tuần",
      so_phieu: item.so_phieu || "",
      ten_phieu: item.ten_phieu || "PHIẾU CÔNG NGHỆ BQĐP - KSĐK",
      ghi_chu: item.ghi_chu || ""
    });
    setShowPhieuForm(true);
  };

  const handleSavePhieu = async (e) => {
    e.preventDefault();

    if (!canManage) {
      alert("Bạn không có quyền thao tác phiếu công nghệ.");
      return;
    }

    try {
      const payload = {
        ...phieuForm,
        trang_bi_id: Number(phieuForm.trang_bi_id)
      };

      const res = editingPhieuId
        ? await axios.put(`${API_URL}/${editingPhieuId}`, payload)
        : await axios.post(API_URL, payload);

      alert(editingPhieuId ? "Cập nhật phiếu công nghệ thành công" : "Tạo phiếu công nghệ thành công");
      resetPhieuForm();
      await loadForms();

      if (editingPhieuId) {
        loadFormDetail(editingPhieuId);
      } else if (res.data?.phieu_id) {
        loadFormDetail(res.data.phieu_id);
      }
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleDeletePhieu = async (item) => {
    if (!window.confirm(`Xóa phiếu ${item.so_phieu} - ${item.chu_ky}?`)) return;

    try {
      await axios.delete(`${API_URL}/${item.phieu_id}`);
      alert("Xóa phiếu công nghệ thành công");
      if (selectedForm?.phieu_id === item.phieu_id) {
        setSelectedForm(null);
      }
      loadForms();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleSubmitDetail = async (e) => {
    e.preventDefault();

    if (!selectedForm?.phieu_id) {
      alert("Vui lòng chọn hoặc tạo phiếu công nghệ trước.");
      return;
    }

    try {
      const payload = {
        ...detailForm,
        du_tinh_so_nguoi: detailForm.du_tinh_so_nguoi ? Number(detailForm.du_tinh_so_nguoi) : null,
        bao_dam: [
          detailForm.phuong_tien_dung_cu ? `Phương tiện dụng cụ: ${detailForm.phuong_tien_dung_cu}` : "",
          detailForm.vat_tu ? `Vật tư: ${detailForm.vat_tu}` : ""
        ].filter(Boolean).join("\n")
      };

      if (editingDetailId) {
        await axios.put(`${API_URL}/chitiet/${editingDetailId}`, payload);
        alert("Cập nhật dòng phiếu thành công");
      } else {
        await axios.post(`${API_URL}/${selectedForm.phieu_id}/chitiet`, payload);
        alert("Thêm dòng phiếu thành công");
      }

      resetDetailForm();
      loadFormDetail(selectedForm.phieu_id);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEditDetail = (item) => {
    const legacyBaoDam = splitLegacyBaoDam(item.bao_dam);

    setEditingDetailId(item.mau_detail_id);
    setDetailForm({
      stt: item.stt || "",
      is_nhom: Boolean(item.is_nhom),
      nhom_cong_viec: item.nhom_cong_viec || "",
      noi_dung_va_phuong_phap: item.noi_dung_va_phuong_phap || "",
      du_tinh_so_nguoi: item.du_tinh_so_nguoi || "",
      du_tinh_thoi_gian: item.du_tinh_thoi_gian || "",
      phuong_tien_dung_cu: item.phuong_tien_dung_cu || legacyBaoDam.phuong_tien_dung_cu,
      vat_tu: item.vat_tu || legacyBaoDam.vat_tu,
      tckt: item.tckt || "",
      ket_qua: item.ket_qua || "",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const handleDeleteDetail = async (item) => {
    if (!window.confirm("Xóa dòng phiếu công nghệ này?")) return;

    try {
      await axios.delete(`${API_URL}/chitiet/${item.mau_detail_id}`);
      alert("Xóa dòng phiếu thành công");
      loadFormDetail(selectedForm.phieu_id);
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const formsByEquipment = useMemo(() => {
    return forms.reduce((map, item) => {
      if (!map[item.trang_bi_id]) {
        map[item.trang_bi_id] = [];
      }

      map[item.trang_bi_id].push(item);
      return map;
    }, {});
  }, [forms]);

  const filteredEquipment = useMemo(() => {
    const keyword = search.toLowerCase().trim();
    if (!keyword) return equipment;

    return equipment.filter((item) => {
      const equipmentMatched = [
        item.ma_trang_bi,
        item.ten_trang_bi,
        item.loai_trang_bi,
        item.vi_tri_lap_dat
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword));

      const formMatched = (formsByEquipment[item.trang_bi_id] || []).some((formItem) =>
        [formItem.so_phieu, formItem.ten_phieu, formItem.chu_ky]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(keyword))
      );

      return equipmentMatched || formMatched;
    });
  }, [equipment, formsByEquipment, search]);

  const totalEquipmentPages = Math.ceil(filteredEquipment.length / EQUIPMENT_PER_PAGE) || 1;
  const pagedEquipment = filteredEquipment.slice(
    (equipmentPage - 1) * EQUIPMENT_PER_PAGE,
    equipmentPage * EQUIPMENT_PER_PAGE
  );

  const getNextCycle = (trangBiId) => {
    const existingCycles = new Set((formsByEquipment[trangBiId] || []).map((item) => item.chu_ky));
    return CYCLES.find((cycle) => !existingCycles.has(cycle)) || "";
  };

  return (
    <div className="tech-template-page">
      <div className="tech-template-header">
        <div>
          <h2>{selectedForm ? selectedForm.ten_phieu : "PHIẾU CÔNG NGHỆ BQĐP - KSĐK"}</h2>
          {selectedForm && (
            <p>
              {`Phiếu số ${selectedForm.so_phieu} - Chu kỳ ${selectedForm.chu_ky} - ${selectedForm.ma_trang_bi} ${selectedForm.ten_trang_bi}`}
            </p>
          )}
        </div>

        {showPhieuForm || selectedForm ? (
          <div className="tech-template-header-actions">
            {selectedForm && canManage && (
              <button type="button" className="edit-action" onClick={() => openEditPhieu(selectedForm)}>
                Sửa phiếu
              </button>
            )}
            <button type="button" className="secondary-action" onClick={backToList}>
              Quay lại danh sách trang bị
            </button>
          </div>
        ) : (
          <input
            className="tech-template-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setEquipmentPage(1);
            }}
            placeholder="Tìm số phiếu, trang bị, chu kỳ..."
          />
        )}
      </div>

      {!showPhieuForm && !selectedForm && (
      <div className="tech-template-card">
        <div className="tech-equipment-title">
          <div>
            <h3>Danh sách trang bị</h3>
          </div>
          {loading && <span>Đang tải...</span>}
        </div>

        <div className="tech-equipment-table-wrap">
          <table className="tech-equipment-table">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên trang bị</th>
                <th>Loại</th>
                <th>Vị trí</th>
                {canManage && <th>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {pagedEquipment.length > 0 ? (
                pagedEquipment.map((item) => {
                  const equipmentForms = formsByEquipment[item.trang_bi_id] || [];

                  return [
                      <tr key={`${item.trang_bi_id}-main`} className="equipment-main-row">
                        <td>{item.ma_trang_bi}</td>
                        <td>{item.ten_trang_bi}</td>
                        <td>{item.loai_trang_bi || "-"}</td>
                        <td>{item.vi_tri_lap_dat || "-"}</td>
                        {canManage && (
                          <td>
                            <button type="button" className="primary-action" onClick={() => openCreatePhieu(item)}>
                              Thêm phiếu
                            </button>
                          </td>
                        )}
                      </tr>,
                      <tr key={`${item.trang_bi_id}-tickets`} className="equipment-ticket-row">
                        <td colSpan={canManage ? "5" : "4"}>
                          <div className="equipment-ticket-row-inner">
                            <div className="technology-ticket-list">
                              {equipmentForms.length > 0 ? (
                                equipmentForms.map((formItem) => (
                                  <div
                                    key={formItem.phieu_id}
                                    className={`technology-ticket ${selectedForm?.phieu_id === formItem.phieu_id ? "active" : ""}`}
                                  >
                                    <button type="button" onClick={() => loadFormDetail(formItem.phieu_id)}>
                                      <strong>{formItem.so_phieu} - {formItem.chu_ky}</strong>
                                      <span>{formItem.ten_phieu}</span>
                                    </button>
                                    {canManage && (
                                      <div className="technology-ticket-actions">
                                        <button type="button" className="edit-action" onClick={() => openEditPhieu(formItem)}>Sửa</button>
                                        <button type="button" className="danger-action" onClick={() => handleDeletePhieu(formItem)}>Xóa</button>
                                      </div>
                                    )}
                                  </div>
                                ))
                              ) : (
                                <span className="no-ticket">Chưa có phiếu</span>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                  ];
                })
              ) : (
                <tr>
                  <td colSpan={canManage ? "5" : "4"} className="tech-template-empty">
                    Không tìm thấy trang bị phù hợp
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="tech-equipment-pagination">
          <button
            type="button"
            disabled={equipmentPage === 1}
            onClick={() => setEquipmentPage(equipmentPage - 1)}
          >
            Trước
          </button>
          <span>
            Trang {equipmentPage} / {totalEquipmentPages}
          </span>
          <button
            type="button"
            disabled={equipmentPage === totalEquipmentPages}
            onClick={() => setEquipmentPage(equipmentPage + 1)}
          >
            Sau
          </button>
        </div>
      </div>
      )}

      {canManage && showPhieuForm && (
        <div className="tech-template-card tech-template-form-page">
          <h3>{editingPhieuId ? "Sửa phiếu công nghệ" : "Thêm phiếu công nghệ"}</h3>
          <form className="tech-template-form" onSubmit={handleSavePhieu}>
            <label>
              Trang bị
              <select
                name="trang_bi_id"
                value={phieuForm.trang_bi_id}
                onChange={handlePhieuChange}
                required
                disabled={Boolean(editingPhieuId)}
              >
                <option value="">-- Chọn trang bị --</option>
                {equipment.map((item) => (
                  <option key={item.trang_bi_id} value={item.trang_bi_id}>
                    {item.ma_trang_bi} - {item.ten_trang_bi}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Chu kỳ
              <select name="chu_ky" value={phieuForm.chu_ky} onChange={handlePhieuChange}>
                {CYCLES.map((cycle) => (
                  <option key={cycle} value={cycle}>{cycle}</option>
                ))}
              </select>
            </label>

            <label>
              Số phiếu
              <input name="so_phieu" value={phieuForm.so_phieu} onChange={handlePhieuChange} placeholder="Ví dụ: 01" required />
            </label>

            <label>
              Tên phiếu
              <input name="ten_phieu" value={phieuForm.ten_phieu} onChange={handlePhieuChange} required />
            </label>

            <label className="form-wide">
              Ghi chú
              <input name="ghi_chu" value={phieuForm.ghi_chu} onChange={handlePhieuChange} placeholder="Ví dụ: Định vị vệ tinh KODEN 913" />
            </label>

            <div className="tech-template-actions form-wide">
              <button type="submit" className="primary-action">
                {editingPhieuId ? "Lưu phiếu" : "Thêm phiếu"}
              </button>
              <button type="button" className="secondary-action" onClick={resetPhieuForm}>Hủy</button>
            </div>
          </form>
        </div>
      )}

      {!showPhieuForm && selectedForm && (
        <div className="tech-template-card tech-template-detail-card">
          <div className="tech-template-table-wrap">
            <form onSubmit={handleSubmitDetail}>
              <table className="tech-template-table direct-entry-table">
                <thead>
                  <tr>
                    <th rowSpan="2">TT</th>
                    <th rowSpan="2">Nội dung công việc</th>
                    <th rowSpan="2">Số người</th>
                    <th rowSpan="2">Dự kiến thời gian (phút)</th>
                    <th colSpan="2">Bảo đảm</th>
                    <th rowSpan="2">TCKT</th>
                    <th rowSpan="2">Kết quả</th>
                    {canManage && <th rowSpan="2">Thao tác</th>}
                  </tr>
                  <tr>
                    <th>Phương tiện dụng cụ</th>
                    <th>Vật tư</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedForm.chi_tiet || []).length > 0 ? (
                    selectedForm.chi_tiet.map((item) => {
                      const legacyBaoDam = splitLegacyBaoDam(item.bao_dam);
                      return (
                        <tr key={item.mau_detail_id} className={item.is_nhom ? "group-row" : ""}>
                          <td>{item.stt}</td>
                          <td>{item.noi_dung_va_phuong_phap}</td>
                          <td>{item.du_tinh_so_nguoi || "-"}</td>
                          <td>{item.du_tinh_thoi_gian || "-"}</td>
                          <td>{item.phuong_tien_dung_cu || legacyBaoDam.phuong_tien_dung_cu || "-"}</td>
                          <td>{item.vat_tu || legacyBaoDam.vat_tu || "-"}</td>
                          <td>{item.tckt || "-"}</td>
                          <td>{item.ket_qua || "-"}</td>
                          {canManage && (
                            <td className="row-actions">
                              <button type="button" className="edit-action" onClick={() => handleEditDetail(item)}>Sửa</button>
                              <button type="button" className="danger-action" onClick={() => handleDeleteDetail(item)}>Xóa</button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={canManage ? "9" : "8"} className="tech-template-empty">
                        Chưa có nội dung công việc
                      </td>
                    </tr>
                  )}

                  {canManage && (
                    <tr className="entry-row">
                      <td>
                        <input name="stt" value={detailForm.stt} onChange={handleDetailChange} placeholder="I, 1..." required />
                        <label className="inline-check">
                          <input type="checkbox" name="is_nhom" checked={detailForm.is_nhom} onChange={handleDetailChange} />
                          Nhóm
                        </label>
                      </td>
                      <td>
                        <textarea name="noi_dung_va_phuong_phap" value={detailForm.noi_dung_va_phuong_phap} onChange={handleDetailChange} required />
                      </td>
                      <td>
                        <input type="number" name="du_tinh_so_nguoi" value={detailForm.du_tinh_so_nguoi} onChange={handleDetailChange} placeholder="01" />
                      </td>
                      <td>
                        <input name="du_tinh_thoi_gian" value={detailForm.du_tinh_thoi_gian} onChange={handleDetailChange} placeholder="05" />
                      </td>
                      <td>
                        <textarea name="phuong_tien_dung_cu" value={detailForm.phuong_tien_dung_cu} onChange={handleDetailChange} />
                      </td>
                      <td>
                        <textarea name="vat_tu" value={detailForm.vat_tu} onChange={handleDetailChange} />
                      </td>
                      <td>
                        <textarea name="tckt" value={detailForm.tckt} onChange={handleDetailChange} />
                      </td>
                      <td>
                        <textarea name="ket_qua" value={detailForm.ket_qua} onChange={handleDetailChange} />
                      </td>
                      <td className="row-actions">
                        <button type="submit" className="primary-action">{editingDetailId ? "Lưu" : "Thêm"}</button>
                        <button type="button" className="secondary-action" onClick={resetDetailForm}>Hủy</button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

export default PhieuCongNgheBaoQuan;
