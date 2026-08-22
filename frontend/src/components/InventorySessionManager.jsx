import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import InventoryPrintSheet from "./InventoryPrintSheet";

const API_URL = "http://localhost:3000/api/kiemke";
const numberFields = ["so_luong_so_sach", "so_luong_thuc_te"];
const equipmentGrades = [1, 2, 3, 4, 5];

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();

const formatDateVN = (value) => {
  if (!value) return "-";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
};

const getDeadlineStatus = (value, completed = false) => {
  const dateText = String(value || "").slice(0, 10);
  if (!dateText) {
    return { tone: "missing", label: "Chưa chọn hạn hoàn thành" };
  }

  if (completed) {
    return {
      tone: "complete",
      label: `Hạn hoàn thành ${formatDateVN(dateText)} · Đã hoàn thành`
    };
  }

  const [year, month, day] = dateText.split("-").map(Number);
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const deadlineUtc = Date.UTC(year, month - 1, day);
  const remainingDays = Math.round((deadlineUtc - todayUtc) / 86400000);

  if (remainingDays < 0) {
    return {
      tone: "overdue",
      label: `Quá hạn ${Math.abs(remainingDays)} ngày · Hạn ${formatDateVN(dateText)}`
    };
  }
  if (remainingDays === 0) {
    return { tone: "warning", label: `Hết hạn hôm nay · ${formatDateVN(dateText)}` };
  }
  if (remainingDays <= 3) {
    return {
      tone: "warning",
      label: `Còn ${remainingDays} ngày · Hạn ${formatDateVN(dateText)}`
    };
  }
  return {
    tone: "active",
    label: `Hạn hoàn thành: ${formatDateVN(dateText)}`
  };
};

function InventorySessionManager({
  user,
  defaultDates,
  focusSessionId,
  onFocusHandled,
  onFinalized
}) {
  const [sessions, setSessions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [rows, setRows] = useState([]);
  const [workflow, setWorkflow] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [managerOpen, setManagerOpen] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const handledFocusRef = useRef(null);
  const [form, setForm] = useState({
    ma_dot: "",
    ten_dot: "",
    tu_ngay: defaultDates.tu_ngay,
    den_ngay: defaultDates.den_ngay,
    han_hoan_thanh: "",
    ghi_chu: ""
  });

  const role = normalizeRole(user?.ten_vai_tro);
  const isAdmin = role.includes("quan tri");
  const isTechnician = role.includes("nhan vien ky thuat");
  const requestConfig = useMemo(
    () => ({
      headers: {
        Authorization: `Bearer ${user.session_token}`
      }
    }),
    [user.session_token]
  );

  const openSession = useCallback(
    async (sessionId) => {
      setLoading(true);
      setError("");
      setMessage("");
      try {
        const response = await axios.get(
          `${API_URL}/${sessionId}/danhsach-trangbi`,
          requestConfig
        );
        setSelected(response.data.session);
        setRows(response.data.equipment);
        setWorkflow(response.data.workflow);
        setPermissions(response.data.permissions || {});
      } catch (requestError) {
        setError(
          requestError.response?.data?.error ||
            "Không thể tải số liệu của đợt kiểm kê."
        );
      } finally {
        setLoading(false);
      }
    },
    [requestConfig]
  );

  useEffect(() => {
    let cancelled = false;

    const loadSessions = async () => {
      await Promise.resolve();
      try {
        const response = await axios.get(API_URL, requestConfig);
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
  }, [refreshKey, requestConfig]);

  useEffect(() => {
    const numericFocusId = Number(focusSessionId);
    if (
      numericFocusId > 0 &&
      handledFocusRef.current !== numericFocusId &&
      sessions.some((session) => session.dot_kiem_ke_id === numericFocusId)
    ) {
      handledFocusRef.current = numericFocusId;
      setManagerOpen(true);
      openSession(numericFocusId);
      onFocusHandled?.();
    }
  }, [focusSessionId, onFocusHandled, openSession, sessions]);

  const createSession = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = editingSessionId
        ? await axios.put(
            `${API_URL}/${editingSessionId}`,
            form,
            requestConfig
          )
        : await axios.post(API_URL, form, requestConfig);
      setShowCreate(false);
      setEditingSessionId(null);
      setRefreshKey((current) => current + 1);
      setForm((current) => ({
        ...current,
        ma_dot: "",
        ten_dot: "",
        han_hoan_thanh: "",
        ghi_chu: ""
      }));
      await openSession(
        editingSessionId || response.data.dot_kiem_ke_id
      );
      setMessage(response.data.message);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Không thể tạo đợt kiểm kê."
      );
    } finally {
      setLoading(false);
    }
  };

  const startEditingSession = () => {
    setEditingSessionId(selected.dot_kiem_ke_id);
    setForm({
      ma_dot: selected.ma_dot || "",
      ten_dot: selected.ten_dot || "",
      tu_ngay: String(selected.tu_ngay || "").slice(0, 10),
      den_ngay: String(selected.den_ngay || "").slice(0, 10),
      han_hoan_thanh: String(selected.han_hoan_thanh || "").slice(0, 10),
      ghi_chu: selected.ghi_chu || ""
    });
    setShowCreate(true);
  };

  const closeSessionForm = () => {
    setShowCreate(false);
    setEditingSessionId(null);
    setForm({
      ma_dot: "",
      ten_dot: "",
      tu_ngay: defaultDates.tu_ngay,
      den_ngay: defaultDates.den_ngay,
      han_hoan_thanh: "",
      ghi_chu: ""
    });
  };

  const deleteSession = async () => {
    const confirmed = window.confirm(
      `Xóa đợt nháp ${selected.ma_dot}? Thao tác này không thể hoàn tác.`
    );
    if (!confirmed) return;

    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await axios.delete(
        `${API_URL}/${selected.dot_kiem_ke_id}`,
        requestConfig
      );
      setSelected(null);
      setRows([]);
      setWorkflow(null);
      setPermissions({});
      closeSessionForm();
      setRefreshKey((current) => current + 1);
      setMessage(response.data.message);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          "Không thể xóa đợt kiểm kê."
      );
    } finally {
      setLoading(false);
    }
  };

  const publishSession = async () => {
    const confirmed = window.confirm(
      "Ban hành đợt kiểm kê xuống hải đội, tàu, ngành và kỹ thuật viên? Sau khi ban hành sẽ không thể sửa hoặc xóa."
    );
    if (!confirmed) return;

    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await axios.put(
        `${API_URL}/${selected.dot_kiem_ke_id}/ban-hanh`,
        {},
        requestConfig
      );
      await openSession(selected.dot_kiem_ke_id);
      setRefreshKey((current) => current + 1);
      setMessage(response.data.message);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          "Không thể ban hành đợt kiểm kê."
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
            : field === "cap_trang_bi"
              ? value === ""
                ? null
                : Number(value)
            : value
        };
      })
    );
  };

  const saveRow = async (row) => {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await axios.put(
        `${API_URL}/${selected.dot_kiem_ke_id}/chitiet`,
        {
          trang_bi_id: row.trang_bi_id,
          don_vi_tinh: row.don_vi_tinh,
          so_luong_so_sach: row.so_luong_so_sach,
          so_luong_thuc_te: row.so_luong_thuc_te,
          cap_trang_bi: row.cap_trang_bi,
          thuyet_minh: row.thuyet_minh
        },
        requestConfig
      );
      await openSession(selected.dot_kiem_ke_id);
      setMessage(response.data.message);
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

  const submitToNextLevel = async () => {
    const confirmed = window.confirm(
      `${workflow.current.action_label}? Sau khi gửi, cấp hiện tại không thể sửa số liệu.`
    );
    if (!confirmed) return;

    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await axios.put(
        `${API_URL}/${selected.dot_kiem_ke_id}/gui-cap`,
        {},
        requestConfig
      );
      await openSession(selected.dot_kiem_ke_id);
      setMessage(response.data.message);
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          "Không thể gửi kết quả lên cấp tiếp theo."
      );
    } finally {
      setLoading(false);
    }
  };

  const finalizeSession = async () => {
    const confirmed = window.confirm(
      "Chốt đợt kiểm kê sau khi đã nhận đủ báo cáo hải đội? Số liệu sẽ được dùng để xuất biểu mẫu chính thức."
    );
    if (!confirmed) return;

    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await axios.put(
        `${API_URL}/${selected.dot_kiem_ke_id}/chot`,
        {},
        requestConfig
      );
      await openSession(selected.dot_kiem_ke_id);
      setMessage(response.data.message);
      setRefreshKey((current) => current + 1);
      onFinalized?.();
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          "Không thể chốt đợt kiểm kê."
      );
    } finally {
      setLoading(false);
    }
  };

  const printSelectedSession = () => {
    document.body.classList.add("printing-inventory-session");

    try {
      window.print();
    } finally {
      document.body.classList.remove("printing-inventory-session");
    }
  };

  const currentReadOnly =
    !permissions.can_edit ||
    workflow?.current?.da_gui ||
    selected?.trang_thai === "Đã chốt";
  const deadlineStatus = selected
    ? getDeadlineStatus(
        selected.han_hoan_thanh,
        selected.trang_thai === "Đã chốt" || workflow?.current?.da_gui
      )
    : null;

  return (
    <details
      className="inventory-manager"
      open={managerOpen}
      onToggle={(event) => setManagerOpen(event.currentTarget.open)}
    >
      <summary>
        <span>
          <strong>
            {isTechnician ? "Thực hiện kiểm kê trang bị" : "Quy trình kiểm kê"}
          </strong>
          <small>
            Kỹ thuật viên → Ngành → Tàu → Hải đội → Admin
          </small>
        </span>
        <span>{sessions.length} đợt</span>
      </summary>

      <div className="inventory-manager-body">
        {error && <div className="report-alert">{error}</div>}
        {message && <div className="inventory-success">{message}</div>}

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
                <small className="inventory-session-deadline">
                  Hạn: {formatDateVN(session.han_hoan_thanh)}
                </small>
              </button>
            ))}
            {!loading && sessions.length === 0 && (
              <p>Chưa có đợt kiểm kê trong phạm vi này.</p>
            )}
          </div>

          {isAdmin && (
            <button
              type="button"
              className="create-inventory-btn"
              onClick={() => {
                if (showCreate) {
                  closeSessionForm();
                } else {
                  setShowCreate(true);
                }
              }}
            >
              {showCreate ? "Đóng biểu mẫu" : "+ Tạo đợt kiểm kê"}
            </button>
          )}
        </div>

        {showCreate && isAdmin && (
          <form className="inventory-create-form" onSubmit={createSession}>
            <label>
              Mã đợt
              <input
                value={form.ma_dot}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    ma_dot: event.target.value
                  }))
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
                  setForm((current) => ({
                    ...current,
                    ten_dot: event.target.value
                  }))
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
                  setForm((current) => ({
                    ...current,
                    tu_ngay: event.target.value
                  }))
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
                  setForm((current) => ({
                    ...current,
                    den_ngay: event.target.value
                  }))
                }
                required
              />
            </label>
            <label>
              Hạn hoàn thành kiểm kê
              <input
                type="date"
                min={form.den_ngay || undefined}
                value={form.han_hoan_thanh}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    han_hoan_thanh: event.target.value
                  }))
                }
                required
              />
            </label>
            <label className="wide-field">
              Ghi chú
              <input
                value={form.ghi_chu}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    ghi_chu: event.target.value
                  }))
                }
              />
            </label>
            <button type="submit" disabled={loading}>
              {editingSessionId ? "Lưu thay đổi" : "Lưu nháp"}
            </button>
          </form>
        )}

        {selected && workflow && (
          <section className="inventory-entry">
            <div className="inventory-entry-heading">
              <div>
                <h4>{selected.ten_dot}</h4>
                <p>
                  {selected.ma_dot} · Trạng thái:{" "}
                  <strong>{selected.trang_thai}</strong>
                </p>
              </div>

              {permissions.can_publish && (
                <div className="inventory-draft-actions">
                  <button
                    type="button"
                    className="inventory-edit-btn"
                    onClick={startEditingSession}
                    disabled={loading}
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    className="inventory-delete-btn"
                    onClick={deleteSession}
                    disabled={loading}
                  >
                    Xóa
                  </button>
                  <button
                    type="button"
                    className="inventory-publish-btn"
                    onClick={publishSession}
                    disabled={loading}
                  >
                    Ban hành xuống đơn vị
                  </button>
                </div>
              )}

              {selected.trang_thai !== "Nháp" &&
                workflow.current.action_label &&
                !workflow.current.da_gui &&
                selected.trang_thai !== "Đã chốt" && (
                  <button
                    type="button"
                    className="finalize-inventory-btn"
                    onClick={
                      permissions.can_finalize
                        ? finalizeSession
                        : submitToNextLevel
                    }
                    disabled={loading || !workflow.current.can_submit}
                    title={
                      workflow.current.can_submit
                        ? workflow.current.action_label
                        : `Chờ hoàn thành ${workflow.current.completed}/${workflow.current.expected}`
                    }
                  >
                    {workflow.current.action_label}
                  </button>
                )}

              {workflow.current.da_gui && (
                <span className="inventory-sent-badge">Đã gửi cấp trên</span>
              )}

              {selected.trang_thai !== "Nháp" && rows.length > 0 && (
                <button
                  type="button"
                  className="inventory-print-btn"
                  onClick={printSelectedSession}
                >
                  {selected.trang_thai === "Đã chốt"
                    ? "In biên bản"
                    : "In dự thảo"}
                </button>
              )}
            </div>

            {deadlineStatus && (
              <div className={`inventory-deadline-status ${deadlineStatus.tone}`}>
                <strong>Hạn kiểm kê</strong>
                <span>{deadlineStatus.label}</span>
              </div>
            )}

            {selected.trang_thai === "Nháp" ? (
              <div className="inventory-draft-note">
                <strong>Đợt kiểm kê chưa ban hành</strong>
                <span>
                  Admin có thể sửa hoặc xóa. Các đơn vị và kỹ thuật viên
                  chưa nhìn thấy đợt này và chưa nhận thông báo.
                </span>
              </div>
            ) : (
            <div className="inventory-workflow">
              {workflow.progress.map((step, index) => {
                const complete =
                  step.total > 0 && step.completed === step.total;
                return (
                  <div
                    className={`inventory-workflow-step ${
                      complete ? "complete" : ""
                    }`}
                    key={step.key}
                  >
                    <span>{index + 1}</span>
                    <div>
                      <strong>{step.label}</strong>
                      <small>
                        {step.completed}/{step.total} đã gửi
                      </small>
                    </div>
                  </div>
                );
              })}
              <div
                className={`inventory-workflow-step ${
                  selected.trang_thai === "Đã chốt" ? "complete" : ""
                }`}
              >
                <span>5</span>
                <div>
                  <strong>Admin</strong>
                  <small>
                    {selected.trang_thai === "Đã chốt"
                      ? "Đã chốt"
                      : "Chờ hải đội"}
                  </small>
                </div>
              </div>
            </div>
            )}

            {!workflow.current.da_gui &&
              !workflow.current.can_submit &&
              workflow.current.action_label && (
                <p className="inventory-waiting-note">
                  {permissions.can_edit
                    ? `Hãy lưu đủ ${workflow.current.expected} trang bị và chọn cấp trang bị từ 1 đến 5.`
                    : `Đang chờ cấp dưới hoàn tất: ${workflow.current.completed}/${workflow.current.expected}.`}
                </p>
              )}

            {selected.trang_thai !== "Nháp" && (
            <div className="inventory-entry-table-wrap">
              <table className="inventory-entry-table">
                <thead>
                  <tr>
                    <th>Trang bị</th>
                    <th>Đơn vị / phụ trách</th>
                    <th>ĐVT</th>
                    <th>Sổ sách</th>
                    <th>Thực tế</th>
                    <th>Cấp trang bị</th>
                    <th>Thuyết minh</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                      <tr key={row.trang_bi_id}>
                        <td>
                          <strong>{row.ma_trang_bi}</strong>
                          <span>{row.ten_trang_bi}</span>
                        </td>
                        <td>
                          <strong>{row.ten_nganh || "-"}</strong>
                          <span>
                            {row.ten_tau || "-"} ·{" "}
                            {row.nguoi_phu_trach || "-"}
                          </span>
                        </td>
                        <td>
                          <input
                            value={row.don_vi_tinh}
                            onChange={(event) =>
                              updateRow(
                                row.trang_bi_id,
                                "don_vi_tinh",
                                event.target.value
                              )
                            }
                            disabled={currentReadOnly}
                          />
                        </td>
                        {numberFields.map((field) => (
                          <td key={field}>
                            <input
                              type="number"
                              min="0"
                              value={row[field]}
                              onChange={(event) =>
                                updateRow(
                                  row.trang_bi_id,
                                  field,
                                  event.target.value
                                )
                              }
                              disabled={currentReadOnly}
                            />
                          </td>
                        ))}
                        <td>
                          <select
                            value={row.cap_trang_bi ?? ""}
                            onChange={(event) =>
                              updateRow(
                                row.trang_bi_id,
                                "cap_trang_bi",
                                event.target.value
                              )
                            }
                            disabled={currentReadOnly}
                          >
                            <option value="">-- Chọn cấp --</option>
                            {equipmentGrades.map((grade) => (
                              <option key={grade} value={grade}>
                                Cấp {grade}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            value={row.thuyet_minh}
                            onChange={(event) =>
                              updateRow(
                                row.trang_bi_id,
                                "thuyet_minh",
                                event.target.value
                              )
                            }
                            disabled={currentReadOnly}
                          />
                        </td>
                        <td>
                          {!currentReadOnly && (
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
                  ))}
                </tbody>
              </table>
            </div>
            )}

            <InventoryPrintSheet
              session={selected}
              rows={rows}
              className="inventory-session-print-sheet"
            />
          </section>
        )}
      </div>
    </details>
  );
}

export default InventorySessionManager;
