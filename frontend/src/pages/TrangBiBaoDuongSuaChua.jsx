import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./TrangBiBaoDuongSuaChua.css";

const PLAN_API_URL = "http://localhost:3000/api/kehoachbaotri";
const TEMPLATE_API_URL = "http://localhost:3000/api/phieucongnghebaotri";
const APPROVED_STATUS = "Đã phê duyệt";
const DEFAULT_WORK_GROUP = "BẢO QUẢN DỰ PHÒNG VÀ KIỂM SỬA ĐỊNH KỲ";

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .trim();

const normalizeText = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const normalizeComparableText = (value) =>
  normalizeText(value)
    .replace(/\s+/g, " ")
    .trim();

const formatDateVN = (value) => {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("vi-VN");
};

const parseWorkContent = (item) => {
  const parsed = {
    content: "",
    tckt: ""
  };
  const lines = [item.noi_dung_cong_viec, item.phuong_phap_thuc_hien]
    .filter(Boolean)
    .join("\n")
    .split(/\r?\n/);
  const contentLines = [];

  lines.forEach((line) => {
    const trimmed = line.trim();
    const separatorIndex = trimmed.indexOf(":");

    if (separatorIndex === -1) {
      if (trimmed) contentLines.push(trimmed);
      return;
    }

    const label = trimmed
      .slice(0, separatorIndex)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (label.includes("tckt")) {
      parsed.tckt = value;
      return;
    }

    contentLines.push(trimmed);
  });

  parsed.content = contentLines.join("\n") || item.noi_dung_cong_viec || "";
  return parsed;
};

const getTemplateGroupLabel = (row) =>
  row?.nhom_cong_viec || row?.noi_dung_va_phuong_phap || DEFAULT_WORK_GROUP;

const findTemplateGroupForDetail = (parsed, technologyTemplate) => {
  const rows = technologyTemplate?.chi_tiet || [];
  let activeGroup = {
    stt: "",
    title: DEFAULT_WORK_GROUP
  };
  const detailContent = normalizeComparableText(parsed.content);

  for (const row of rows) {
    if (row.is_nhom) {
      activeGroup = {
        stt: row.stt || "",
        title: getTemplateGroupLabel(row)
      };
      continue;
    }

    if (
      detailContent &&
      normalizeComparableText(row.noi_dung_va_phuong_phap) === detailContent
    ) {
      return activeGroup;
    }
  }

  return activeGroup;
};

const getWorkGroupSortValue = (workGroup) => {
  const normalizedTitle = normalizeComparableText(workGroup?.title);

  if (normalizedTitle.includes("bao quan du phong")) return 1;
  if (normalizedTitle.includes("kiem sua dinh ky")) return 2;

  const stt = String(workGroup?.stt || "").trim().toUpperCase();
  const romanOrder = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
  return romanOrder[stt] || Number(stt) || 99;
};

const isTemplatePrefilledResult = (item) => {
  const parsed = parseWorkContent(item);
  const hasActualInput = Boolean(item.thuc_te_so_nguoi || item.thuc_te_thoi_gian);
  const resultMatchesTckt =
    parsed.tckt &&
    item.ket_qua &&
    normalizeText(parsed.tckt) === normalizeText(item.ket_qua);
  const noteLooksImported = normalizeText(item.ghi_chu).includes("phieu cong nghe");

  return !hasActualInput && resultMatchesTckt && noteLooksImported;
};

const getActualOrEstimatedValue = (actualValue, estimatedValue) =>
  String(actualValue ?? "").trim() !== ""
    ? actualValue
    : estimatedValue ?? "";

const getPlanProgress = (rows) => {
  const doneCount = rows.filter((row) => {
    const hasActualInput = Boolean(row.thuc_te_so_nguoi || row.thuc_te_thoi_gian);
    const hasEnteredResult = Boolean(row.ket_qua) && !isTemplatePrefilledResult(row);

    return hasActualInput || hasEnteredResult;
  }).length;

  return {
    doneCount,
    total: rows.length
  };
};

function TrangBiBaoDuongSuaChua({ user, trangBi }) {
  const [rows, setRows] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [loading, setLoading] = useState(false);

  const role = normalizeRole(user?.ten_vai_tro);
  const canEdit = role.includes("truong nganh") || role.includes("nhan vien ky thuat");

  const loadRows = useCallback(async () => {
    if (!user?.user_id || !trangBi?.trang_bi_id) return;

    setLoading(true);
    try {
      const planRes = await axios.get(PLAN_API_URL, {
        params: {
          user_id: user.user_id,
          vai_tro: user.ten_vai_tro,
          tau_id: user.tau_id,
          nganh_id: user.nganh_id,
          hai_doi_id: user.hai_doi_id
        }
      });
      const approvedPlans = (Array.isArray(planRes.data) ? planRes.data : [])
        .filter((plan) => plan.trang_thai === APPROVED_STATUS)
        .filter((plan) => !plan.is_tong_hop);

      const detailGroups = await Promise.all(
        approvedPlans.map(async (plan) => {
          const detailRes = await axios.get(`${PLAN_API_URL}/${plan.plan_id}/chitiet`, {
            params: {
              user_id: user.user_id,
              vai_tro: user.ten_vai_tro
            }
          });
          const equipmentDetails = (Array.isArray(detailRes.data) ? detailRes.data : [])
            .filter((item) => Number(item.trang_bi_id) === Number(trangBi.trang_bi_id));
          let technologyTemplate = null;

          if (equipmentDetails.length > 0 && plan.loai_ke_hoach) {
            try {
              const templateRes = await axios.get(TEMPLATE_API_URL, {
                params: {
                  trang_bi_id: trangBi.trang_bi_id,
                  chu_ky: plan.loai_ke_hoach
                }
              });
              technologyTemplate = templateRes.data || null;
            } catch {
              technologyTemplate = null;
            }
          }

          return equipmentDetails.map((item) => {
            const parsed = parseWorkContent(item);
            const workGroup = findTemplateGroupForDetail(parsed, technologyTemplate);

            return {
              ...item,
              plan,
              technologyTemplate,
              parsed,
              workGroup,
              workGroupSort: getWorkGroupSortValue(workGroup)
            };
          });
        })
      );
      const nextRows = detailGroups.flat();

      setRows(nextRows);
      setDrafts(
        Object.fromEntries(
          nextRows.map((item) => [
            item.detail_id,
            {
              thuc_te_so_nguoi: getActualOrEstimatedValue(
                item.thuc_te_so_nguoi,
                canEdit ? item.du_tinh_so_nguoi : ""
              ),
              thuc_te_thoi_gian: getActualOrEstimatedValue(
                item.thuc_te_thoi_gian,
                canEdit ? item.du_tinh_thoi_gian : ""
              ),
              ket_qua: isTemplatePrefilledResult(item) ? "" : item.ket_qua || "",
              ghi_chu: isTemplatePrefilledResult(item) ? "" : item.ghi_chu || ""
            }
          ])
        )
      );
      setSelectedPlanId((current) =>
        current && nextRows.some((item) => item.plan.plan_id === current) ? current : null
      );
    } catch (err) {
      alert("Lỗi tải danh sách kế hoạch của trang bị: " + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  }, [canEdit, trangBi, user]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadRows();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadRows]);

  const planGroups = useMemo(() => {
    const groups = new Map();

    rows.forEach((item) => {
      const key = item.plan.plan_id;
      if (!groups.has(key)) {
        groups.set(key, {
          plan: item.plan,
          rows: []
        });
      }
      groups.get(key).rows.push(item);
    });

    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        rows: [...group.rows].sort((a, b) => {
          const groupCompare = a.workGroupSort - b.workGroupSort;
          if (groupCompare !== 0) return groupCompare;
          return Number(a.stt || 0) - Number(b.stt || 0) || Number(a.detail_id || 0) - Number(b.detail_id || 0);
        })
      }))
      .sort((a, b) => Number(b.plan.plan_id) - Number(a.plan.plan_id));
  }, [rows]);

  const selectedPlan = planGroups.find((group) => group.plan.plan_id === selectedPlanId) || null;

  const handleDraftChange = (detailId, field, value) => {
    setDrafts((current) => ({
      ...current,
      [detailId]: {
        ...(current[detailId] || {}),
        [field]: value
      }
    }));
  };

  const saveResult = async (item) => {
    if (!canEdit) {
      alert("Tài khoản này chỉ được xem kết quả bảo dưỡng sửa chữa.");
      return;
    }

    const draft = drafts[item.detail_id] || {};
    const actualPeople = String(draft.thuc_te_so_nguoi ?? "").trim();
    const actualTime = String(draft.thuc_te_thoi_gian ?? "").trim();
    const resultText = String(draft.ket_qua ?? "").trim();
    const actualPeopleNumber = Number(actualPeople);

    if (!actualPeople || !actualTime || !resultText) {
      alert("Vui lòng nhập đủ Thực tế số người, Thực tế thời gian và Kết quả trước khi lưu.");
      return;
    }

    if (!Number.isInteger(actualPeopleNumber) || actualPeopleNumber <= 0) {
      alert("Thực tế số người phải là số nguyên lớn hơn 0.");
      return;
    }

    try {
      const res = await axios.put(`${PLAN_API_URL}/chitiet/${item.detail_id}/ket-qua`, {
        thuc_te_so_nguoi: actualPeopleNumber,
        thuc_te_thoi_gian: actualTime,
        ket_qua: resultText,
        ghi_chu: draft.ghi_chu || "",
        user_id: user.user_id,
        vai_tro: user.ten_vai_tro
      });

      alert(res.data.message || "Đã lưu kết quả bảo dưỡng sửa chữa");
      await loadRows();
    } catch (err) {
      alert("Lỗi lưu kết quả: " + (err.response?.data?.error || err.message));
    }
  };

  const renderPlanList = () => (
    <div className="equipment-plan-list">
      {planGroups.map((group) => {
        const progress = getPlanProgress(group.rows);

        return (
          <button
            type="button"
            className="equipment-plan-item"
            key={group.plan.plan_id}
            onClick={() => {
              setSelectedPlanId(group.plan.plan_id);
            }}
          >
            <div>
              <strong>{group.plan.ten_ke_hoach}</strong>
              <span>
                {group.plan.dot_ke_hoach || "-"} | {group.plan.loai_ke_hoach || "-"} |{" "}
                {formatDateVN(group.plan.tu_ngay)} - {formatDateVN(group.plan.den_ngay)}
              </span>
            </div>
            <div>
              <span>{group.rows.length} công việc</span>
              <span className={progress.doneCount === progress.total ? "done" : ""}>
                Đã nhập {progress.doneCount}/{progress.total}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );

  const renderSelectedPlan = () => {
    if (!selectedPlan) return null;

    const progress = getPlanProgress(selectedPlan.rows);

    return (
      <div className="equipment-maintenance-detail-view">
        <div className="equipment-maintenance-subheader">
          <div>
            <h4>{selectedPlan.plan.ten_ke_hoach}</h4>
            <p>
              {selectedPlan.plan.dot_ke_hoach || "-"} | {selectedPlan.plan.loai_ke_hoach || "-"} |{" "}
              {formatDateVN(selectedPlan.plan.tu_ngay)} - {formatDateVN(selectedPlan.plan.den_ngay)}
            </p>
            <span>Đã nhập {progress.doneCount}/{progress.total} công việc</span>
          </div>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setSelectedPlanId(null);
            }}
          >
            Quay lại danh sách kế hoạch
          </button>
        </div>

        <div className="equipment-maintenance-table-wrap">
          <table className="equipment-maintenance-table">
            <thead>
              <tr>
                <th>TT</th>
                <th>Trang bị</th>
                <th>Nội dung công việc</th>
                <th>TCKT</th>
                <th>Dự kiến số người</th>
                <th>Dự kiến thời gian</th>
                <th>Thực tế số người</th>
                <th>Thực tế thời gian</th>
                <th>Kết quả</th>
                <th>Ghi chú</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr className="equipment-maintenance-equipment-row">
                <td>*</td>
                <td colSpan="10">
                  * {trangBi.ten_trang_bi}
                  {trangBi.ma_trang_bi && <span>{trangBi.ma_trang_bi}</span>}
                </td>
              </tr>

              {selectedPlan.rows.map((item, index) => {
                const draft = drafts[item.detail_id] || {};
                const previousItem = selectedPlan.rows[index - 1];
                const shouldShowWorkGroup =
                  !previousItem || previousItem.workGroup.title !== item.workGroup.title;

                return (
                  <Fragment key={item.detail_id}>
                    {shouldShowWorkGroup && (
                      <tr className="equipment-maintenance-work-group-row">
                        <td>{item.workGroup.stt}</td>
                        <td colSpan="10">{item.workGroup.title}</td>
                      </tr>
                    )}

                    <tr>
                      <td>{item.stt || index + 1}</td>
                      <td></td>
                      <td className="equipment-maintenance-work">{item.parsed.content || "-"}</td>
                      <td>{item.parsed.tckt || "-"}</td>
                      <td>{item.du_tinh_so_nguoi ?? "-"}</td>
                      <td>{item.du_tinh_thoi_gian || "-"}</td>
                      <td>
                        {canEdit ? (
                          <input
                            type="number"
                            min="1"
                            required
                            value={draft.thuc_te_so_nguoi}
                            onChange={(event) =>
                              handleDraftChange(item.detail_id, "thuc_te_so_nguoi", event.target.value)
                            }
                          />
                        ) : (
                          draft.thuc_te_so_nguoi || "-"
                        )}
                      </td>
                      <td>
                        {canEdit ? (
                          <input
                            required
                            value={draft.thuc_te_thoi_gian}
                            onChange={(event) =>
                              handleDraftChange(item.detail_id, "thuc_te_thoi_gian", event.target.value)
                            }
                          />
                        ) : (
                          draft.thuc_te_thoi_gian || "-"
                        )}
                      </td>
                      <td>
                        {canEdit ? (
                          <textarea
                            required
                            value={draft.ket_qua}
                            onChange={(event) =>
                              handleDraftChange(item.detail_id, "ket_qua", event.target.value)
                            }
                          />
                        ) : (
                          draft.ket_qua || "-"
                        )}
                      </td>
                      <td>
                        {canEdit ? (
                          <textarea
                            value={draft.ghi_chu}
                            onChange={(event) =>
                              handleDraftChange(item.detail_id, "ghi_chu", event.target.value)
                            }
                          />
                        ) : (
                          draft.ghi_chu || "-"
                        )}
                      </td>
                      <td>
                        {canEdit ? (
                          <button type="button" onClick={() => saveResult(item)}>
                            Lưu
                          </button>
                        ) : (
                          <span>Chỉ xem</span>
                        )}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="equipment-maintenance-page">
      <div className="equipment-maintenance-heading">
        <div>
          <h3>Bảo dưỡng và kiểm sửa định kỳ</h3>
          <p>{trangBi.ma_trang_bi} - {trangBi.ten_trang_bi}</p>
        </div>
        <button type="button" onClick={loadRows} disabled={loading}>
          {loading ? "Đang tải" : "Làm mới"}
        </button>
      </div>

      {loading ? (
        <div className="notice-box">Đang tải danh sách kế hoạch của trang bị...</div>
      ) : planGroups.length === 0 ? (
        <div className="notice-box">
          Chưa có kế hoạch bảo dưỡng sửa chữa đã phê duyệt cho trang bị này.
        </div>
      ) : selectedPlan ? (
        renderSelectedPlan()
      ) : (
        renderPlanList()
      )}
    </div>
  );
}

export default TrangBiBaoDuongSuaChua;
