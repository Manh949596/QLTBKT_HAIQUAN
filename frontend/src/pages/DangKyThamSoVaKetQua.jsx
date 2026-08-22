import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useCallback } from "react";

const API_URL = "http://localhost:3000/api";
const RECENT_MEASUREMENT_DATE_LIMIT = 4;

const emptyForm = {
  ten_tham_so: "",
  don_vi_do: "",
  gia_tri_theo_tinh_nang: "",
  ghi_chu: ""
};

function getLocalDate() {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function formatDateInput(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function formatDateVN(value) {
  const dateValue = formatDateInput(value);
  if (!dateValue) return "";
  const [, month, day] = dateValue.split("-");
  return `${day}/${month}`;
}

function formatHistoryDateVN(value) {
  const dateValue = formatDateInput(value);
  if (!dateValue) return "";
  const [year, month, day] = dateValue.split("-");
  return `${day}/${month}/${year}`;
}

function buildMeasurementMap(items) {
  return items.reduce((map, item) => {
    const dateValue = formatDateInput(item.ngay_do);
    const key = `${item.thong_so_id}_${dateValue}`;

    if (!map[key]) {
      map[key] = item;
    }

    return map;
  }, {});
}

function DangKyThamSoVaKetQua({ user, trangBi }) {
  const [thongSo, setThongSo] = useState([]);
  const [ketQuaDo, setKetQuaDo] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [measurementDrafts, setMeasurementDrafts] = useState({});
  const [showMeasurementHistory, setShowMeasurementHistory] = useState(false);
  const [historyFromDate, setHistoryFromDate] = useState("");
  const [historyToDate, setHistoryToDate] = useState("");
  const [loading, setLoading] = useState(false);
  const loginDate = formatDateInput(user?.ngay_dang_nhap) || getLocalDate();

  const measurementMap = useMemo(
    () => buildMeasurementMap(ketQuaDo),
    [ketQuaDo]
  );

  const recordedMeasurementDates = useMemo(
    () => Array.from(
      new Set(
        ketQuaDo
          .map((item) => formatDateInput(item.ngay_do))
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b)),
    [ketQuaDo]
  );

  const recentMeasurementDates = useMemo(
    () => [
      ...recordedMeasurementDates
        .filter((dateValue) => dateValue < loginDate)
        .slice(-(RECENT_MEASUREMENT_DATE_LIMIT - 1)),
      loginDate
    ],
    [loginDate, recordedMeasurementDates]
  );

  const historyMeasurementDates = useMemo(
    () => recordedMeasurementDates.filter((dateValue) =>
      (!historyFromDate || dateValue >= historyFromDate)
      && (!historyToDate || dateValue <= historyToDate)
    ),
    [historyFromDate, historyToDate, recordedMeasurementDates]
  );

  const displayedMeasurementDates = showMeasurementHistory
    ? historyMeasurementDates
    : recentMeasurementDates;

  const loadData = useCallback(async () => {
    if (!user?.user_id || !trangBi?.trang_bi_id) return;

    setLoading(true);

    try {
      const params = { user_id: user.user_id };
      const [thongSoRes, ketQuaRes] = await Promise.all([
        axios.get(`${API_URL}/thongsokythuat/trangbi/${trangBi.trang_bi_id}`, { params }),
        axios.get(`${API_URL}/landothongso/trangbi/${trangBi.trang_bi_id}`, { params })
      ]);

      setThongSo(thongSoRes.data);
      setKetQuaDo(ketQuaRes.data);
      setMeasurementDrafts(
        ketQuaRes.data.reduce((drafts, item) => {
          if (formatDateInput(item.ngay_do) === loginDate && drafts[item.thong_so_id] === undefined) {
            drafts[item.thong_so_id] = item.gia_tri_do || "";
          }

          return drafts;
        }, {})
      );
    } catch (err) {
      alert(err.response?.data?.error || "Không thể tải tham số và kết quả đo.");
    } finally {
      setLoading(false);
    }
  }, [loginDate, trangBi, user]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadData]);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const submitThongSo = async (e) => {
    e.preventDefault();

    try {
      const payload = {
        ...form,
        user_id: user.user_id,
        trang_bi_id: trangBi.trang_bi_id
      };

      if (editingId) {
        await axios.put(`${API_URL}/thongsokythuat/${editingId}`, payload);
        alert("Cập nhật thông số kỹ thuật thành công");
      } else {
        await axios.post(`${API_URL}/thongsokythuat`, payload);
        alert("Thêm thông số kỹ thuật thành công");
      }

      resetForm();
      loadData();
    } catch (err) {
      alert(err.response?.data?.error || "Không thể lưu thông số kỹ thuật.");
    }
  };

  const editThongSo = (item) => {
    setEditingId(item.thong_so_id);
    setForm({
      ten_tham_so: item.ten_tham_so || "",
      don_vi_do: item.don_vi_do || "",
      gia_tri_theo_tinh_nang: item.gia_tri_theo_tinh_nang || "",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const deleteThongSo = async (id) => {
    if (!window.confirm("Bạn có chắc muốn xóa thông số này không?")) return;

    try {
      await axios.delete(`${API_URL}/thongsokythuat/${id}`, {
        data: { user_id: user.user_id }
      });
      resetForm();
      loadData();
      alert("Xóa thông số kỹ thuật thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể xóa thông số kỹ thuật.");
    }
  };

  const handleMeasurementChange = (thongSoId, value) => {
    setMeasurementDrafts({
      ...measurementDrafts,
      [thongSoId]: value
    });
  };

  const saveTodayMeasurement = async (item) => {
    const value = measurementDrafts[item.thong_so_id];

    if (!String(value ?? "").trim()) {
      alert("Vui lòng nhập giá trị đo thực tế.");
      return;
    }

    try {
      await axios.post(`${API_URL}/landothongso/today`, {
        user_id: user.user_id,
        thong_so_id: item.thong_so_id,
        ngay_do: loginDate,
        gia_tri_do: value
      });

      loadData();
      alert("Lưu giá trị đo thực tế thành công");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể lưu giá trị đo thực tế.");
    }
  };

  return (
    <div className="technical-registration">
      <div className="technical-heading">
        <div>
          <h3>{"ĐĂNG KÝ THAM SỐ KỸ - CHIẾN THUẬT CỦA MÁY"}</h3>
          <p>{trangBi.ma_trang_bi} - {trangBi.ten_trang_bi}</p>
        </div>

        {loading && <span className="technical-loading">{"Đang tải..."}</span>}
      </div>

      <section className="technical-section">
        <form className="technical-form" onSubmit={submitThongSo}>
          <div className="form-group">
            <label>{"Tên tham số"}</label>
            <input
              name="ten_tham_so"
              value={form.ten_tham_so}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label>{"Đơn vị đo"}</label>
            <input
              name="don_vi_do"
              value={form.don_vi_do}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label>{"Giá trị theo tính năng"}</label>
            <input
              name="gia_tri_theo_tinh_nang"
              value={form.gia_tri_theo_tinh_nang}
              onChange={handleChange}
            />
          </div>

          <div className="form-group technical-note">
            <label>{"Ghi chú"}</label>
            <input
              name="ghi_chu"
              value={form.ghi_chu}
              onChange={handleChange}
            />
          </div>

          <div className="form-actions">
            <button type="submit" className="save-btn">
              {editingId ? "Lưu cập nhật" : "Thêm thông số"}
            </button>
            <button type="button" className="cancel-btn" onClick={resetForm}>
              {"Hủy"}
            </button>
          </div>
        </form>

        <div className="measurement-history-toolbar">
          <div className="measurement-history-summary">
            <strong>
              {showMeasurementHistory
                ? "Lịch sử ngày đăng ký"
                : "4 ngày đăng ký gần nhất"}
            </strong>
            <span>
              {showMeasurementHistory
                ? `${historyMeasurementDates.length}/${recordedMeasurementDates.length} ngày đã lưu`
                : "Gồm ngày đăng nhập và tối đa 3 ngày đã lưu trước đó"}
            </span>
          </div>

          <button
            type="button"
            className="measurement-history-toggle"
            aria-pressed={showMeasurementHistory}
            onClick={() => setShowMeasurementHistory((current) => !current)}
          >
            {showMeasurementHistory ? "Quay lại 4 ngày gần nhất" : "Xem lịch sử"}
          </button>
        </div>

        {showMeasurementHistory && (
          <div className="measurement-history-filters">
            <label>
              <span>Từ ngày</span>
              <input
                type="date"
                value={historyFromDate}
                max={historyToDate || undefined}
                onChange={(event) => setHistoryFromDate(event.target.value)}
              />
            </label>

            <label>
              <span>Đến ngày</span>
              <input
                type="date"
                value={historyToDate}
                min={historyFromDate || undefined}
                onChange={(event) => setHistoryToDate(event.target.value)}
              />
            </label>

            <button
              type="button"
              className="measurement-history-clear"
              disabled={!historyFromDate && !historyToDate}
              onClick={() => {
                setHistoryFromDate("");
                setHistoryToDate("");
              }}
            >
              Xóa lọc
            </button>
          </div>
        )}

        <div className="technical-table">
          <table className="measurement-matrix-table">
            <thead>
              <tr>
                <th>TT</th>
                <th>{"THAM SỐ"}</th>
                <th>{"Đơn vị đo"}</th>
                <th>{"Giá trị theo tính năng"}</th>
                {displayedMeasurementDates.map((dateValue) => (
                  <th key={dateValue}>
                    {"Ngày"}{" "}
                    {showMeasurementHistory
                      ? formatHistoryDateVN(dateValue)
                      : formatDateVN(dateValue)}
                  </th>
                ))}
                <th>{"Thao tác"}</th>
              </tr>
            </thead>

            <tbody>
              {thongSo.length > 0 ? (
                thongSo.map((item, index) => (
                  <tr key={item.thong_so_id}>
                    <td>{index + 1}</td>
                    <td>{item.ten_tham_so}</td>
                    <td>{item.don_vi_do || "-"}</td>
                    <td>{item.gia_tri_theo_tinh_nang || "-"}</td>
                    {displayedMeasurementDates.map((dateValue) => {
                      const measurement = measurementMap[`${item.thong_so_id}_${dateValue}`];
                      const isLoginDate = dateValue === loginDate;

                      return (
                        <td
                          key={`${item.thong_so_id}_${dateValue}`}
                          className={isLoginDate ? "today-measure-cell" : ""}
                        >
                          {isLoginDate ? (
                            <div className="measure-inline-editor">
                              <input
                                value={measurementDrafts[item.thong_so_id] || ""}
                                onChange={(e) => handleMeasurementChange(item.thong_so_id, e.target.value)}
                                placeholder={"Nhập giá trị"}
                              />
                              <button
                                type="button"
                                className="save-measure-btn"
                                onClick={() => saveTodayMeasurement(item)}
                              >
                                {"Lưu"}
                              </button>
                            </div>
                          ) : (
                            measurement?.gia_tri_do || "-"
                          )}
                        </td>
                      );
                    })}
                    <td>
                      <button className="edit-btn" onClick={() => editThongSo(item)}>{"Sửa"}</button>
                      <button className="lock-btn" onClick={() => deleteThongSo(item.thong_so_id)}>{"Xóa"}</button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5 + displayedMeasurementDates.length} className="empty-row">
                    {"Chưa có thông số kỹ thuật"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default DangKyThamSoVaKetQua;
