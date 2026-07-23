import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import InventorySessionManager from "../components/InventorySessionManager";
import "./BaoCaoThongKe.css";

const API_URL = "http://localhost:3000/api/baocao/tongquan";
const numberFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

const getYearStart = () => `${new Date().getFullYear()}-01-01`;
const getYearEnd = () => `${new Date().getFullYear()}-12-31`;
const toNumber = (value) => Number(value || 0);
const formatNumber = (value) => numberFormat.format(toNumber(value));

const normalizeText = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

const formatDateVN = (value) => {
  if (!value) return "-";
  const dateText = String(value).slice(0, 10);
  const [year, month, day] = dateText.split("-");
  return year && month && day ? `${day}/${month}/${year}` : dateText;
};

const formatDateTimeVN = (value) => {
  if (!value) return "-";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(value));
};

const sumValues = (items) =>
  items.reduce((total, item) => total + toNumber(item.value), 0);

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

function BreakdownPanel({ title, items }) {
  const total = sumValues(items);

  return (
    <section className="report-panel">
      <div className="report-panel-heading">
        <h3>{title}</h3>
        <span>{formatNumber(total)}</span>
      </div>

      {items.length > 0 ? (
        <div className="report-breakdown">
          {items.map((item) => {
            const percent = total > 0
              ? Math.round((toNumber(item.value) / total) * 100)
              : 0;

            return (
              <div className="report-breakdown-row" key={`${title}-${item.label}`}>
                <div className="report-breakdown-label">
                  <span className={`report-dot ${statusTone(item.label)}`} />
                  <span title={item.label}>{item.label}</span>
                </div>
                <div className="report-breakdown-value">
                  <strong>{formatNumber(item.value)}</strong>
                  <span>{percent}%</span>
                </div>
                <div className="report-progress">
                  <div
                    className={statusTone(item.label)}
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="report-empty">Chưa có dữ liệu trong khoảng thời gian này.</p>
      )}
    </section>
  );
}

function OfficialInventory({ inventory }) {
  const exportCsv = () => {
    const header = [
      "Mã số",
      "Tên trang bị kỹ thuật",
      "ĐVT",
      "Số lượng sổ sách",
      "Số lượng thực tế",
      "Cấp 1",
      "Cấp 2",
      "Cấp 3",
      "Cấp 4",
      "Cấp 5",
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
      row.cap_1,
      row.cap_2,
      row.cap_3,
      row.cap_4,
      row.cap_5,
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

      <div className="official-inventory-sheet">
        <div className="inventory-form-code">Mẫu số 01/TB-N1</div>
        <h2>BIÊN BẢN KIỂM KÊ TRANG BỊ KỸ THUẬT</h2>
        <p>
          Đợt: {inventory.session.ten_dot} ({inventory.session.ma_dot})
        </p>
        <p>
          Từ {formatDateVN(inventory.session.tu_ngay)} đến{" "}
          {formatDateVN(inventory.session.den_ngay)} · Người chốt:{" "}
          {inventory.session.nguoi_chot || "-"}
        </p>

        <div className="inventory-table-wrap">
          <table className="inventory-table">
            <thead>
              <tr>
                <th rowSpan="2">Mã số</th>
                <th rowSpan="2">Tên trang bị kỹ thuật</th>
                <th rowSpan="2">ĐVT</th>
                <th rowSpan="2">Sổ sách</th>
                <th colSpan="6">Kiểm tra thực tế</th>
                <th colSpan="2">So sánh</th>
                <th rowSpan="2">Thuyết minh</th>
              </tr>
              <tr>
                <th>Tổng</th>
                <th>Cấp 1</th>
                <th>Cấp 2</th>
                <th>Cấp 3</th>
                <th>Cấp 4</th>
                <th>Cấp 5</th>
                <th>Thừa</th>
                <th>Thiếu</th>
              </tr>
            </thead>
            <tbody>
              {inventory.rows.map((row) => (
                <tr key={row.chi_tiet_kiem_ke_id}>
                  <td>{row.ma_so}</td>
                  <td>{row.ten_trang_bi}</td>
                  <td>{row.don_vi_tinh}</td>
                  <td>{formatNumber(row.so_luong_so_sach)}</td>
                  <td>{formatNumber(row.so_luong_thuc_te)}</td>
                  <td>{formatNumber(row.cap_1)}</td>
                  <td>{formatNumber(row.cap_2)}</td>
                  <td>{formatNumber(row.cap_3)}</td>
                  <td>{formatNumber(row.cap_4)}</td>
                  <td>{formatNumber(row.cap_5)}</td>
                  <td>{formatNumber(row.thua)}</td>
                  <td>{formatNumber(row.thieu)}</td>
                  <td>{row.thuyet_minh || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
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

function BaoCaoThongKe({ user }) {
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
            "Không thể tải dashboard báo cáo."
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
          <span className="report-eyebrow">{data?.audience?.title || "Dashboard báo cáo"}</span>
          <h2>Báo cáo thống kê theo vai trò</h2>
          <p>
            {data?.audience?.description ||
              "Dữ liệu được giới hạn tự động theo tài khoản đăng nhập."}
          </p>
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
            {loading ? "Đang tổng hợp..." : "Áp dụng"}
          </button>
        </form>
      </header>

      {error && <div className="report-alert">{error}</div>}

      <section className="report-scope">
        <div>
          <span>Phạm vi</span>
          <strong>{data?.scope?.title || "Đang xác định"}</strong>
        </div>
        <div className="scope-detail">
          <span>Đơn vị</span>
          <strong>{data?.scope?.detail || "-"}</strong>
        </div>
        <div>
          <span>Người dùng</span>
          <strong>{data?.scope?.user?.ho_ten || user?.ho_ten || "-"}</strong>
        </div>
        <div>
          <span>Vai trò</span>
          <strong>{data?.scope?.user?.ten_vai_tro || user?.ten_vai_tro || "-"}</strong>
        </div>
      </section>

      <section className="report-stat-grid">
        {(data?.cards || []).map((card) => (
          <article className={`report-stat ${card.tone}`} key={card.key}>
            <span>{card.label}</span>
            <strong>{formatNumber(card.value)}</strong>
            <small>{card.help}</small>
          </article>
        ))}
      </section>

      {(data?.actionItems || []).length > 0 && (
        <section className="action-panel">
          <div className="report-panel-heading">
            <div>
              <span className="report-eyebrow">Cần chú ý</span>
              <h3>Nội dung cần xử lý</h3>
            </div>
            <span>{data.actionItems.length} nhóm</span>
          </div>
          <div className="action-grid">
            {data.actionItems.map((item) => (
              <article className={`action-item ${item.severity}`} key={item.title}>
                <strong>{formatNumber(item.value)}</strong>
                <div>
                  <h4>{item.title}</h4>
                  <p>{item.description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="readiness-panel">
        <div className="report-panel-heading">
          <div>
            <span className="report-eyebrow">Mức sẵn sàng</span>
            <h3>{data?.readiness?.title || "Tổng hợp theo đơn vị"}</h3>
          </div>
          <span>{data?.readiness?.rows?.length || 0} nhóm</span>
        </div>
        <div className="readiness-list">
          {(data?.readiness?.rows || []).map((row) => (
            <div className="readiness-row" key={row.unit_name}>
              <div className="readiness-name">
                <strong>{row.unit_name}</strong>
                <span>
                  {formatNumber(row.good)}/{formatNumber(row.total)} tốt ·{" "}
                  {formatNumber(row.broken)} hỏng
                </span>
              </div>
              <div className="readiness-meter">
                <div style={{ width: `${toNumber(row.readiness_rate)}%` }} />
              </div>
              <strong className="readiness-value">
                {formatNumber(row.readiness_rate)}%
              </strong>
            </div>
          ))}
          {(data?.readiness?.rows || []).length === 0 && (
            <p className="report-empty">Chưa có trang bị trong phạm vi báo cáo.</p>
          )}
        </div>
      </section>

      <div className="report-grid">
        {(data?.breakdowns || []).map((breakdown) => (
          <BreakdownPanel
            key={breakdown.key}
            title={breakdown.title}
            items={breakdown.items || []}
          />
        ))}
      </div>

      <details className="kpi-definitions">
        <summary>Định nghĩa KPI đang áp dụng</summary>
        <dl>
          {Object.entries(data?.kpiDefinitions || {}).map(([key, value]) => (
            <div key={key}>
              <dt>{key.replaceAll("_", " ")}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </details>

      {data?.officialInventory ? (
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
      )}

      {data?.audience?.key &&
        data.audience.key !== "nhan_vien_ky_thuat" && (
          <InventorySessionManager
            user={user}
            defaultDates={appliedFilters}
            onFinalized={() => {
              setLoading(true);
              setReloadKey((current) => current + 1);
            }}
          />
        )}

      {data?.referenceInventory && (
        <ReferenceInventory inventory={data.referenceInventory} />
      )}
    </div>
  );
}

export default BaoCaoThongKe;
