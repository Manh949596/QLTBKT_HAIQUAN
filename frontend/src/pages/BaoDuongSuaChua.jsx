import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import DeNghiSuaChua from "./DeNghiSuaChua";
import "./BaoDuongSuaChua.css";

const PLAN_API_URL = "http://localhost:3000/api/kehoachbaotri";
const TEMPLATE_API_URL = "http://localhost:3000/api/phieucongnghebaotri";
const EQUIPMENT_API_URL = "http://localhost:3000/api/trangbi";
const ITEMS_PER_PAGE = 6;
const RESULT_TABLE_COLS = 11;
const DEFAULT_WORK_GROUP = "BẢO QUẢN DỰ PHÒNG VÀ KIỂM SỬA ĐỊNH KỲ";
const APPROVED_STATUS = "Đã phê duyệt";

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .trim();

const formatDateVN = (value) => {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("vi-VN");
};

const getStatusClass = (status) => {
  switch (status) {
    case "Nháp":
      return "repair-status";
    case "Đã gửi Thuyền trưởng":
    case "Thuyền trưởng đã duyệt":
      return "repair-status sent-captain";
    case "Đã gửi Admin":
      return "repair-status sent-admin";
    case "Đã gửi Hải đội":
      return "repair-status sent-haidoi";
    case "Đã phê duyệt":
      return "repair-status approved";
    case "Từ chối":
      return "repair-status rejected";
    default:
      return "repair-status";
  }
};

const parseWorkContent = (item) => {
  const parsed = {
    content: "",
    phuongTienDungCu: "",
    vatTu: "",
    tckt: ""
  };
  const text = [item.noi_dung_cong_viec, item.phuong_phap_thuc_hien]
    .filter(Boolean)
    .join("\n");
  const contentLines = [];

  text.split(/\r?\n/).forEach((line) => {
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

    if (label.includes("phuong tien") || label.includes("dung cu")) {
      parsed.phuongTienDungCu = value;
      return;
    }

    if (label.includes("vat tu")) {
      parsed.vatTu = value;
      return;
    }

    if (label.includes("tckt")) {
      parsed.tckt = value;
      return;
    }

    contentLines.push(trimmed);
  });

  parsed.content = contentLines.join("\n");
  return parsed;
};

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

    const sameContent =
      detailContent &&
      normalizeComparableText(row.noi_dung_va_phuong_phap) === detailContent;

    if (sameContent) {
      return activeGroup;
    }
  }

  return {
    stt: "",
    title: DEFAULT_WORK_GROUP
  };
};

const getWorkGroupSortValue = (workGroup) => {
  const normalizedTitle = normalizeComparableText(workGroup?.title);

  if (normalizedTitle.includes("bao quan du phong")) return 1;
  if (normalizedTitle.includes("kiem sua dinh ky")) return 2;

  const stt = String(workGroup?.stt || "").trim().toUpperCase();
  const romanOrder = {
    I: 1,
    II: 2,
    III: 3,
    IV: 4,
    V: 5
  };

  return romanOrder[stt] || Number(stt) || 99;
};

const getImportedTemplateNote = (item) => {
  const note = item.ghi_chu || "";
  return normalizeText(note).includes("phieu cong nghe") ? note : "";
};

const getResultGroupKey = (item) =>
  [
    item.nganh_id || "",
    item.trang_bi_id || item.ma_trang_bi || "unknown"
  ].join("::");

const getResultGroupTitle = (item, technologyTemplate) => {
  const equipmentName = item.ten_trang_bi || "Trang bị";
  const note = technologyTemplate?.so_phieu
    ? `Phiếu công nghệ số ${technologyTemplate.so_phieu}`
    : getImportedTemplateNote(item);

  return note ? `* ${equipmentName}: ${note}` : `* ${equipmentName}`;
};

const getCaptainSummaryKey = (plan) =>
  [
    plan.tau_id || "",
    plan.dot_ke_hoach || plan.ten_ke_hoach || "",
    plan.loai_ke_hoach || "",
    plan.tu_ngay || "",
    plan.den_ngay || ""
  ].join("::");

const buildCaptainResultSummaries = (approvedPlans) =>
  Object.values(
    approvedPlans.reduce((groups, plan) => {
      const key = getCaptainSummaryKey(plan);

      if (!groups[key]) {
        groups[key] = {
          ...plan,
          plan_id: `summary-${key}`,
          is_result_summary: true,
          summary_plan_ids: [],
          summary_plans: [],
          ten_ke_hoach: `Tổng hợp ${plan.dot_ke_hoach || plan.ten_ke_hoach || ""}`.trim(),
          nguoi_lap: "Các ngành",
          ten_nganh: "",
          so_chi_tiet: 0
        };
      }

      groups[key].summary_plan_ids.push(plan.plan_id);
      groups[key].summary_plans.push(plan);
      groups[key].so_chi_tiet += Number(plan.so_chi_tiet || 0);
      groups[key].ten_nganh = [
        ...new Set(
          groups[key].summary_plans
            .map((item) => item.ten_nganh || item.nganh_id)
            .filter(Boolean)
        )
      ].join(", ");

      return groups;
    }, {})
  );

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

function BaoDuongSuaChua({ user, focusRequestId, onFocusHandled, onOpenRepairResult }) {
  const [activeTab, setActiveTab] = useState(focusRequestId ? "repair" : "results");
  const [plans, setPlans] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [details, setDetails] = useState([]);
  const [templateFormsByEquipment, setTemplateFormsByEquipment] = useState({});
  const [assignedEquipmentIds, setAssignedEquipmentIds] = useState(new Set());
  const [resultDrafts, setResultDrafts] = useState({});
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  const role = normalizeRole(user?.ten_vai_tro);
  const isCaptain = role.includes("thuyen truong");
  const isTechnicalStaff = role.includes("nhan vien ky thuat");
  const canInputResults = role.includes("truong nganh") || isTechnicalStaff;

  useEffect(() => {
    if (!focusRequestId) return undefined;

    const timer = window.setTimeout(() => setActiveTab("repair"), 0);
    return () => window.clearTimeout(timer);
  }, [focusRequestId]);

  const loadPlans = useCallback(async () => {
    if (!user?.user_id) return;

    setLoading(true);
    try {
      const res = await axios.get(PLAN_API_URL, {
        params: {
          user_id: user.user_id,
          vai_tro: user.ten_vai_tro,
          tau_id: user.tau_id,
          nganh_id: user.nganh_id,
          hai_doi_id: user.hai_doi_id
        }
      });
      setPlans(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      alert("Lỗi tải danh sách kế hoạch: " + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (activeTab === "results") {
        loadPlans();
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [activeTab, loadPlans]);

  const filteredPlans = useMemo(() => {
    const keyword = search.toLowerCase().trim();
    const approvedPlans = plans
      .filter((plan) => plan.trang_thai === APPROVED_STATUS)
      .filter((plan) => !isTechnicalStaff || Number(plan.nganh_id) === Number(user?.nganh_id));
    const resultPlans = isCaptain ? buildCaptainResultSummaries(approvedPlans) : approvedPlans;

    if (!keyword) return resultPlans;

    return resultPlans.filter((item) =>
      [
        item.ten_ke_hoach,
        item.dot_ke_hoach,
        item.loai_ke_hoach,
        item.trang_thai,
        item.nguoi_lap,
        item.ten_tau,
        item.ten_nganh
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [isCaptain, isTechnicalStaff, plans, search, user?.nganh_id]);

  const totalPages = Math.ceil(filteredPlans.length / ITEMS_PER_PAGE) || 1;
  const firstIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const currentPlans = filteredPlans.slice(firstIndex, firstIndex + ITEMS_PER_PAGE);

  const canEditPlanResults = (plan) =>
    canInputResults &&
    plan &&
    plan.trang_thai === APPROVED_STATUS;

  const loadTemplateForms = async (nextDetails, plan) => {
    const equipmentIds = [
      ...new Set(nextDetails.map((item) => item.trang_bi_id).filter(Boolean))
    ];

    if (!plan?.loai_ke_hoach || equipmentIds.length === 0) {
      setTemplateFormsByEquipment({});
      return;
    }

    const templateEntries = await Promise.all(
      equipmentIds.map(async (trangBiId) => {
        try {
          const res = await axios.get(TEMPLATE_API_URL, {
            params: {
              trang_bi_id: trangBiId,
              chu_ky: plan.loai_ke_hoach
            }
          });

          return [String(trangBiId), res.data || null];
        } catch {
          return [String(trangBiId), null];
        }
      })
    );

    setTemplateFormsByEquipment(Object.fromEntries(templateEntries));
  };

  const loadAssignedEquipmentIds = async () => {
    if (!isTechnicalStaff || !user?.user_id) {
      setAssignedEquipmentIds(new Set());
      return null;
    }

    const res = await axios.get(EQUIPMENT_API_URL, {
      params: {
        user_id: user.user_id,
        ten_vai_tro: user.ten_vai_tro,
        nganh_id: user.nganh_id,
        tau_id: user.tau_id
      }
    });
    const ids = new Set(
      (Array.isArray(res.data) ? res.data : [])
        .map((item) => Number(item.trang_bi_id))
        .filter(Boolean)
    );

    setAssignedEquipmentIds(ids);
    return ids;
  };

  const loadPlanDetails = async (plan) => {
    setSelectedPlan(plan);
    setDetails([]);
    setTemplateFormsByEquipment({});
    setResultDrafts({});
    setDetailLoading(true);

    try {
      const staffAssignedEquipmentIds = await loadAssignedEquipmentIds();
      let nextDetails = [];

      if (plan.is_result_summary) {
        const detailResults = await Promise.all(
          plan.summary_plans.map(async (branchPlan) => {
            const res = await axios.get(`${PLAN_API_URL}/${branchPlan.plan_id}/chitiet`);
            const branchDetails = Array.isArray(res.data) ? res.data : [];

            return branchDetails.map((item) => ({
              ...item,
              source_plan_id: branchPlan.plan_id,
              nganh_id: branchPlan.nganh_id,
              ten_nganh: branchPlan.ten_nganh,
              nguoi_lap: branchPlan.nguoi_lap,
              ten_ke_hoach_nganh: branchPlan.ten_ke_hoach
            }));
          })
        );

        nextDetails = detailResults.flat();
      } else {
        const detailUrl = plan.is_tong_hop
          ? `${PLAN_API_URL}/tong-hop/${plan.tong_hop_id || plan.plan_id}/chitiet`
          : `${PLAN_API_URL}/${plan.plan_id}/chitiet`;
        const res = await axios.get(detailUrl, {
          params: {
            user_id: user?.user_id,
            vai_tro: user?.ten_vai_tro
          }
        });
        nextDetails = Array.isArray(res.data) ? res.data : [];
      }

      if (isTechnicalStaff && staffAssignedEquipmentIds) {
        nextDetails = nextDetails.filter((item) =>
          staffAssignedEquipmentIds.has(Number(item.trang_bi_id))
        );
      }

      setDetails(nextDetails);
      await loadTemplateForms(nextDetails, plan);
      setResultDrafts(
        Object.fromEntries(
          nextDetails.map((item) => {
            const templatePrefilled = isTemplatePrefilledResult(item);

            return [
              item.detail_id,
              {
                thuc_te_so_nguoi: getActualOrEstimatedValue(
                  item.thuc_te_so_nguoi,
                  canInputResults ? item.du_tinh_so_nguoi : ""
                ),
                thuc_te_thoi_gian: getActualOrEstimatedValue(
                  item.thuc_te_thoi_gian,
                  canInputResults ? item.du_tinh_thoi_gian : ""
                ),
                ket_qua: templatePrefilled ? "" : item.ket_qua || "",
                ghi_chu: templatePrefilled ? "" : item.ghi_chu || ""
              }
            ];
          })
        )
      );
    } catch (err) {
      alert("Lỗi tải chi tiết kế hoạch: " + (err.response?.data?.error || err.message));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDraftChange = (detailId, field, value) => {
    setResultDrafts((prev) => ({
      ...prev,
      [detailId]: {
        ...(prev[detailId] || {}),
        [field]: value
      }
    }));
  };

  const saveResult = async (item) => {
    if (!canEditPlanResults(selectedPlan)) {
      alert("Chỉ nhập kết quả khi kế hoạch đã được phê duyệt.");
      return;
    }

    const draft = resultDrafts[item.detail_id] || {};

    try {
      const res = await axios.put(`${PLAN_API_URL}/chitiet/${item.detail_id}/ket-qua`, {
        thuc_te_so_nguoi: draft.thuc_te_so_nguoi ? Number(draft.thuc_te_so_nguoi) : null,
        thuc_te_thoi_gian: draft.thuc_te_thoi_gian || "",
        ket_qua: draft.ket_qua || "",
        ghi_chu: draft.ghi_chu || "",
        user_id: user?.user_id,
        vai_tro: user?.ten_vai_tro
      });
      alert(res.data.message || "Đã lưu kết quả");
      await loadPlanDetails(selectedPlan);
    } catch (err) {
      alert("Lỗi lưu kết quả: " + (err.response?.data?.error || err.message));
    }
  };

  const enrichedResultDetails = useMemo(
    () =>
      details.map((item) => {
        const parsed = parseWorkContent(item);
        const workGroup = findTemplateGroupForDetail(
          parsed,
          templateFormsByEquipment[String(item.trang_bi_id)]
        );

        return {
          ...item,
          parsed,
          workGroup,
          workGroupSort: getWorkGroupSortValue(workGroup)
        };
      }),
    [details, templateFormsByEquipment]
  );

  const sortedResultDetails = useMemo(
    () =>
      [...enrichedResultDetails].sort((a, b) => {
        if (selectedPlan?.is_tong_hop) {
          const branchCompare = String(a.ten_nganh || "").localeCompare(
            String(b.ten_nganh || ""),
            "vi"
          );

          if (branchCompare !== 0) return branchCompare;
        }

        const equipmentCompare = String(a.ten_trang_bi || "").localeCompare(
          String(b.ten_trang_bi || ""),
          "vi"
        );

        if (equipmentCompare !== 0) return equipmentCompare;

        const groupCompare = a.workGroupSort - b.workGroupSort;
        if (groupCompare !== 0) return groupCompare;

        const groupTitleCompare = String(a.workGroup.title || "").localeCompare(
          String(b.workGroup.title || ""),
          "vi"
        );
        if (groupTitleCompare !== 0) return groupTitleCompare;

        return Number(a.stt || 0) - Number(b.stt || 0) || Number(a.detail_id || 0) - Number(b.detail_id || 0);
      }),
    [enrichedResultDetails, selectedPlan]
  );

  if (activeTab === "repair") {
    return (
      <div className="service-page">
        <div className="service-tabs">
          <button type="button" onClick={() => setActiveTab("results")}>
            Kết quả BQĐP - KSĐK
          </button>
          <button type="button" className="active">
            Đề nghị sửa chữa
          </button>
        </div>

        <DeNghiSuaChua
          user={user}
          focusRequestId={focusRequestId}
          onFocusHandled={onFocusHandled}
          onOpenRepairResult={onOpenRepairResult}
        />
      </div>
    );
  }

  if (selectedPlan) {
    const editable = canEditPlanResults(selectedPlan);
    const canEditResultItem = (item) =>
      editable &&
      (!isTechnicalStaff || assignedEquipmentIds.has(Number(item.trang_bi_id)));
    const readOnlyResults = !editable;
    const detailTitle = readOnlyResults
      ? "Xem tổng hợp kết quả bảo dưỡng sửa chữa"
      : "Nhập kết quả bảo dưỡng sửa chữa";
    const formatResultValue = (value) => (value || value === 0 ? value : "-");
    const renderGroupedResultRows = () =>
      sortedResultDetails.map((item, index) => {
        const previousItem = sortedResultDetails[index - 1];
        const draft = resultDrafts[item.detail_id] || {};
        const itemEditable = canEditResultItem(item);
        const shouldShowBranch =
          (selectedPlan.is_tong_hop || selectedPlan.is_result_summary) &&
          (!previousItem || previousItem.nganh_id !== item.nganh_id);
        const shouldShowGroup =
          !previousItem ||
          shouldShowBranch ||
          getResultGroupKey(previousItem) !== getResultGroupKey(item);
        const shouldShowWorkGroup =
          shouldShowGroup ||
          !previousItem?.workGroup ||
          previousItem.workGroup.title !== item.workGroup.title;

        return (
          <Fragment key={item.detail_id}>
            {shouldShowBranch && (
              <tr className="service-branch-row">
                <td colSpan={RESULT_TABLE_COLS}>
                  NGÀNH {item.ten_nganh || item.nganh_id || "-"}
                  {item.nguoi_lap ? ` - ${item.nguoi_lap}` : ""}
                </td>
              </tr>
            )}

            {shouldShowGroup && (
              <tr className="service-equipment-row">
                <td>*</td>
                <td colSpan={RESULT_TABLE_COLS - 1}>
                  {getResultGroupTitle(
                    item,
                    templateFormsByEquipment[String(item.trang_bi_id)]
                  )}
                  {item.ma_trang_bi && <span>{item.ma_trang_bi}</span>}
                </td>
              </tr>
            )}

            {shouldShowWorkGroup && (
              <tr className="service-work-group-row">
                <td>{item.workGroup.stt}</td>
                <td colSpan={RESULT_TABLE_COLS - 1}>{item.workGroup.title}</td>
              </tr>
            )}

            <tr>
              <td>{item.stt || index + 1}</td>
              <td className="service-grouped-equipment-cell"></td>
              <td>{item.parsed.content || item.noi_dung_cong_viec || "-"}</td>
              <td>{item.parsed.tckt || "-"}</td>
              <td className="service-estimate-cell">{item.du_tinh_so_nguoi ?? "-"}</td>
              <td className="service-estimate-cell">{item.du_tinh_thoi_gian || "-"}</td>
              {!itemEditable ? (
                <>
                  <td className="service-readonly-value">{formatResultValue(draft.thuc_te_so_nguoi)}</td>
                  <td className="service-readonly-value">{formatResultValue(draft.thuc_te_thoi_gian)}</td>
                  <td className="service-readonly-value service-long-value">{formatResultValue(draft.ket_qua)}</td>
                  <td className="service-readonly-value service-long-value">{formatResultValue(draft.ghi_chu)}</td>
                </>
              ) : (
                <>
                  <td>
                    <input
                      type="number"
                      min="0"
                      value={draft.thuc_te_so_nguoi}
                      onChange={(e) => handleDraftChange(item.detail_id, "thuc_te_so_nguoi", e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      value={draft.thuc_te_thoi_gian}
                      onChange={(e) => handleDraftChange(item.detail_id, "thuc_te_thoi_gian", e.target.value)}
                    />
                  </td>
                  <td>
                    <textarea
                      value={draft.ket_qua}
                      onChange={(e) => handleDraftChange(item.detail_id, "ket_qua", e.target.value)}
                    />
                  </td>
                  <td>
                    <textarea
                      value={draft.ghi_chu}
                      onChange={(e) => handleDraftChange(item.detail_id, "ghi_chu", e.target.value)}
                    />
                  </td>
                </>
              )}
              <td>
                {itemEditable ? (
                  <button
                    type="button"
                    className="repair-approve-action"
                    onClick={() => saveResult(item)}
                  >
                    Lưu
                  </button>
                ) : (
                  <span className="service-readonly-note">Chỉ xem</span>
                )}
              </td>
            </tr>
          </Fragment>
        );
      });

    return (
      <div className="service-page">
        <div className="service-tabs">
          <button type="button" className="active">
            Kết quả BQĐP - KSĐK
          </button>
          <button type="button" onClick={() => setActiveTab("repair")}>
            Đề nghị sửa chữa
          </button>
        </div>

        <div className="service-detail-header">
          <div>
            <h2>{detailTitle}</h2>
            <p>{selectedPlan.ten_ke_hoach}</p>
          </div>

          <button
            type="button"
            className="repair-secondary-action"
            onClick={() => {
              setSelectedPlan(null);
              loadPlans();
            }}
          >
            Quay lại danh sách
          </button>
        </div>

        <div className="service-summary">
          <div>
            <span>Đợt tổng hợp</span>
            <strong>{selectedPlan.dot_ke_hoach || selectedPlan.ten_ke_hoach || "-"}</strong>
          </div>
          <div>
            <span>Chu kỳ</span>
            <strong>{selectedPlan.loai_ke_hoach || "-"}</strong>
          </div>
          <div>
            <span>Tàu</span>
            <strong>{selectedPlan.ten_tau || selectedPlan.tau_id || "-"}</strong>
          </div>
          <div>
            <span>Ngành</span>
            <strong>{selectedPlan.ten_nganh || selectedPlan.nganh_id || "-"}</strong>
          </div>
          <div>
            <span>Trạng thái</span>
            <strong>{selectedPlan.trang_thai || "-"}</strong>
          </div>
        </div>

        <div
          className={`service-result-card${readOnlyResults ? " service-result-card--readonly" : ""}`}
        >
          <table
            className={`service-result-table${readOnlyResults ? " service-result-table--readonly" : ""}`}
          >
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
              {detailLoading ? (
                <tr>
                  <td colSpan="11" className="repair-empty">Đang tải chi tiết...</td>
                </tr>
              ) : sortedResultDetails.length > 0 ? (
                renderGroupedResultRows()
              ) : (
                <tr>
                  <td colSpan="11" className="repair-empty">Kế hoạch chưa có chi tiết</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="service-page">
      <div className="service-tabs">
        <button type="button" className="active">
          Kết quả BQĐP - KSĐK
        </button>
        <button type="button" onClick={() => setActiveTab("repair")}>
          Đề nghị sửa chữa
        </button>
      </div>

      <div className="repair-header">
        <div>
          <h2>Bảo dưỡng sửa chữa</h2>
          <p>
            {isCaptain
              ? "Chọn đợt kế hoạch BQĐP - KSĐK để xem tổng hợp kết quả các ngành."
              : canInputResults
                ? "Chọn kế hoạch BQĐP - KSĐK để nhập kết quả thực hiện."
                : "Chọn kế hoạch BQĐP - KSĐK để xem kết quả thực hiện."}
          </p>
        </div>

        <input
          className="repair-search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setCurrentPage(1);
          }}
          placeholder="Tìm kế hoạch, tàu, ngành, trạng thái..."
        />
      </div>

      <div className="repair-table-card">
        <table className="repair-list-table">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên kế hoạch</th>
              <th>Đợt tổng hợp</th>
              <th>Chu kỳ</th>
              <th>Thời gian</th>
              <th>Người lập</th>
              <th>Tàu</th>
              <th>Ngành</th>
              <th>Chi tiết</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {currentPlans.length > 0 ? (
              currentPlans.map((plan, index) => (
                <tr key={`${plan.is_tong_hop ? "tong-hop" : "plan"}-${plan.plan_id}`}>
                  <td>{firstIndex + index + 1}</td>
                  <td className="repair-title-cell">{plan.ten_ke_hoach}</td>
                  <td>{plan.dot_ke_hoach || plan.ten_ke_hoach || "-"}</td>
                  <td>{plan.loai_ke_hoach}</td>
                  <td>{formatDateVN(plan.tu_ngay)} - {formatDateVN(plan.den_ngay)}</td>
                  <td>{plan.nguoi_lap || "-"}</td>
                  <td>{plan.ten_tau || plan.tau_id || "-"}</td>
                  <td>{plan.ten_nganh || plan.nganh_id || "-"}</td>
                  <td>{plan.so_chi_tiet || 0}</td>
                  <td>
                    <span className={getStatusClass(plan.trang_thai)}>{plan.trang_thai}</span>
                  </td>
                  <td className="repair-actions">
                    <button className="repair-detail-action" onClick={() => loadPlanDetails(plan)}>
                      {isCaptain
                        ? "Xem tổng hợp"
                        : canInputResults
                          ? "Nhập kết quả"
                          : "Xem kết quả"}
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="11" className="repair-empty">
                  {loading ? "Đang tải dữ liệu..." : "Không có kế hoạch phù hợp"}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="repair-pagination">
          <button disabled={currentPage === 1} onClick={() => setCurrentPage(currentPage - 1)}>
            Trước
          </button>
          <span>Trang {currentPage} / {totalPages}</span>
          <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(currentPage + 1)}>
            Sau
          </button>
        </div>
      </div>
    </div>
  );
}

export default BaoDuongSuaChua;
