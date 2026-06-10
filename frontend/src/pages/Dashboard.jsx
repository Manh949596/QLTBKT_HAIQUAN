import { useState } from "react";
import Sidebar from "../components/Sidebar";
import ThongBaoBell from "../components/ThongBaoBell";
import NguoiDung from "./NguoiDung";
import HaiDoi from "./HaiDoi";
import Tau from "./Tau";
import KeHoach from "./KeHoach";
import TrangBiKyThuat from "./TrangBiKyThuat";
import "./Dashboard.css";

function Dashboard({ user, setUser }) {
  const [page, setPage] = useState("dashboard");
  const [focusPlanId, setFocusPlanId] = useState(null);
  const [focusPlanAction, setFocusPlanAction] = useState(null);
  const isAdmin = ["Admin", "Quản trị viên"].includes(user?.ten_vai_tro);

  const openKeHoachFromNotification = (planId, options = {}) => {
    setFocusPlanId(planId);
    setFocusPlanAction(options.action || null);
    setPage("kehoach");
  };

  return (
    <div className="admin-page">
      <div className="top-navbar">
        <div className="navbar-left"></div>

        <div className="system-title">
          ⚓ HỆ THỐNG QLTBKT TÀU HẢI QUÂN - LỮ ĐOÀN 175
        </div>

        <div className="user-area">
          <ThongBaoBell
            user={user}
            onOpenKeHoach={openKeHoachFromNotification}
          />

          <div className="avatar">👤</div>

          <div className="user-text">
            <div className="user-name">{user?.ho_ten}</div>
            <div className="user-role">{user?.ten_vai_tro}</div>
          </div>

          <button className="logout-btn" onClick={() => setUser(null)}>
            Đăng xuất
          </button>
        </div>
      </div>

      <div className="layout">
        <Sidebar page={page} setPage={setPage} user={user} />

        <div className="content">
          {page === "dashboard" && (
            <div className="dashboard-cards">
              <div className="stat-card">
                <h3>👥 Người dùng</h3>
                <p>Quản lý tài khoản và phân quyền người dùng.</p>
              </div>

              <div className="stat-card">
                <h3>🚢 Tàu</h3>
                <p>Quản lý danh sách tàu thuộc Lữ đoàn 175.</p>
              </div>

              <div className="stat-card">
                <h3>⚙️ Trang bị</h3>
                <p>Quản lý trang bị kỹ thuật trên tàu hải quân.</p>
              </div>

              <div className="stat-card">
                <h3>📊 Báo cáo</h3>
                <p>Thống kê, tổng hợp tình trạng trang bị kỹ thuật.</p>
              </div>
            </div>
          )}

          {page === "nguoidung" && isAdmin && <NguoiDung user={user} />}
          {page === "haidoi" && <HaiDoi />}
          {page === "tau" && <Tau />}
          {page === "trangbi" && <TrangBiKyThuat user={user} />}
          {page === "kehoach" && (
            <KeHoach
              user={user}
              focusPlanId={focusPlanId}
              focusPlanAction={focusPlanAction}
              onFocusHandled={() => {
                setFocusPlanId(null);
                setFocusPlanAction(null);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
