const equipmentMenuItems = [
  {
    id: "khoimay",
    label: "ĐĂNG KÝ KHỐI MÁY"
  },
  {
    id: "thongso",
    label: "ĐĂNG KÝ THAM SỐ KỸ - CHIẾN THUẬT CỦA MÁY"
  },
  {
    id: "momay",
    label: "ĐĂNG KÝ MỞ MÁY"
  },
  {
    id: "baoduong",
    label: "BẢO DƯỠNG VÀ KIỂM SỬA ĐỊNH KỲ"
  },
  {
    id: "ketquasuachua",
    label: "ĐĂNG KÝ KẾT QUẢ SỬA CHỮA"
  }
];

function Sidebar({
  page,
  setPage,
  user,
  selectedTrangBi,
  equipmentPage,
  setEquipmentPage
}) {
  const isAdmin = ["Admin", "Quản trị viên"].includes(user?.ten_vai_tro);

  if (selectedTrangBi) {
    return (
      <div className="sidebar equipment-sidebar">
        <div className="sidebar-header">
          <span>MENU TRANG BỊ</span>
          <small>{selectedTrangBi.ten_trang_bi || selectedTrangBi.ma_trang_bi}</small>
        </div>

        <div
          className={`menu-item ${page === "dashboard" ? "active" : ""}`}
          onClick={() => setPage("dashboard")}
        >
          Dashboard
        </div>

        {equipmentMenuItems.map((item) => (
          <div
            key={item.id}
            className={`menu-item ${equipmentPage === item.id ? "active" : ""}`}
            onClick={() => setEquipmentPage(item.id)}
          >
            {item.label}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="sidebar">
      <div className="sidebar-header">MENU HỆ THỐNG</div>

      <div
        className={`menu-item ${page === "dashboard" ? "active" : ""}`}
        onClick={() => setPage("dashboard")}
      >
        Dashboard
      </div>

      {isAdmin && (
        <div
          className={`menu-item ${page === "nguoidung" ? "active" : ""}`}
          onClick={() => setPage("nguoidung")}
        >
          Quản lý người dùng
        </div>
      )}

      <div
        className={`menu-item ${page === "haidoi" ? "active" : ""}`}
        onClick={() => setPage("haidoi")}
      >
        Quản lý Hải đội
      </div>

      <div
        className={`menu-item ${page === "kehoach" ? "active" : ""}`}
        onClick={() => setPage("kehoach")}
      >
        Kế hoạch kỹ thuật
      </div>

      <div
        className={`menu-item ${page === "tau" ? "active" : ""}`}
        onClick={() => setPage("tau")}
      >
        Quản lý Tàu, Ngành
      </div>

      <div
        className={`menu-item ${page === "trangbi" ? "active" : ""}`}
        onClick={() => setPage("trangbi")}
      >
        Trang bị kỹ thuật
      </div>

      <div className="menu-item">Bảo dưỡng sửa chữa</div>

      <div className="menu-item">Báo cáo thống kê</div>
    </div>
  );
}

export default Sidebar;
