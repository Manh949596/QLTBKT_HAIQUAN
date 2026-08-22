import { Fragment, useEffect, useMemo, useState } from "react";
import axios from "axios";

const API_URL = "http://localhost:3000/api/kehoachbaotri";
const TEMPLATE_API_URL = "http://localhost:3000/api/phieucongnghebaotri";
const DEFAULT_WORK_GROUP = "BẢO QUẢN DỰ PHÒNG VÀ KIỂM SỬA ĐỊNH KỲ";

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

const emptyForm = {
  trang_bi_id: "",
  stt: "",
  noi_dung_cong_viec: "",
  phuong_phap_thuc_hien: "",
  du_tinh_so_nguoi: "",
  du_tinh_thoi_gian: "",
  thuc_te_so_nguoi: "",
  thuc_te_thoi_gian: "",
  ket_qua: "",
  ghi_chu: ""
};

const buildCombinedContent = (row) => {
  const parts = [row.noi_dung_va_phuong_phap];
  const phuongTien = row.phuong_tien_dung_cu || "";
  const vatTu = row.vat_tu || "";
  const legacyBaoDam = row.bao_dam || "";

  if (phuongTien) {
    parts.push(`Phương tiện dụng cụ: ${phuongTien}`);
  }

  if (vatTu) {
    parts.push(`Vật tư: ${vatTu}`);
  }

  if (!phuongTien && !vatTu && legacyBaoDam) {
    parts.push(`Bảo đảm: ${legacyBaoDam}`);
  }

  if (row.tckt) {
    parts.push(`TCKT: ${row.tckt}`);
  }

  return parts.filter(Boolean).join("\n");
};

const normalizeLabel = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Ä‘/g, "d");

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

    const label = normalizeLabel(trimmed.slice(0, separatorIndex));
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

const getPlanBookGroupKey = (item) =>
  [item.trang_bi_id || item.ma_trang_bi || "unknown", item.ghi_chu || ""].join("::");

const getPlanBookGroupTitle = (item) => {
  const equipmentName = item.ten_trang_bi || "Trang bị";
  const note = item.ghi_chu || "";

  return note ? `* ${equipmentName}: ${note}` : `* ${equipmentName}`;
};

const normalizeComparableText = (value) =>
  normalizeLabel(value)
    .replace(/\s+/g, " ")
    .trim();

const getTemplateGroupLabel = (row) =>
  row?.nhom_cong_viec || row?.noi_dung_va_phuong_phap || DEFAULT_WORK_GROUP;

const findTemplateGroupForDetail = (item, parsed, technologyTemplate) => {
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

const formatDateLongVN = (value) => {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return `Ngày ${date.getDate()} tháng ${date.getMonth() + 1} năm ${date.getFullYear()}`;
};

function ChiTietKeHoachBaoQuan({ plan, user, onBack }) {
  const [details, setDetails] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [technologyForm, setTechnologyForm] = useState(null);
  const [loadingTechnologyForm, setLoadingTechnologyForm] = useState(false);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [selectedTemplateEquipmentId, setSelectedTemplateEquipmentId] = useState("");
  const [selectedTemplateRows, setSelectedTemplateRows] = useState([]);
  const [templateFormsByEquipment, setTemplateFormsByEquipment] = useState({});

  const role = normalizeRole(user?.ten_vai_tro);
  const isTruongNganh = role.includes("truong nganh");
  const isAggregatePlan = Boolean(plan.is_tong_hop);
  const planRecordId = plan.tong_hop_id || plan.plan_id;
  const canEdit =
    !isAggregatePlan &&
    isTruongNganh &&
    ["Nháp", "Từ chối"].includes(plan.trang_thai);
  const hasCycle = ["Tuần", "Tháng", "Quý"].includes(plan.loai_ke_hoach);

  useEffect(() => {
    loadDetails();
    loadEquipment();
  }, [planRecordId, isAggregatePlan]);

  useEffect(() => {
    if (isAggregatePlan || !hasCycle || details.length === 0) {
      setTemplateFormsByEquipment({});
      return;
    }

    const loadPlanBookTemplates = async () => {
      const equipmentIds = [
        ...new Set(details.map((item) => item.trang_bi_id).filter(Boolean))
      ];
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

    loadPlanBookTemplates();
  }, [details, hasCycle, isAggregatePlan, plan.loai_ke_hoach]);

  useEffect(() => {
    if (!selectedTemplateEquipmentId || !hasCycle) {
      setTechnologyForm(null);
      setSelectedTemplateRows([]);
      return;
    }

    loadTechnologyForm(selectedTemplateEquipmentId, plan.loai_ke_hoach);
  }, [selectedTemplateEquipmentId, plan.loai_ke_hoach, hasCycle]);

  async function loadDetails() {
    try {
      const detailUrl = isAggregatePlan
        ? `${API_URL}/tong-hop/${planRecordId}/chitiet`
        : `${API_URL}/${plan.plan_id}/chitiet`;
      const res = await axios.get(detailUrl);
      setDetails(res.data);
    } catch (err) {
      alert("Lỗi tải chi tiết: " + (err.response?.data?.error || err.message));
    }
  }

  async function loadEquipment() {
    if (isAggregatePlan || !plan.nganh_id) return;

    try {
      const res = await axios.get(`http://localhost:3000/api/trangbi/nganh/${plan.nganh_id}`);
      setEquipment(res.data);
    } catch (err) {
      alert("Lỗi tải trang bị: " + (err.response?.data?.error || err.message));
    }
  }

  async function loadTechnologyForm(trangBiId, chuKy) {
    setLoadingTechnologyForm(true);
    setSelectedTemplateRows([]);

    try {
      const res = await axios.get(TEMPLATE_API_URL, {
        params: {
          trang_bi_id: trangBiId,
          chu_ky: chuKy
        }
      });

      setTechnologyForm(res.data);
    } catch (err) {
      alert("Lỗi tải phiếu công nghệ: " + (err.response?.data?.error || err.message));
      setTechnologyForm(null);
    } finally {
      setLoadingTechnologyForm(false);
    }
  }

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    setForm(emptyForm);
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const buildPayload = () => ({
    ...form,
    trang_bi_id: Number(form.trang_bi_id),
    stt: form.stt ? Number(form.stt) : null,
    phuong_phap_thuc_hien: "",
    ket_qua: "",
    du_tinh_so_nguoi: form.du_tinh_so_nguoi ? Number(form.du_tinh_so_nguoi) : null,
    thuc_te_so_nguoi: form.thuc_te_so_nguoi ? Number(form.thuc_te_so_nguoi) : null
  });

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!canEdit) {
      alert("Chỉ Trưởng ngành được thêm/sửa chi tiết khi kế hoạch ở trạng thái Nháp hoặc Từ chối.");
      return;
    }

    try {
      const payload = buildPayload();

      if (editingId) {
        await axios.put(`${API_URL}/chitiet/${editingId}`, payload);
        alert("Cập nhật chi tiết thành công");
      } else {
        await axios.post(`${API_URL}/${plan.plan_id}/chitiet`, payload);
        alert("Thêm chi tiết thành công");
      }

      resetForm();
      loadDetails();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handleEdit = (item) => {
    if (!canEdit) return;

    setEditingId(item.detail_id);
    setShowForm(true);
    setForm({
      trang_bi_id: item.trang_bi_id || "",
      stt: item.stt || "",
      noi_dung_cong_viec: [item.noi_dung_cong_viec, item.phuong_phap_thuc_hien]
        .filter(Boolean)
        .join("\n"),
      phuong_phap_thuc_hien: "",
      du_tinh_so_nguoi: item.du_tinh_so_nguoi || "",
      du_tinh_thoi_gian: item.du_tinh_thoi_gian || "",
      thuc_te_so_nguoi: item.thuc_te_so_nguoi || "",
      thuc_te_thoi_gian: item.thuc_te_thoi_gian || "",
      ket_qua: item.ket_qua || "",
      ghi_chu: item.ghi_chu || ""
    });
  };

  const handleDelete = async (item) => {
    if (!canEdit) return;
    if (!window.confirm("Xóa dòng chi tiết này?")) return;

    try {
      await axios.delete(`${API_URL}/chitiet/${item.detail_id}`);
      alert("Xóa chi tiết thành công");
      loadDetails();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const handlePrint = () => {
    const safePlanName = String(plan.ten_ke_hoach || "Ke hoach BQDP-KSDK")
      .replace(/[\\/:*?"<>|]/g, "-")
      .trim();
    const escapeHtml = (value) =>
      String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    const formatCell = (value) => {
      const text = value === null || value === undefined || value === ""
        ? "-"
        : String(value);
      return escapeHtml(text).replace(/\r?\n/g, "<br />");
    };
    const printRows = sortedDetails.length > 0
      ? sortedDetails.map((item, index) => {
          const previousItem = sortedDetails[index - 1];
          const shouldShowBranch =
            isAggregatePlan &&
            (!previousItem || previousItem.nganh_id !== item.nganh_id);
          const shouldShowEquipment =
            !previousItem ||
            shouldShowBranch ||
            getPlanBookGroupKey(previousItem) !== getPlanBookGroupKey(item);
          const shouldShowWorkGroup =
            shouldShowEquipment ||
            !previousItem?.workGroup ||
            previousItem.workGroup.title !== item.workGroup.title;
          const rows = [];

          if (shouldShowBranch) {
            rows.push(`
              <tr class="branch-row">
                <td colspan="8">NGÀNH ${formatCell(item.ten_nganh || item.nganh_id)}${
                  item.nguoi_lap ? ` - ${formatCell(item.nguoi_lap)}` : ""
                }</td>
              </tr>
            `);
          }

          if (shouldShowEquipment) {
            rows.push(`
              <tr class="equipment-row">
                <td>*</td>
                <td colspan="7">${formatCell(getPlanBookGroupTitle(item))}</td>
              </tr>
            `);
          }

          if (shouldShowWorkGroup) {
            rows.push(`
              <tr class="work-group-row">
                <td>${formatCell(item.workGroup?.stt)}</td>
                <td colspan="7">${formatCell(item.workGroup?.title)}</td>
              </tr>
            `);
          }

          rows.push(`
            <tr>
              <td class="center">${formatCell(item.stt || index + 1)}</td>
              <td>${formatCell(item.parsed?.content)}</td>
              <td class="center">${formatCell(item.du_tinh_so_nguoi)}</td>
              <td class="center">${formatCell(item.du_tinh_thoi_gian)}</td>
              <td>${formatCell(item.parsed?.phuongTienDungCu)}</td>
              <td>${formatCell(item.parsed?.vatTu)}</td>
              <td>${formatCell(item.parsed?.tckt)}</td>
              <td>${formatCell(item.ket_qua)}</td>
            </tr>
          `);

          return rows.join("");
        }).join("")
      : '<tr><td colspan="8" class="empty">Chưa có chi tiết kế hoạch</td></tr>';
    const printWindow = window.open("", "_blank", "width=1200,height=900");

    if (!printWindow) {
      alert("Trình duyệt đang chặn cửa sổ in. Vui lòng cho phép cửa sổ bật lên.");
      return;
    }

    try {
      printWindow.document.open();
      printWindow.document.write(`
        <!doctype html>
        <html lang="vi">
          <head>
            <meta charset="UTF-8" />
            <title>${escapeHtml(safePlanName)}</title>
            <style>
              @page { size: A4 landscape; margin: 10mm; }
              * { box-sizing: border-box; }
              html, body { margin: 0; padding: 0; background: #fff; color: #000; }
              body { width: 100%; font-family: "Times New Roman", Times, serif; font-size: 12px; }
              .print-header { margin-bottom: 12px; text-align: center; }
              .print-header h1 { margin: 0; font-size: 17px; text-transform: uppercase; }
              .print-header h2 { margin: 4px 0 0; font-size: 15px; text-transform: uppercase; }
              .print-header p { margin: 4px 0 0; font-size: 13px; }
              .print-header strong { display: block; margin-top: 4px; }
              table { width: 100%; table-layout: fixed; border-collapse: collapse; }
              thead { display: table-header-group; }
              tr { break-inside: avoid; page-break-inside: avoid; }
              th, td { border: 1px solid #000; padding: 5px; vertical-align: middle; line-height: 1.25; }
              th { font-weight: 700; text-align: center; }
              th:nth-child(1) { width: 4%; }
              th:nth-child(2) { width: 31%; }
              th:nth-child(3) { width: 7%; }
              th:nth-child(4) { width: 10%; }
              th:nth-child(5) { width: 14%; }
              th:nth-child(6) { width: 10%; }
              th:nth-child(7), th:nth-child(8) { width: 12%; }
              .center { text-align: center; }
              .branch-row td { background: #e8f4fb; font-weight: 700; text-transform: uppercase; }
              .equipment-row td { background: #f2f2f2; font-weight: 700; }
              .work-group-row td { font-weight: 700; text-transform: uppercase; }
              .empty { padding: 22px; text-align: center; font-style: italic; }
              .remarks { margin-top: 18px; font-size: 13px; }
              .remarks div { height: 24px; border-bottom: 1px dotted #000; }
              .signature { margin-top: 14px; padding-right: 70px; text-align: right; font-size: 13px; font-weight: 700; }
            </style>
          </head>
          <body>
            <header class="print-header">
              <h1>PHIẾU CÔNG NGHỆ BQĐP - KSĐK NGÀY KỸ THUẬT ${formatCell(String(plan.loai_ke_hoach || "").toUpperCase())}</h1>
              <h2>${
                isAggregatePlan
                  ? `TỔNG HỢP CÁC NGÀNH / TÀU ${formatCell(plan.ten_tau || plan.tau_id)}`
                  : `CỦA NGÀNH ${formatCell(plan.ten_nganh)} / TÀU ${formatCell(plan.ten_tau || plan.tau_id)}`
              }</h2>
              <p>${formatCell(plan.dot_ke_hoach || plan.ten_ke_hoach)}</p>
              <p>${formatCell(formatDateLongVN(plan.tu_ngay))}</p>
              <strong>Thực hiện: ${formatCell(plan.nguoi_lap)}</strong>
            </header>
            <table>
              <thead>
                <tr>
                  <th rowspan="2">TT</th>
                  <th rowspan="2">Nội dung công việc</th>
                  <th rowspan="2">Số người</th>
                  <th rowspan="2">Dự kiến thời gian</th>
                  <th colspan="2">Bảo đảm</th>
                  <th rowspan="2">TCKT</th>
                  <th rowspan="2">Kết quả</th>
                </tr>
                <tr><th>Phương tiện, Dụng cụ</th><th>Vật tư</th></tr>
              </thead>
              <tbody>${printRows}</tbody>
            </table>
            <div class="remarks"><strong>* Nhận xét:</strong><div></div><div></div></div>
            <div class="signature">NHÓM TRƯỞNG</div>
          </body>
        </html>
      `);
      printWindow.document.close();

      const openPrintDialog = async () => {
        await printWindow.document.fonts?.ready;
        await new Promise((resolve) => window.setTimeout(resolve, 300));
        printWindow.focus();
        printWindow.print();
      };

      openPrintDialog().catch(() => {
        printWindow.close();
        alert("Không thể mở hộp thoại in. Vui lòng thử lại trên Chrome hoặc Edge.");
      });
    } catch {
      printWindow.close();
      alert("Không thể mở hộp thoại in. Vui lòng thử lại trên Chrome hoặc Edge.");
    }
  };

  const toggleTemplateRow = (rowId) => {
    setSelectedTemplateRows((prev) =>
      prev.includes(rowId)
        ? prev.filter((item) => item !== rowId)
        : [...prev, rowId]
    );
  };

  const fillFormFromTemplate = (row) => {
    if (!selectedTemplateEquipmentId) {
      alert("Vui lòng chọn trang bị áp dụng trước.");
      return;
    }

    setEditingId(null);
    setShowForm(true);
    setForm({
      ...emptyForm,
      trang_bi_id: selectedTemplateEquipmentId,
      stt: row.stt || "",
      noi_dung_cong_viec: buildCombinedContent(row),
      du_tinh_so_nguoi: row.du_tinh_so_nguoi || "",
      du_tinh_thoi_gian: row.du_tinh_thoi_gian || "",
      ket_qua: ""
    });
  };

  const addSelectedTemplateRows = async () => {
    if (!selectedTemplateEquipmentId) {
      alert("Vui lòng chọn trang bị áp dụng trước.");
      return;
    }

    if (!technologyForm) {
      alert("Trang bị này chưa có phiếu công nghệ cho chu kỳ kế hoạch.");
      return;
    }

    const rows = (technologyForm.chi_tiet || []).filter(
      (row) => !row.is_nhom && selectedTemplateRows.includes(row.mau_detail_id)
    );

    if (rows.length === 0) {
      alert("Vui lòng chọn ít nhất một dòng công việc trong phiếu.");
      return;
    }

    try {
      for (const row of rows) {
        await axios.post(`${API_URL}/${plan.plan_id}/chitiet`, {
          trang_bi_id: Number(selectedTemplateEquipmentId),
          stt: Number(row.stt) || null,
          noi_dung_cong_viec: buildCombinedContent(row),
          phuong_phap_thuc_hien: "",
          du_tinh_so_nguoi: row.du_tinh_so_nguoi ? Number(row.du_tinh_so_nguoi) : null,
          du_tinh_thoi_gian: row.du_tinh_thoi_gian || "",
          thuc_te_so_nguoi: null,
          thuc_te_thoi_gian: "",
          ket_qua: "",
          ghi_chu: technologyForm.so_phieu
            ? `Phiếu công nghệ số ${technologyForm.so_phieu}`
            : ""
        });
      }

      alert(`Đã thêm ${rows.length} dòng từ phiếu công nghệ.`);
      setSelectedTemplateRows([]);
      loadDetails();
    } catch (err) {
      alert("Lỗi: " + (err.response?.data?.error || err.message));
    }
  };

  const filteredDetails = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    if (!keyword) return details;

    return details.filter((item) =>
      [
        item.ten_trang_bi,
        item.ma_trang_bi,
        item.ten_nganh,
        item.nguoi_lap,
        item.noi_dung_cong_viec,
        item.phuong_phap_thuc_hien,
        item.ket_qua,
        item.ghi_chu
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword))
    );
  }, [details, search]);

  const enrichedDetails = useMemo(
    () =>
      filteredDetails.map((item) => {
        const parsed = parseWorkContent(item);
        const workGroup = findTemplateGroupForDetail(
          item,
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
    [filteredDetails, templateFormsByEquipment]
  );

  const sortedDetails = useMemo(
    () =>
      [...enrichedDetails].sort((a, b) => {
        if (isAggregatePlan) {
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

        const noteCompare = String(a.ghi_chu || "").localeCompare(String(b.ghi_chu || ""), "vi");
        if (noteCompare !== 0) return noteCompare;

        const groupCompare = a.workGroupSort - b.workGroupSort;
        if (groupCompare !== 0) return groupCompare;

        const groupTitleCompare = String(a.workGroup.title || "").localeCompare(
          String(b.workGroup.title || ""),
          "vi"
        );
        if (groupTitleCompare !== 0) return groupTitleCompare;

        return Number(a.stt || 0) - Number(b.stt || 0) || Number(a.detail_id || 0) - Number(b.detail_id || 0);
      }),
    [enrichedDetails, isAggregatePlan]
  );
  const renderPlanBookRows = (rows, startIndex = 0, showActions = false) =>
    rows.map((item, index) => {
      const previousItem = rows[index - 1];
      const shouldShowBranch =
        isAggregatePlan &&
        (!previousItem || previousItem.nganh_id !== item.nganh_id);
      const shouldShowGroup =
        !previousItem ||
        shouldShowBranch ||
        getPlanBookGroupKey(previousItem) !== getPlanBookGroupKey(item);
      const shouldShowWorkGroup =
        shouldShowGroup ||
        !previousItem?.workGroup ||
        previousItem.workGroup.title !== item.workGroup.title;

      return (
        <Fragment key={`${showActions ? "screen" : "print"}-${item.detail_id}`}>
          {shouldShowBranch && (
            <tr className="document-branch-row">
              <td colSpan={showActions ? "9" : "8"}>
                NGÀNH {item.ten_nganh || item.nganh_id || "-"}
                {item.nguoi_lap ? ` - ${item.nguoi_lap}` : ""}
              </td>
            </tr>
          )}

          {shouldShowGroup && (
            <tr className="document-equipment-row">
              <td>*</td>
              <td colSpan={showActions ? "8" : "7"}>
                {getPlanBookGroupTitle(item)}
              </td>
            </tr>
          )}

          {shouldShowWorkGroup && (
            <tr className="document-work-group-row">
              <td>{item.workGroup.stt}</td>
              <td colSpan={showActions ? "8" : "7"}>{item.workGroup.title}</td>
            </tr>
          )}

          <tr>
            <td>{item.stt || startIndex + index + 1}</td>
            <td className="work-content-cell">
              <strong>{item.parsed.content || "-"}</strong>
            </td>
            <td>{item.du_tinh_so_nguoi || "-"}</td>
            <td>{item.du_tinh_thoi_gian || "-"}</td>
            <td>{item.parsed.phuongTienDungCu || "-"}</td>
            <td>{item.parsed.vatTu || "-"}</td>
            <td>{item.parsed.tckt || "-"}</td>
            <td>{item.ket_qua || "-"}</td>
            {showActions && (
              <td className="maintenance-actions">
                <button className="edit-action" onClick={() => handleEdit(item)}>Sửa</button>
                <button className="danger-action" onClick={() => handleDelete(item)}>Xóa</button>
              </td>
            )}
          </tr>
        </Fragment>
      );
    });

  return (
    <div className="maintenance-plan-page maintenance-detail-page">
      <div className="maintenance-header">
        <div>
          <h2>KẾ HOẠCH BQĐP VÀ KSĐK</h2>
          <p>{plan.ten_ke_hoach}</p>
        </div>

        <div className="maintenance-header-actions">
          <input
            className="maintenance-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm trang bị, nội dung, kết quả..."
          />

          <button className="back-link detail-back-action" onClick={onBack}>
            Quay lại
          </button>

          <button type="button" className="print-action" onClick={handlePrint}>
            In kế hoạch
          </button>

          {canEdit && (
            <button
              className="primary-action"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
            >
              Thêm chi tiết
            </button>
          )}
        </div>
      </div>

      <div className="plan-book-summary">
        <div>
          <span>Tên kế hoạch</span>
          <strong>{plan.ten_ke_hoach}</strong>
        </div>
        <div>
          <span>Chu kỳ</span>
          <strong>{plan.loai_ke_hoach}</strong>
        </div>
        <div>
          <span>Đợt tổng hợp</span>
          <strong>{plan.dot_ke_hoach || plan.ten_ke_hoach || "-"}</strong>
        </div>
        <div>
          <span>Người lập</span>
          <strong>{plan.nguoi_lap || "-"}</strong>
        </div>
        <div>
          <span>Trạng thái</span>
          <strong>{plan.trang_thai}</strong>
        </div>
      </div>

      {canEdit && hasCycle && (
        <div className="technology-form-panel">
          <div className="technology-form-title">
            <div>
              <h3>{technologyForm?.ten_phieu || "PHIẾU CÔNG NGHỆ BQĐP - KSĐK"}</h3>
              <p>
                {technologyForm
                  ? `PHIẾU SỐ: ${technologyForm.so_phieu} - TÊN TRANG BỊ: ${technologyForm.ten_trang_bi}`
                  : `Chọn trang bị để lấy phiếu công nghệ ${plan.loai_ke_hoach}`}
              </p>
            </div>

            <div className="technology-form-controls">
              <select
                value={selectedTemplateEquipmentId}
                onChange={(e) => setSelectedTemplateEquipmentId(e.target.value)}
              >
                <option value="">-- Chọn trang bị áp dụng --</option>
                {equipment.map((item) => (
                  <option key={item.trang_bi_id} value={item.trang_bi_id}>
                    {item.ma_trang_bi} - {item.ten_trang_bi}
                  </option>
                ))}
              </select>

              <button className="primary-action" onClick={addSelectedTemplateRows}>
                Thêm các dòng đã chọn
              </button>
            </div>
          </div>

          {loadingTechnologyForm ? (
            <div className="empty-row">Đang tải phiếu công nghệ...</div>
          ) : technologyForm ? (
            <div className="technology-form-table-wrap">
              <table className="technology-form-table">
                <thead>
                  <tr>
                    <th>Chọn</th>
                    <th>TT</th>
                    <th>Nội dung và phương pháp</th>
                    <th>Dự kiến số người</th>
                    <th>Dự kiến thời gian</th>
                    <th>Bảo đảm</th>
                    <th>TCKT</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {(technologyForm.chi_tiet || []).map((row) => (
                    <tr key={row.mau_detail_id} className={row.is_nhom ? "technology-group-row" : ""}>
                      <td>
                        {!row.is_nhom && (
                          <input
                            type="checkbox"
                            checked={selectedTemplateRows.includes(row.mau_detail_id)}
                            onChange={() => toggleTemplateRow(row.mau_detail_id)}
                          />
                        )}
                      </td>
                      <td>{row.stt}</td>
                      <td>{row.noi_dung_va_phuong_phap}</td>
                      <td>{row.du_tinh_so_nguoi || "-"}</td>
                      <td>{row.du_tinh_thoi_gian || "-"}</td>
                      <td>{row.bao_dam || "-"}</td>
                      <td>{row.tckt || "-"}</td>
                      <td>
                        {!row.is_nhom && (
                          <button className="detail-action" onClick={() => fillFormFromTemplate(row)}>
                            Chọn sửa trước
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="technology-empty-note">
              Trang bị này chưa có phiếu công nghệ chu kỳ {plan.loai_ke_hoach}. Cần nhập mẫu phiếu vào CSDL trước.
            </div>
          )}
        </div>
      )}

      {showForm && canEdit && (
        <div className="maintenance-form-box">
          <h3>{editingId ? "Cập nhật chi tiết" : "Thêm chi tiết kế hoạch"}</h3>

          <form className="maintenance-detail-form" onSubmit={handleSubmit}>
            <label>
              STT
              <input type="number" name="stt" value={form.stt} onChange={handleChange} placeholder="Tự động nếu bỏ trống" />
            </label>

            <label>
              Trang bị
              <select name="trang_bi_id" value={form.trang_bi_id} onChange={handleChange} required>
                <option value="">-- Chọn trang bị --</option>
                {equipment.map((item) => (
                  <option key={item.trang_bi_id} value={item.trang_bi_id}>
                    {item.ma_trang_bi} - {item.ten_trang_bi}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-wide">
              Nội dung và phương pháp thực hiện
              <textarea name="noi_dung_cong_viec" value={form.noi_dung_cong_viec} onChange={handleChange} required />
            </label>

            <label>
              Dự tính số người
              <input type="number" name="du_tinh_so_nguoi" value={form.du_tinh_so_nguoi} onChange={handleChange} />
            </label>

            <label>
              Dự tính thời gian
              <input name="du_tinh_thoi_gian" value={form.du_tinh_thoi_gian} onChange={handleChange} placeholder="Ví dụ: 2 giờ" />
            </label>

            <label>
              Thực tế số người
              <input type="number" name="thuc_te_so_nguoi" value={form.thuc_te_so_nguoi} onChange={handleChange} />
            </label>

            <label>
              Thực tế thời gian
              <input name="thuc_te_thoi_gian" value={form.thuc_te_thoi_gian} onChange={handleChange} placeholder="Ví dụ: 2 giờ" />
            </label>

            <label>
              Ghi chú
              <input name="ghi_chu" value={form.ghi_chu} onChange={handleChange} />
            </label>

            <div className="form-actions form-wide">
              <button type="submit" className="primary-action">
                {editingId ? "Lưu cập nhật" : "Lưu chi tiết"}
              </button>
              <button type="button" className="secondary-action" onClick={resetForm}>
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="maintenance-table-card plan-book-card screen-plan-book-card">
        <table className="maintenance-detail-table maintenance-document-table">
          <thead>
            <tr>
              <th rowSpan="2">TT</th>
              <th rowSpan="2">Nội dung công việc</th>
              <th rowSpan="2">Số người</th>
              <th rowSpan="2">Dự kiến thời gian</th>
              <th colSpan="2">Bảo đảm</th>
              <th rowSpan="2">TCKT</th>
              <th rowSpan="2">Kết quả</th>
              {canEdit && <th rowSpan="2">Thao tác</th>}
            </tr>
            <tr>
              <th>Phương tiện, Dụng cụ</th>
              <th>Vật tư</th>
            </tr>
          </thead>
          <tbody>
            {sortedDetails.length > 0 ? (
              renderPlanBookRows(sortedDetails, 0, canEdit)
            ) : (
              <tr>
                <td colSpan={canEdit ? "9" : "8"} className="empty-row">
                  Chưa có chi tiết kế hoạch
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div
        id={`maintenance-print-document-${planRecordId}`}
        className="maintenance-print-document print-only"
      >
        <div className="print-document-header">
          <h3>PHIẾU CÔNG NGHỆ BQĐP - KSĐK NGÀY KỸ THUẬT {String(plan.loai_ke_hoach || "").toUpperCase()}</h3>
          <h4>
            {isAggregatePlan
              ? `TỔNG HỢP CÁC NGÀNH / TÀU ${plan.ten_tau || plan.tau_id || "-"}`
              : `CỦA NGÀNH ${plan.ten_nganh || "-"} / TÀU ${plan.ten_tau || plan.tau_id || "-"}`}
          </h4>
          <p>{plan.dot_ke_hoach || plan.ten_ke_hoach || ""}</p>
          <p>{formatDateLongVN(plan.tu_ngay)}</p>
          <strong>Thực hiện: {plan.nguoi_lap || "-"}</strong>
        </div>

        <div className="maintenance-table-card plan-book-card print-plan-book-card">
        <table className="maintenance-detail-table maintenance-document-table">
          <thead>
            <tr>
              <th rowSpan="2">TT</th>
              <th rowSpan="2">Nội dung công việc</th>
              <th rowSpan="2">Số người</th>
              <th rowSpan="2">Dự kiến thời gian</th>
              <th colSpan="2">Bảo đảm</th>
              <th rowSpan="2">TCKT</th>
              <th rowSpan="2">Kết quả</th>
            </tr>
            <tr>
              <th>Phương tiện, Dụng cụ</th>
              <th>Vật tư</th>
            </tr>
          </thead>
          <tbody>
            {sortedDetails.length > 0 ? (
              renderPlanBookRows(sortedDetails)
            ) : (
              <tr>
                <td colSpan="8" className="empty-row">
                  Chưa có chi tiết kế hoạch
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="print-remarks">
          <strong>* Nhận xét:</strong>
          <div></div>
          <div></div>
        </div>

        <div className="print-signature">
          <strong>NHÓM TRƯỞNG</strong>
        </div>
        </div>
      </div>
    </div>
  );
}

export default ChiTietKeHoachBaoQuan;
