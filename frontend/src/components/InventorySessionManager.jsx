import { useEffect, useState } from "react";
import axios from "axios";

const API_URL = "http://localhost:3000/api/kiemke";
const numberFields = [
  "so_luong_so_sach",
  "so_luong_thuc_te",
  "cap_1",
  "cap_2",
  "cap_3",
  "cap_4",
  "cap_5"
];

const formatDateVN = (value) => {
  if (!value) return "-";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
};

function InventorySessionManager({ user, defaultDates, onFinalized }) {
  const [sessions, setSessions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [rows, setRows] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    ma_dot: "",
    ten_dot: "",
    tu_ngay: defaultDates.tu_ngay,
    den_ngay: defaultDates.den_ngay,
    ghi_chu: ""
  });

  const requestConfig = {
    headers: {
      Authorization: `Bearer ${user.session_token}`
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadSessions = async () => {
      await Promise.resolve();
      try {
        const response = await axios.get(API_URL, {
          headers: {
            Authorization: `Bearer ${user.session_token}`
          }
        });
        if (!cancelled) {
          setSessions(response.data);
          setError("");
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError.response?.data?.error ||
            "Không thể tải danh sách đợt kiểm kê."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadSessions();
    return () => {
      cancelled = true;
    };
  }, [refreshKey, user.session_token]);

  const openSession = async (sessionId) => {
    setLoading(true);
    setError("");
    try {
      const response = await axios.get(
        `${API_URL}/${sessionId}/danhsach-trangbi`,
        requestConfig
      );
      setSelected(response.data.session);
      setRows(response.data.equipment);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
        "Không thể tải số liệu của đợt kiểm kê."
      );
    } finally {
      setLoading(false);
    }
  };

  const createSession = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await axios.post(API_URL, form, requestConfig);
      setShowCreate(false);
      setRefreshKey((current) => current + 1);
      setForm((current) => ({
        ...current,
        ma_dot: "",
        ten_dot: "",
        ghi_chu: ""
      }));
      await openSession(response.data.dot_kiem_ke_id);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
        "Không thể tạo đợt kiểm kê."
      );
    } finally {
      setLoading(false);
    }
  };

  const updateRow = (equipmentId, field, value) => {
    setRows((current) =>
      current.map((row) => {
        if (row.trang_bi_id !== equipmentId) return row;
        return {
          ...row,
          [field]: numberFields.includes(field)
            ? Math.max(0, Number(value || 0))
            : value
        };
      })
    );
  };

  const saveRow = async (row) => {
    setLoading(true);
    setError("");
    try {
      await axios.put(
        `${API_URL}/${selected.dot_kiem_ke_id}/chitiet`,
        {
          trang_bi_id: row.trang_bi_id,
          don_vi_tinh: row.don_vi_tinh,
          so_luong_so_sach: row.so_luong_so_sach,
          so_luong_thuc_te: row.so_luong_thuc_te,
          cap_1: row.cap_1,
          cap_2: row.cap_2,
          cap_3: row.cap_3,
          cap_4: row.cap_4,
          cap_5: row.cap_5,
          thuyet_minh: row.thuyet_minh
        },
        requestConfig
      );
      await openSession(selected.dot_kiem_ke_id);
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
        "Không thể lưu dòng kiểm kê."
      );
    } finally {
      setLoading(false);
    }
  };

  const finalizeSession = async () => {
    const confirmed = window.confirm(
      "Sau khi chốt, số liệu không thể sửa và sẽ được dùng để xuất biểu mẫu chính thức. Tiếp tục?"
    );
    if (!confirmed) return;

    setLoading(true);
    setError("");
    try {
      await axios.put(
        `${API_URL}/${selected.dot_kiem_ke_id}/chot`,
        {},
        requestConfig
      );
      await openSession(selected.dot_kiem_ke_id);
      setRefreshKey((current) => current + 1);
      onFinalized();
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
        "Không thể chốt đợt kiểm kê."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <details className="inventory-manager">
      <summary>
        <span>
          <strong>Quản lý đợt kiểm kê</strong>
          <small>Tạo đợt, nhập số liệu và chốt trước khi xuất chính thức</small>
        </span>
        <span>{sessions.length} đợt</span>
      </summary>

      <div className="inventory-manager-body">
        {error && <div className="report-alert">{error}</div>}

        <div className="inventory-manager-toolbar">
          <div className="inventory-session-list">
            {sessions.map((session) => (
              <button
                type="button"
                className={
                  selected?.dot_kiem_ke_id === session.dot_kiem_ke_id
                    ? "active"
                    : ""
                }
                key={session.dot_kiem_ke_id}
                onClick={() => openSession(session.dot_kiem_ke_id)}
              >
                <strong>{session.ma_dot}</strong>
                <span>{session.ten_dot}</span>
                <small>
                  {session.trang_thai} · {formatDateVN(session.tu_ngay)}–
                  {formatDateVN(session.den_ngay)}
                </small>
              </button>
            ))}
            {!loading && sessions.length === 0 && (
              <p>Chưa có đợt kiểm kê trong phạm vi này.</p>
            )}
          </div>

          <button
            type="button"
            className="create-inventory-btn"
            onClick={() => setShowCreate((current) => !current)}
          >
            {showCreate ? "Đóng biểu mẫu" : "+ Tạo đợt kiểm kê"}
          </button>
        </div>

        {showCreate && (
          <form className="inventory-create-form" onSubmit={createSession}>
            <label>
              Mã đợt
              <input
                value={form.ma_dot}
                onChange={(event) =>
                  setForm((current) => ({ ...current, ma_dot: event.target.value }))
                }
                placeholder="VD: KK-2026-01"
                required
              />
            </label>
            <label className="wide-field">
              Tên đợt
              <input
                value={form.ten_dot}
                onChange={(event) =>
                  setForm((current) => ({ ...current, ten_dot: event.target.value }))
                }
                placeholder="Kiểm kê 6 tháng đầu năm 2026"
                required
              />
            </label>
            <label>
              Từ ngày
              <input
                type="date"
                value={form.tu_ngay}
                onChange={(event) =>
                  setForm((current) => ({ ...current, tu_ngay: event.target.value }))
                }
                required
              />
            </label>
            <label>
              Đến ngày
              <input
                type="date"
                value={form.den_ngay}
                onChange={(event) =>
                  setForm((current) => ({ ...current, den_ngay: event.target.value }))
                }
                required
              />
            </label>
            <label className="wide-field">
              Ghi chú
              <input
                value={form.ghi_chu}
                onChange={(event) =>
                  setForm((current) => ({ ...current, ghi_chu: event.target.value }))
                }
              />
            </label>
            <button type="submit" disabled={loading}>Tạo đợt nháp</button>
          </form>
        )}

        {selected && (
          <section className="inventory-entry">
            <div className="inventory-entry-heading">
              <div>
                <h4>{selected.ten_dot}</h4>
                <p>
                  {selected.ma_dot} · Trạng thái: <strong>{selected.trang_thai}</strong>
                </p>
              </div>
              {selected.trang_thai !== "Đã chốt" && (
                <button
                  type="button"
                  className="finalize-inventory-btn"
                  onClick={finalizeSession}
                  disabled={loading}
                >
                  Chốt đợt kiểm kê
                </button>
              )}
            </div>

            <div className="inventory-entry-table-wrap">
              <table className="inventory-entry-table">
                <thead>
                  <tr>
                    <th>Trang bị</th>
                    <th>ĐVT</th>
                    <th>Sổ sách</th>
                    <th>Thực tế</th>
                    <th>C1</th>
                    <th>C2</th>
                    <th>C3</th>
                    <th>C4</th>
                    <th>C5</th>
                    <th>Kiểm tra cân</th>
                    <th>Thuyết minh</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const gradeTotal =
                      Number(row.cap_1) +
                      Number(row.cap_2) +
                      Number(row.cap_3) +
                      Number(row.cap_4) +
                      Number(row.cap_5);
                    const balanced = gradeTotal === Number(row.so_luong_thuc_te);
                    const readOnly = selected.trang_thai === "Đã chốt";

                    return (
                      <tr key={row.trang_bi_id}>
                        <td>
                          <strong>{row.ma_trang_bi}</strong>
                          <span>{row.ten_trang_bi}</span>
                        </td>
                        <td>
                          <input
                            value={row.don_vi_tinh}
                            onChange={(event) =>
                              updateRow(row.trang_bi_id, "don_vi_tinh", event.target.value)
                            }
                            disabled={readOnly}
                          />
                        </td>
                        {numberFields.map((field) => (
                          <td key={field}>
                            <input
                              type="number"
                              min="0"
                              value={row[field]}
                              onChange={(event) =>
                                updateRow(row.trang_bi_id, field, event.target.value)
                              }
                              disabled={readOnly}
                            />
                          </td>
                        ))}
                        <td>
                          <span className={`balance-chip ${balanced ? "ok" : "error"}`}>
                            {gradeTotal}/{row.so_luong_thuc_te}
                          </span>
                        </td>
                        <td>
                          <input
                            value={row.thuyet_minh}
                            onChange={(event) =>
                              updateRow(row.trang_bi_id, "thuyet_minh", event.target.value)
                            }
                            disabled={readOnly}
                          />
                        </td>
                        <td>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => saveRow(row)}
                              disabled={loading}
                            >
                              Lưu
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </details>
  );
}

export default InventorySessionManager;
