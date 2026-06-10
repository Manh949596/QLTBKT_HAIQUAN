function Sidebar({ page, setPage, user }) {
  const isAdmin = ["Admin", "Quản trị viên"].includes(user?.ten_vai_tro);

  return (
    <div className="sidebar">
      <div className="sidebar-header">⚓ MENU HỆ THỐNG</div>

      <div
        className={`menu-item ${page === "dashboard" ? "active" : ""}`}
        onClick={() => setPage("dashboard")}
      >
        🏠 Dashboard
      </div>

      {isAdmin && (
        <div
          className={`menu-item ${page === "nguoidung" ? "active" : ""}`}
          onClick={() => setPage("nguoidung")}
        >
          👥 Quản lý người dùng
        </div>
      )}

      <div
        className={`menu-item ${page === "haidoi" ? "active" : ""}`}
        onClick={() => setPage("haidoi")}
      >
        🚢 Quản lý Hải đội
      </div>

      <div
        className={`menu-item ${page === "kehoach" ? "active" : ""}`}
        onClick={() => setPage("kehoach")}
      >
        📅 Kế hoạch kỹ thuật
      </div>

      <div
        className={`menu-item ${page === "tau" ? "active" : ""}`}
        onClick={() => setPage("tau")}
      >
        ⚓ Quản lý Tàu, Ngành
      </div>

      <div
        className={`menu-item ${page === "trangbi" ? "active" : ""}`}
        onClick={() => setPage("trangbi")}
      >
        ⚙️ Trang bị kỹ thuật
      </div>

      <div className="menu-item">🛠 Bảo dưỡng sửa chữa</div>

      <div className="menu-item">📊 Báo cáo thống kê</div>
    </div>
  );
}

export default Sidebar;
