import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import InventorySessionManager from "../components/InventorySessionManager";
import InventoryPrintSheet from "../components/InventoryPrintSheet";
import "./BaoCaoThongKe.css";

const API_URL = "http://localhost:3000/api/baocao/tongquan";

const getYearStart = () => `${new Date().getFullYear()}-01-01`;
const getYearEnd = () => `${new Date().getFullYear()}-12-31`;

const normalizeText = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

const formatDateTimeVN = (value) => {
  if (!value) return "-";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(value));
};

const statusTone = (label) => {
  const text = normalizeText(label);
  if (
    text.includes("hong") ||
    text.includes("loi") ||
    text.includes("tu choi") ||
    text.includes("qua han")
  ) {
    return "danger";
  }
  if (text.includes("cho") || text.includes("gui") || text.includes("dang")) {
    return "warning";
  }
  if (
    text.includes("tot") ||
    text.includes("binh thuong") ||
    text.includes("phe duyet") ||
    text.includes("hoan thanh") ||
    text.includes("ban hanh")
  ) {
    return "success";
  }
  return "neutral";
};

function OfficialInventory({ inventory }) {
  const exportCsv = () => {
    const header = [
      "Mã số",
      "Tên trang bị kỹ thuật",
      "ĐVT",
      "Số lượng sổ sách",
      "Số lượng thực tế",
      "Cấp trang bị",
      "Thừa",
      "Thiếu",
      "Thuyết minh"
    ];
    const rows = inventory.rows.map((row) => [
      row.ma_so,
      row.ten_trang_bi,
      row.don_vi_tinh,
      row.so_luong_so_sach,
      row.so_luong_thuc_te,
      row.cap_trang_bi ? `Cấp ${row.cap_trang_bi}` : "",
      row.thua,
      row.thieu,
      row.thuyet_minh || ""
    ]);
    const csv = [header, ...rows]
      .map((row) =>
        row
          .map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`)
          .join(",")
      )
      .join("\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kiem-ke-${inventory.session.ma_dot}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="official-inventory">
      <div className="inventory-toolbar">
        <div>
          <span className="official-badge">Số liệu đã chốt</span>
          <h3>Biên bản kiểm kê trang bị kỹ thuật</h3>
          <p>
            {inventory.session.ten_dot} · Chốt lúc{" "}
            {formatDateTimeVN(inventory.session.thoi_diem_chot)}
          </p>
        </div>
        <div className="inventory-actions">
          <button type="button" onClick={exportCsv}>Xuất CSV</button>
          <button type="button" onClick={() => window.print()}>In biểu mẫu</button>
        </div>
      </div>

      <InventoryPrintSheet
        session={inventory.session}
        rows={inventory.rows}
        className="official-inventory-sheet"
      />
    </section>
  );
}

function ReferenceInventory({ inventory }) {
  return (
    <details className="reference-inventory">
      <summary>
        <span>
          <strong>{inventory.title}</strong>
          <small>{inventory.rows.length} trang bị · không dùng để ký/chốt</small>
        </span>
        <span className="reference-badge">Tham khảo</span>
      </summary>

      <div className="reference-warning">{inventory.warning}</div>
      <div className="report-table-wrap">
        <table className="report-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Trang bị</th>
              <th>ĐVT tham khảo</th>
              <th>Tình trạng hiện tại</th>
              <th>Tàu</th>
              <th>Ngành</th>
            </tr>
          </thead>
          <tbody>
            {inventory.rows.map((row) => (
              <tr key={`${row.ma_so}-${row.ten_tau}-${row.ten_nganh}`}>
                <td>{row.ma_so || "-"}</td>
                <td>{row.ten_trang_bi}</td>
                <td>{row.don_vi_tinh}</td>
                <td>
                  <span className={`status-chip ${statusTone(row.tinh_trang)}`}>
                    {row.tinh_trang || "Chưa cập nhật"}
                  </span>
                </td>
                <td>{row.ten_tau}</td>
                <td>{row.ten_nganh}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function BaoCaoThongKe({
  user,
  focusInventorySessionId,
  onInventoryFocusHandled
}) {
  const initialFilters = useMemo(() => ({
    tu_ngay: getYearStart(),
    den_ngay: getYearEnd()
  }), []);
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const fetchReport = async () => {
      await Promise.resolve();

      if (!user?.session_token) {
        if (!cancelled) {
          setError("Phiên đăng nhập cũ không có mã xác thực. Vui lòng đăng xuất và đăng nhập lại.");
          setLoading(false);
        }
        return;
      }

      try {
        const response = await axios.get(API_URL, {
          headers: {
            Authorization: `Bearer ${user.session_token}`
          },
          params: {
            tu_ngay: appliedFilters.tu_ngay,
            den_ngay: appliedFilters.den_ngay
          }
        });

        if (!cancelled) {
          setData(response.data);
          setError("");
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError.response?.data?.error ||
            "Không thể tải dữ liệu kiểm kê."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchReport();
    return () => {
      cancelled = true;
    };
  }, [appliedFilters, reloadKey, user?.session_token]);

  const applyFilters = (event) => {
    event.preventDefault();
    if (draftFilters.tu_ngay > draftFilters.den_ngay) {
      setError("Từ ngày không được lớn hơn đến ngày.");
      return;
    }
    setLoading(true);
    setError("");
    setAppliedFilters({ ...draftFilters });
    setReloadKey((current) => current + 1);
  };

  return (
    <div className="report-page">
      <header className="report-header">
        <div>
          <span className="report-eyebrow">Quản lý kiểm kê</span>
          <h2>Kiểm kê trang bị kỹ thuật</h2>
          <p>Lập đợt, nhập số liệu, phê duyệt và chốt biên bản kiểm kê.</p>
        </div>

        <form className="report-actions" onSubmit={applyFilters}>
          <label>
            Từ ngày
            <input
              type="date"
              value={draftFilters.tu_ngay}
              onChange={(event) =>
                setDraftFilters((current) => ({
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
              value={draftFilters.den_ngay}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  den_ngay: event.target.value
                }))
              }
              required
            />
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Đang tải..." : "Xem dữ liệu"}
          </button>
        </form>
      </header>

      {error && <div className="report-alert">{error}</div>}

      <InventorySessionManager
        user={user}
        defaultDates={appliedFilters}
        focusSessionId={focusInventorySessionId}
        onFocusHandled={onInventoryFocusHandled}
        onFinalized={() => {
          setLoading(true);
          setReloadKey((current) => current + 1);
        }}
      />

      {!loading && (data?.officialInventory ? (
        <OfficialInventory inventory={data.officialInventory} />
      ) : (
        <section className="no-official-inventory">
          <div>
            <span className="report-eyebrow">Biểu mẫu kiểm kê chính thức</span>
            <h3>Chưa có đợt kiểm kê đã chốt trong phạm vi này</h3>
            <p>
              Chỉ đợt kiểm kê có số sổ sách, số thực tế, cấp chất lượng,
              người kiểm kê và thời điểm chốt mới được phép in/xuất chính thức.
            </p>
          </div>
        </section>
      ))}

      {data?.referenceInventory && (
        <ReferenceInventory inventory={data.referenceInventory} />
      )}
    </div>
  );
}

export default BaoCaoThongKe;
