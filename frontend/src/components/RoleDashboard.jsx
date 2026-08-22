import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./RoleDashboard.css";

const REPORT_API_URL = "http://localhost:3000/api/baocao/tongquan";
const numberFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();

const formatNumber = (value) => numberFormat.format(Number(value || 0));

const getRoleKey = (roleName) => {
  const role = normalizeRole(roleName);

  if (role.includes("nhan vien ky thuat")) return "nhan_vien_ky_thuat";
  if (role.includes("truong nganh")) return "truong_nganh";
  if (role.includes("thuyen truong")) return "thuyen_truong";
  if (role.includes("hai doi")) return "hai_doi";
  if (role.includes("lu doan")) return "lu_doan";
  return "quan_tri";
};

const dashboardProfiles = {
  nhan_vien_ky_thuat: {
    greeting: "Công việc kỹ thuật của bạn",
    quickActions: [
      { page: "trangbi", icon: "⚙", label: "Trang bị được giao", description: "Mở hồ sơ và nhật ký trang bị phụ trách" },
      { page: "dennghisuachua", icon: "✓", label: "Nhập kết quả", description: "Cập nhật kết quả bảo dưỡng, kiểm sửa" },
      { page: "dennghisuachua", icon: "🛠", label: "Báo hỏng", description: "Lập và theo dõi đề nghị sửa chữa" },
      { page: "baocao", icon: "▤", label: "Kiểm kê trang bị", description: "Thực hiện và theo dõi các đợt kiểm kê được phân công" }
    ]
  },
  truong_nganh: {
    greeting: "Điều hành ngành kỹ thuật",
    quickActions: [
      { page: "kehoachbaotri", icon: "＋", label: "Kế hoạch BQĐP - KSĐK", description: "Lập, gửi và theo dõi kế hoạch của ngành" },
      { page: "phieucongnghebaotri", icon: "▣", label: "Phiếu công nghệ", description: "Quản lý nội dung và quy trình kỹ thuật" },
      { page: "trangbi", icon: "👤", label: "Phân công trang bị", description: "Giao nhân viên chịu trách nhiệm từng máy" },
      { page: "dennghisuachua", icon: "🛠", label: "Bảo dưỡng sửa chữa", description: "Nhập kết quả và theo dõi đề nghị sửa chữa" }
    ]
  },
  thuyen_truong: {
    greeting: "Tình hình kỹ thuật của tàu",
    quickActions: [
      { page: "kehoachbaotri", icon: "✓", label: "Duyệt kế hoạch ngành", description: "Kiểm tra, tổng hợp kế hoạch BQĐP - KSĐK" },
      { page: "dennghisuachua", icon: "🛠", label: "Duyệt sửa chữa", description: "Xem và xử lý đề nghị của các ngành" },
      { page: "trangbi", icon: "⚙", label: "Trang bị trên tàu", description: "Theo dõi tình trạng và nhật ký mở máy" },
      { page: "baocao", icon: "▤", label: "Kiểm kê toàn tàu", description: "Theo dõi và phê duyệt kiểm kê của các ngành" }
    ]
  },
  hai_doi: {
    greeting: "Giám sát kỹ thuật Hải đội",
    quickActions: [
      { page: "kehoachbaotri", icon: "✓", label: "Duyệt kế hoạch tàu", description: "Xử lý bản tổng hợp từ Thuyền trưởng" },
      { page: "dennghisuachua", icon: "🛠", label: "Duyệt sửa chữa", description: "Theo dõi hồ sơ sửa chữa của các tàu" },
      { page: "trangbi", icon: "⚙", label: "Trang bị Hải đội", description: "Rà soát tình trạng theo tàu và ngành" },
      { page: "baocao", icon: "▤", label: "Kiểm kê Hải đội", description: "Theo dõi và phê duyệt kiểm kê của các tàu" }
    ]
  },
  lu_doan: {
    greeting: "Tổng quan chỉ huy Lữ đoàn",
    quickActions: [
      { page: "kehoach", icon: "✓", label: "Kế hoạch kỹ thuật", description: "Xem và phê duyệt kế hoạch toàn đơn vị" },
      { page: "dennghisuachua", icon: "🛠", label: "Hồ sơ sửa chữa", description: "Xử lý đề nghị sửa chữa cấp Lữ đoàn" },
      { page: "trangbi", icon: "⚙", label: "Tình trạng trang bị", description: "Theo dõi các điểm bất thường toàn đơn vị" },
      { page: "baocao", icon: "▤", label: "Kiểm kê Lữ đoàn", description: "Theo dõi và phê duyệt kiểm kê theo Hải đội" }
    ]
  },
  quan_tri: {
    greeting: "Kiểm soát dữ liệu hệ thống",
    quickActions: [
      { page: "nguoidung", icon: "👥", label: "Quản lý người dùng", description: "Tài khoản, vai trò và phạm vi đơn vị" },
      { page: "tau", icon: "⚓", label: "Cơ cấu đơn vị", description: "Hải đội, tàu và ngành kỹ thuật" },
      { page: "trangbi", icon: "⚙", label: "Dữ liệu trang bị", description: "Kiểm tra mã, đơn vị và tình trạng" },
      { page: "baocao", icon: "▤", label: "Quản lý kiểm kê", description: "Tạo đợt, theo dõi và chốt số liệu kiểm kê" }
    ]
  }
};

const cardTargets = {
  active_users: "nguoidung",
  assigned: "trangbi",
  broken: "trangbi",
  completed: "dennghisuachua",
  completion: "dennghisuachua",
  equipment: "trangbi",
  fleets: "tau",
  measurements: "trangbi",
  missing_data: "trangbi",
  missing_scope: "nguoidung",
  operation_hours: "trangbi",
  org_units: "tau",
  overdue: "dennghisuachua",
  pending: "kehoachbaotri",
  readiness: "trangbi",
  repair_backlog: "dennghisuachua",
  ships: "tau",
  stale_repairs: "dennghisuachua",
  unassigned: "trangbi"
};

const getActionTarget = (title) => {
  const normalizedTitle = normalizeRole(title);

  if (normalizedTitle.includes("phan cong") || normalizedTitle.includes("trang bi")) {
    return "trangbi";
  }
  if (normalizedTitle.includes("sua chua")) return "dennghisuachua";
  if (normalizedTitle.includes("ke hoach bao quan")) return "dennghisuachua";
  return "baocao";
};

function RoleDashboard({ user, onOpenPage }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const roleKey = getRoleKey(user?.ten_vai_tro);
  const profile = dashboardProfiles[roleKey];
  const currentYear = new Date().getFullYear();

  const loadDashboard = useCallback(async () => {
    if (!user?.session_token) {
      setError("Phiên đăng nhập chưa có mã xác thực. Vui lòng đăng xuất và đăng nhập lại.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await axios.get(REPORT_API_URL, {
        headers: {
          Authorization: `Bearer ${user.session_token}`
        },
        params: {
          tu_ngay: `${currentYear}-01-01`,
          den_ngay: `${currentYear}-12-31`
        }
      });
      setData(response.data);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
        "Không thể tải dữ liệu Dashboard. Vui lòng thử lại."
      );
    } finally {
      setLoading(false);
    }
  }, [currentYear, user]);

  useEffect(() => {
    const timer = window.setTimeout(loadDashboard, 0);
    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  const primaryBreakdown = useMemo(
    () => (data?.breakdowns || []).find((item) => (item.items || []).length > 0),
    [data?.breakdowns]
  );

  const openPage = (page) => {
    if (page) onOpenPage(page);
  };

  if (loading) {
    return (
      <div className="role-dashboard-state">
        <div className="role-dashboard-spinner" />
        <strong>Đang tổng hợp công việc theo vai trò...</strong>
      </div>
    );
  }

  if (error) {
    return (
      <div className="role-dashboard-state error">
        <span>!</span>
        <strong>Chưa tải được Dashboard</strong>
        <p>{error}</p>
        <button type="button" onClick={loadDashboard}>Thử lại</button>
      </div>
    );
  }

  return (
    <div className="role-dashboard">
      <div className="role-dashboard-toolbar">
        <button type="button" className="secondary" onClick={loadDashboard}>
          Làm mới
        </button>
        <button type="button" onClick={() => openPage("baocao")}>
          Mở kiểm kê
        </button>
      </div>

      <section className="role-dashboard-kpis" aria-label="Chỉ số tổng quan">
        {(data?.cards || []).map((card) => (
          <button
            type="button"
            className={`role-dashboard-kpi ${card.tone}`}
            key={card.key}
            onClick={() => openPage(cardTargets[card.key] || "baocao")}
          >
            <span>{card.label}</span>
            <strong>{formatNumber(card.value)}</strong>
            <small>{card.help}</small>
            <em>Xem chi tiết →</em>
          </button>
        ))}
      </section>

      <div className="role-dashboard-main-grid">
        <section className="role-dashboard-panel role-dashboard-attention">
          <div className="role-dashboard-panel-heading">
            <div>
              <span className="role-dashboard-eyebrow">Ưu tiên hôm nay</span>
              <h2>Nội dung cần xử lý</h2>
            </div>
            <span>{data?.actionItems?.length || 0} nhóm việc</span>
          </div>

          {(data?.actionItems || []).length > 0 ? (
            <div className="role-dashboard-task-list">
              {data.actionItems.map((item) => (
                <button
                  type="button"
                  className={`role-dashboard-task ${item.severity}`}
                  key={item.title}
                  onClick={() => openPage(getActionTarget(item.title))}
                >
                  <strong>{formatNumber(item.value)}</strong>
                  <span>
                    <b>{item.title}</b>
                    <small>{item.description}</small>
                  </span>
                  <em>Xử lý</em>
                </button>
              ))}
            </div>
          ) : (
            <div className="role-dashboard-empty">
              <span>✓</span>
              <div>
                <strong>Không có nội dung bất thường</strong>
                <p>Các chỉ số cần chú ý trong phạm vi phụ trách đang ổn định.</p>
              </div>
            </div>
          )}
        </section>

        <section className="role-dashboard-panel">
          <div className="role-dashboard-panel-heading">
            <div>
              <span className="role-dashboard-eyebrow">Truy cập nhanh</span>
              <h2>Công việc theo vai trò</h2>
            </div>
          </div>
          <div className="role-dashboard-shortcuts">
            {profile.quickActions.map((action) => (
              <button
                type="button"
                key={`${roleKey}-${action.label}`}
                onClick={() => openPage(action.page)}
              >
                <span>{action.icon}</span>
                <div>
                  <strong>{action.label}</strong>
                  <small>{action.description}</small>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="role-dashboard-secondary-grid">
        <section className="role-dashboard-panel">
          <div className="role-dashboard-panel-heading">
            <div>
              <span className="role-dashboard-eyebrow">Mức sẵn sàng</span>
              <h2>{data?.readiness?.title}</h2>
            </div>
            <span>{data?.readiness?.rows?.length || 0} nhóm</span>
          </div>

          <div className="role-dashboard-readiness">
            {(data?.readiness?.rows || []).slice(0, 6).map((row) => (
              <div className="role-dashboard-readiness-row" key={row.unit_name}>
                <div>
                  <strong>{row.unit_name}</strong>
                  <small>
                    {formatNumber(row.good)}/{formatNumber(row.total)} tốt ·{" "}
                    {formatNumber(row.broken)} hỏng
                  </small>
                </div>
                <div className="role-dashboard-meter">
                  <span style={{ width: `${Math.min(Number(row.readiness_rate || 0), 100)}%` }} />
                </div>
                <b>{formatNumber(row.readiness_rate)}%</b>
              </div>
            ))}
            {(data?.readiness?.rows || []).length === 0 && (
              <p className="role-dashboard-no-data">Chưa có trang bị trong phạm vi phụ trách.</p>
            )}
          </div>
        </section>

        <section className="role-dashboard-panel">
          <div className="role-dashboard-panel-heading">
            <div>
              <span className="role-dashboard-eyebrow">Phân bố hiện tại</span>
              <h2>{primaryBreakdown?.title || "Tình trạng công việc"}</h2>
            </div>
          </div>

          <div className="role-dashboard-breakdown">
            {(primaryBreakdown?.items || []).slice(0, 6).map((item, index) => {
              const total = primaryBreakdown.items.reduce(
                (sum, current) => sum + Number(current.value || 0),
                0
              );
              const percent = total > 0
                ? Math.round((Number(item.value || 0) / total) * 100)
                : 0;

              return (
                <div className="role-dashboard-breakdown-row" key={item.label}>
                  <span className={`tone-${index % 4}`} />
                  <strong title={item.label}>{item.label}</strong>
                  <div>
                    <i style={{ width: `${percent}%` }} />
                  </div>
                  <b>{formatNumber(item.value)}</b>
                </div>
              );
            })}
            {(primaryBreakdown?.items || []).length === 0 && (
              <p className="role-dashboard-no-data">Chưa có dữ liệu để tổng hợp.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default RoleDashboard;
