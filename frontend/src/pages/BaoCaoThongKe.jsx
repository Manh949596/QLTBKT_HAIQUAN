import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./BaoCaoThongKe.css";

const API_URL = "http://localhost:3000/api/baocao/tongquan";

const getYearStart = () => `${new Date().getFullYear()}-01-01`;
const getYearEnd = () => `${new Date().getFullYear()}-12-31`;

const numberFormat = new Intl.NumberFormat("vi-VN");

const toNumber = (value) => Number(value || 0);

const formatNumber = (value) => numberFormat.format(toNumber(value));

const formatDateVN = (value) => {
  if (!value) return "...";

  const [year, month, day] = String(value).split("-");
  if (!year || !month || !day) return value;

  return `${day}/${month}/${year}`;
};

const sumValues = (items) =>
  items.reduce((total, item) => total + toNumber(item.value), 0);

const statusClassName = (label) => {
  const text = String(label || "").toLowerCase();

  if (text.includes("từ chối") || text.includes("hỏng")) return "danger";
  if (text.includes("chờ") || text.includes("gửi")) return "warning";
  if (text.includes("duyệt") || text.includes("tốt")) return "success";
  return "neutral";
};

function SimpleBreakdown({ title, items, emptyText = "Chưa có dữ liệu" }) {
  const total = sumValues(items);

  return (
    <section className="report-panel">
      <div className="report-panel-heading">
        <h3>{title}</h3>
        <span>{formatNumber(total)}</span>
      </div>

      <div className="report-breakdown">
        {items.length > 0 ? (
          items.map((item) => {
            const percent = total > 0 ? Math.round((toNumber(item.value) / total) * 100) : 0;

            return (
              <div className="report-breakdown-row" key={item.label}>
                <div className="report-breakdown-label">
                  <span className={`report-dot ${statusClassName(item.label)}`} />
                  <span>{item.label}</span>
                </div>
                <div className="report-breakdown-value">
                  <strong>{formatNumber(item.value)}</strong>
                  <span>{percent}%</span>
                </div>
                <div className="report-progress">
                  <div style={{ width: `${percent}%` }} />
                </div>
              </div>
            );
          })
        ) : (
          <p className="report-empty">{emptyText}</p>
        )}
      </div>
    </section>
  );
}

function BaoCaoThongKe({ user }) {
  const [filters, setFilters] = useState({
    tu_ngay: getYearStart(),
    den_ngay: getYearEnd()
  });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    if (!user?.user_id) return;

    setLoading(true);
    setError("");

    try {
      const res = await axios.get(API_URL, {
        params: {
          user_id: user.user_id,
          ten_vai_tro: user.ten_vai_tro,
          hai_doi_id: user.hai_doi_id,
          tau_id: user.tau_id,
          nganh_id: user.nganh_id,
          tu_ngay: filters.tu_ngay,
          den_ngay: filters.den_ngay
        }
      });

      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || "Không thể tải báo cáo thống kê.");
    } finally {
      setLoading(false);
    }
  }, [filters.den_ngay, filters.tu_ngay, user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadReport();
  }, [loadReport]);

  const totals = data?.totals || {};
  const inventoryRows = useMemo(() => data?.inventoryRows || [], [data?.inventoryRows]);
  const inventoryGroups = useMemo(() => {
    const groups = new Map();

    inventoryRows.forEach((row) => {
      const key = row.nhom_trang_bi || "CHƯA PHÂN LOẠI";

      if (!groups.has(key)) {
        groups.set(key, []);
      }

      groups.get(key).push(row);
    });

    return Array.from(groups.entries());
  }, [inventoryRows]);

  const scopeDetails = [
    user?.ten_hai_doi,
    user?.ten_tau,
    user?.ten_nganh
  ].filter(Boolean).join(" - ");

  const summaryCards = [
    { label: "Hải đội", value: totals.tong_hai_doi },
    { label: "Tàu", value: totals.tong_tau },
    { label: "Ngành", value: totals.tong_nganh },
    { label: "Trang bị", value: totals.tong_trang_bi }
  ];

  const handleFilterChange = (event) => {
    setFilters((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const exportInventoryCsv = () => {
    const header = [
      "Ma so",
      "Ten ky hieu trang bi ky thuat",
      "DVT",
      "So luong theo so sach",
      "Tong so kiem tra",
      "Cap 1",
      "Cap 2",
      "Cap 3",
      "Cap 4",
      "Cap 5",
      "Thua",
      "Thieu",
      "Thuyet minh"
    ];

    const rows = inventoryRows.map((row) => [
      row.ma_so,
      row.ten_trang_bi,
      row.don_vi_tinh,
      row.so_luong_so_sach,
      row.tong_so_kiem_tra,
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

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `bien-ban-kiem-ke-${filters.tu_ngay}-${filters.den_ngay}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="report-page">
      <div className="report-header">
        <div>
          <h2>Báo cáo thống kê</h2>
          <p>
            {data?.scope?.description || "Tổng hợp dữ liệu theo phạm vi tài khoản đăng nhập."}
          </p>
        </div>

        <div className="report-actions">
          <label>
            Từ ngày
            <input
              type="date"
              name="tu_ngay"
              value={filters.tu_ngay}
              onChange={handleFilterChange}
            />
          </label>

          <label>
            Đến ngày
            <input
              type="date"
              name="den_ngay"
              value={filters.den_ngay}
              onChange={handleFilterChange}
            />
          </label>

          <button type="button" onClick={loadReport} disabled={loading}>
            {loading ? "Đang tải" : "Làm mới"}
          </button>
        </div>
      </div>

      {error && <div className="report-alert">{error}</div>}

      <section className="report-scope">
        <div>
          <span>Phạm vi báo cáo</span>
          <strong>{data?.scope?.title || "Đang xác định"}</strong>
        </div>
        <div>
          <span>Người dùng</span>
          <strong>{user?.ho_ten || "-"}</strong>
        </div>
        <div>
          <span>Vai trò</span>
          <strong>{user?.ten_vai_tro || "-"}</strong>
        </div>
        <div>
          <span>Đơn vị</span>
          <strong>{scopeDetails || "Toàn đơn vị"}</strong>
        </div>
      </section>

      <section className="report-stat-grid">
        {summaryCards.map((card) => (
          <div className="report-stat" key={card.label}>
            <span>{card.label}</span>
            <strong>{formatNumber(card.value)}</strong>
          </div>
        ))}
      </section>

      <div className="report-grid">
        <SimpleBreakdown
          title="Trang bị theo tình trạng"
          items={data?.equipmentByStatus || []}
        />
        <SimpleBreakdown
          title="Trang bị theo loại"
          items={data?.equipmentByType || []}
        />
        <SimpleBreakdown
          title="Đề nghị sửa chữa"
          items={data?.repairByStatus || []}
        />
        <SimpleBreakdown
          title="Kế hoạch bảo quản"
          items={data?.keHoachBaoQuanByStatus || []}
        />
      </div>

      <section className="report-panel report-wide-panel">
        <div className="report-panel-heading">
          <h3>Thống kê theo hải đội, tàu, ngành</h3>
          <span>{formatNumber(data?.equipmentByOrg?.length || 0)} dòng</span>
        </div>

        <div className="report-table-wrap">
          <table className="report-table">
            <thead>
              <tr>
                <th>Hải đội</th>
                <th>Tàu</th>
                <th>Ngành</th>
                <th>Tổng trang bị</th>
              </tr>
            </thead>
            <tbody>
              {(data?.equipmentByOrg || []).length > 0 ? (
                data.equipmentByOrg.map((item) => (
                  <tr key={`${item.ten_hai_doi}-${item.ten_tau}-${item.ten_nganh}`}>
                    <td>{item.ten_hai_doi}</td>
                    <td>{item.ten_tau}</td>
                    <td>{item.ten_nganh}</td>
                    <td>{formatNumber(item.tong_so)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="report-empty-cell">
                    Chưa có dữ liệu thống kê.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="inventory-report">
        <div className="inventory-toolbar">
          <div>
            <h3>Biên bản kiểm kê trang bị kỹ thuật</h3>
            <p>Mẫu số 01/TB-N1</p>
          </div>

          <div>
            <button type="button" onClick={exportInventoryCsv} disabled={!inventoryRows.length}>
              Xuất CSV
            </button>
            <button type="button" onClick={() => window.print()}>
              In báo cáo
            </button>
          </div>
        </div>

        <div className="inventory-sheet">
          <div className="inventory-form-code">Mẫu số 01/TB-N1</div>
          <h2>BIÊN BẢN KIỂM KÊ TRANG BỊ KỸ THUẬT</h2>
          <p className="inventory-subtitle">
            Dùng cho cấp trung đội, ban, tàu, xuồng, Hải đội bộ
          </p>
          <p>
            Đã kiểm kê trang bị kỹ thuật của {scopeDetails || data?.scope?.title || "đơn vị"} từ 0 giờ ngày{" "}
            {formatDateVN(filters.tu_ngay)} đến 0 giờ ngày {formatDateVN(filters.den_ngay)}
          </p>
          <p>Kết quả kiểm kê như sau:</p>

          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th rowSpan="2">Mã số</th>
                  <th rowSpan="2">Tên ký hiệu trang bị kỹ thuật</th>
                  <th rowSpan="2">ĐVT</th>
                  <th rowSpan="2">Số lượng theo sổ sách</th>
                  <th colSpan="6">Số lượng kiểm tra thực tế</th>
                  <th colSpan="2">So sánh</th>
                  <th rowSpan="2">Thuyết minh</th>
                </tr>
                <tr>
                  <th>Tổng số</th>
                  <th>Cấp 1</th>
                  <th>Cấp 2</th>
                  <th>Cấp 3</th>
                  <th>Cấp 4</th>
                  <th>Cấp 5</th>
                  <th>Thừa</th>
                  <th>Thiếu</th>
                </tr>
                <tr className="inventory-index-row">
                  <th>1</th>
                  <th>2</th>
                  <th>3</th>
                  <th>4</th>
                  <th>5</th>
                  <th>6</th>
                  <th>7</th>
                  <th>8</th>
                  <th>9</th>
                  <th>10</th>
                  <th>11</th>
                  <th>12</th>
                  <th>13</th>
                </tr>
              </thead>
              <tbody>
                {inventoryGroups.length > 0 ? (
                  inventoryGroups.map(([groupName, rows], groupIndex) => (
                    <Fragment key={groupName}>
                      <tr className="inventory-group-row" key={`${groupName}-group`}>
                        <td>{groupIndex + 1}</td>
                        <td>{groupName}</td>
                        <td />
                        <td />
                        <td />
                        <td />
                        <td />
                        <td />
                        <td />
                        <td />
                        <td />
                        <td />
                        <td />
                      </tr>

                      {rows.map((row) => (
                        <tr key={`${groupName}-${row.ma_so}-${row.ten_trang_bi}`}>
                          <td>{row.ma_so}</td>
                          <td>{row.ten_trang_bi}</td>
                          <td>{row.don_vi_tinh}</td>
                          <td>{formatNumber(row.so_luong_so_sach)}</td>
                          <td>{formatNumber(row.tong_so_kiem_tra)}</td>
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
                    </Fragment>
                  ))
                ) : (
                  <tr>
                    <td colSpan="13" className="report-empty-cell">
                      Chưa có trang bị trong phạm vi báo cáo.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

export default BaoCaoThongKe;
