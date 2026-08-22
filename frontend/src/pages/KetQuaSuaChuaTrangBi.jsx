import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./KetQuaSuaChuaTrangBi.css";

const API_URL = "http://localhost:3000/api/dennghisuachua";

const formatDateTimeVN = (value) => {
  if (!value) return "-";
  return new Date(value).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
};

const toLocalDateTimeInput = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  const timezoneOffset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - timezoneOffset).toISOString().slice(0, 16);
};

const createInitialForm = (pendingRegistration, trangBi) => {
  const request = pendingRegistration?.request;
  const detail = request?.details?.find(
    (item) => Number(item.trang_bi_id) === Number(trangBi?.trang_bi_id)
  ) || request?.details?.[0];

  if (!request || !detail) return null;

  const currentTime = toLocalDateTimeInput();
  return {
    request_id: request.request_id,
    detail_id: detail.detail_id,
    trang_bi_id: detail.trang_bi_id,
    tieu_de: request.tieu_de,
    phan_may: detail.ten_trang_bi || trangBi?.ten_trang_bi || "",
    cap_noi_dung_sua_chua: detail.noi_dung_kiem_tra || "",
    noi_don_vi_thuc_hien: request.dia_diem || "Tại đơn vị",
    thoi_diem_bat_dau: currentTime,
    thoi_diem_ket_thuc: currentTime,
    ket_qua_thong_so_chinh: "",
    tinh_trang_sau_sua_chua: "Tốt",
    ghi_chu: ""
  };
};

function KetQuaSuaChuaTrangBi({
  user,
  trangBi,
  pendingRegistration,
  onCancelRegistration,
  onRegistrationCompleted
}) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(() => createInitialForm(pendingRegistration, trangBi));

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      if (!trangBi?.trang_bi_id) return;

      setLoading(true);
      setError("");
      try {
        const response = await axios.get(
          `${API_URL}/trang-bi/${trangBi.trang_bi_id}/ket-qua`
        );
        if (active) setResults(Array.isArray(response.data) ? response.data : []);
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.error || requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [trangBi?.trang_bi_id, reloadKey]);

  const filteredResults = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return results;

    return results.filter((item) => [
      item.phan_may,
      item.cap_noi_dung_sua_chua,
      item.noi_don_vi_thuc_hien,
      item.ket_qua_thong_so_chinh,
      item.tinh_trang_sau_sua_chua,
      item.ghi_chu,
      item.nguoi_dang_ky
    ].filter(Boolean).some((value) => String(value).toLowerCase().includes(keyword)));
  }, [results, search]);

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  };

  const submitResult = async (event) => {
    event.preventDefault();
    if (!form) return;

    const requiredValues = [
      form.phan_may,
      form.cap_noi_dung_sua_chua,
      form.noi_don_vi_thuc_hien,
      form.thoi_diem_bat_dau,
      form.thoi_diem_ket_thuc,
      form.ket_qua_thong_so_chinh,
      form.tinh_trang_sau_sua_chua
    ];

    if (requiredValues.some((value) => !String(value || "").trim())) {
      setError("Vui lòng nhập đầy đủ các nội dung bắt buộc.");
      return;
    }

    if (new Date(form.thoi_diem_bat_dau) > new Date(form.thoi_diem_ket_thuc)) {
      setError("Thời gian kết thúc không được trước thời gian bắt đầu.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const response = await axios.put(`${API_URL}/${form.request_id}/hoan-thanh`, {
        nguoi_hoan_thanh_id: user.user_id,
        ket_qua_chi_tiet: [{
          detail_id: form.detail_id,
          trang_bi_id: form.trang_bi_id,
          phan_may: form.phan_may.trim(),
          cap_noi_dung_sua_chua: form.cap_noi_dung_sua_chua.trim(),
          noi_don_vi_thuc_hien: form.noi_don_vi_thuc_hien.trim(),
          thoi_diem_bat_dau: form.thoi_diem_bat_dau,
          thoi_diem_ket_thuc: form.thoi_diem_ket_thuc,
          ket_qua_thong_so_chinh: form.ket_qua_thong_so_chinh.trim(),
          tinh_trang_sau_sua_chua: form.tinh_trang_sau_sua_chua.trim(),
          ghi_chu: form.ghi_chu.trim()
        }]
      });

      setNotice(response.data.message || "Đã lưu kết quả sửa chữa.");
      setForm(null);
      setReloadKey((value) => value + 1);
      onRegistrationCompleted?.();
    } catch (requestError) {
      setError(requestError.response?.data?.error || requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="equipment-repair-result-page">
      {form && (
        <div className="equipment-repair-entry-card">
          <div className="equipment-repair-section-title">
            <div>
              <h3>Đăng ký kết quả sửa chữa</h3>
              <p>{form.tieu_de}</p>
            </div>
            <span>Các ô có dấu * là bắt buộc</span>
          </div>

          <form className="equipment-repair-entry-form" onSubmit={submitResult}>
            <label>
              <span>Phần máy *</span>
              <input value={form.phan_may} onChange={(event) => updateForm("phan_may", event.target.value)} disabled={submitting} />
            </label>
            <label className="equipment-repair-wide-field">
              <span>Cấp, nội dung sửa chữa *</span>
              <input value={form.cap_noi_dung_sua_chua} onChange={(event) => updateForm("cap_noi_dung_sua_chua", event.target.value)} disabled={submitting} />
            </label>
            <label>
              <span>Nơi, đơn vị thực hiện *</span>
              <input value={form.noi_don_vi_thuc_hien} onChange={(event) => updateForm("noi_don_vi_thuc_hien", event.target.value)} disabled={submitting} />
            </label>
            <label>
              <span>Tình trạng sau sửa chữa *</span>
              <select value={form.tinh_trang_sau_sua_chua} onChange={(event) => updateForm("tinh_trang_sau_sua_chua", event.target.value)} disabled={submitting}>
                <option value="Tốt">Tốt</option>
                <option value="Bình thường">Bình thường</option>
                <option value="Cần tiếp tục theo dõi">Cần tiếp tục theo dõi</option>
              </select>
            </label>
            <label>
              <span>Thời điểm bắt đầu *</span>
              <input type="datetime-local" value={form.thoi_diem_bat_dau} onChange={(event) => updateForm("thoi_diem_bat_dau", event.target.value)} disabled={submitting} />
            </label>
            <label>
              <span>Thời điểm kết thúc *</span>
              <input type="datetime-local" value={form.thoi_diem_ket_thuc} onChange={(event) => updateForm("thoi_diem_ket_thuc", event.target.value)} disabled={submitting} />
            </label>
            <label className="equipment-repair-result-field">
              <span>Kết quả sửa chữa (thông số chính) *</span>
              <textarea rows="2" value={form.ket_qua_thong_so_chinh} onChange={(event) => updateForm("ket_qua_thong_so_chinh", event.target.value)} disabled={submitting} />
            </label>
            <label className="equipment-repair-note-field">
              <span>Ghi chú</span>
              <input value={form.ghi_chu} onChange={(event) => updateForm("ghi_chu", event.target.value)} disabled={submitting} />
            </label>
            <div className="equipment-repair-entry-actions">
              <button type="submit" disabled={submitting}>{submitting ? "Đang lưu..." : "Lưu kết quả & hoàn thành"}</button>
              <button type="button" onClick={onCancelRegistration} disabled={submitting}>Hủy</button>
            </div>
          </form>

          {error && <div className="equipment-repair-form-error" role="alert">{error}</div>}
        </div>
      )}

      {notice && <div className="equipment-repair-success" role="status">{notice}</div>}

      <div className="equipment-repair-history-card">
        <div className="equipment-repair-history-header">
          <div>
            <h3>Lịch sử đăng ký kết quả sửa chữa</h3>
            <p>{trangBi.ma_trang_bi} - {trangBi.ten_trang_bi}</p>
          </div>
          <div className="equipment-repair-history-tools">
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm nội dung, đơn vị, kết quả..." />
            <span>{filteredResults.length} lần đăng ký</span>
          </div>
        </div>

        {error && !form && (
          <div className="equipment-repair-result-error" role="alert">
            <span>Không thể tải kết quả: {error}</span>
            <button type="button" onClick={() => setReloadKey((value) => value + 1)}>Thử lại</button>
          </div>
        )}
        {!error && loading && <div className="equipment-repair-result-empty">Đang tải lịch sử đăng ký...</div>}
        {!error && !loading && filteredResults.length === 0 && (
          <div className="equipment-repair-result-empty">
            <strong>Chưa có kết quả sửa chữa</strong>
            <span>Các lần đăng ký sau khi hoàn thành sửa chữa sẽ xuất hiện tại đây.</span>
          </div>
        )}

        {!error && !loading && filteredResults.length > 0 && (
          <div className="equipment-repair-result-table-wrap">
            <table className="equipment-repair-result-table">
              <thead>
                <tr>
                  <th>STT</th><th>Phần máy</th><th>Cấp, nội dung sửa chữa</th><th>Nơi, đơn vị thực hiện</th>
                  <th>Thời điểm sửa chữa</th><th>Kết quả sửa chữa</th><th>Người đăng ký</th><th>Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {filteredResults.map((item, index) => (
                  <tr key={item.registration_id}>
                    <td>{index + 1}</td>
                    <td>{item.phan_may}</td>
                    <td>{item.cap_noi_dung_sua_chua}</td>
                    <td>{item.noi_don_vi_thuc_hien}</td>
                    <td><small>Bắt đầu: {formatDateTimeVN(item.thoi_diem_bat_dau)}</small><small>Kết thúc: {formatDateTimeVN(item.thoi_diem_ket_thuc)}</small></td>
                    <td><span>{item.ket_qua_thong_so_chinh}</span><b>{item.tinh_trang_sau_sua_chua}</b></td>
                    <td><span>{item.nguoi_dang_ky || `#${item.nguoi_dang_ky_id}`}</span><small>{formatDateTimeVN(item.ngay_dang_ky)}</small></td>
                    <td>{item.ghi_chu || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default KetQuaSuaChuaTrangBi;
