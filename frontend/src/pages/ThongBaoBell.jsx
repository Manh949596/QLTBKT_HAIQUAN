import { useState } from "react";
import Sidebar from "../components/Sidebar";
import ThongBaoBell from "./ThongBaoBell";
import NguoiDung from "./NguoiDung";
import HaiDoi from "./HaiDoi";
import KeHoach from "./KeHoach";
import "./Dashboard.css";

function Dashboard({ user, setUser }) {
  const [page, setPage] = useState("dashboard");

  return (
    <div className="admin-page">

      <div className="top-navbar">
        <div className="navbar-left"></div>

        <div className="system-title">
          ⚓ HỆ THỐNG QLTBKT TÀU HẢI QUÂN - LỮ ĐOÀN 175
        </div>

        <div className="user-area">
          <ThongBaoBell user={user} />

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

        <Sidebar page={page} setPage={setPage} />

        <div className="content">

          {page === "dashboard" && (
            <>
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
            </>
          )}

          {page === "nguoidung" && <NguoiDung />}
          {page === "haidoi" && <HaiDoi />}
          {page === "kehoach" && <KeHoach user={user} />}

        </div>
      </div>
    </div>
  );
}

export default Dashboard;