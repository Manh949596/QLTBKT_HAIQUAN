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

const normalizeRole = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d");

function Sidebar({
  page,
  setPage,
  user,
  selectedTrangBi,
  equipmentPage,
  setEquipmentPage
}) {
  const role = normalizeRole(user?.ten_vai_tro);
  const isAdmin = role === "admin" || role.includes("quan tri");
  const isThuyenTruong = role.includes("thuyen truong");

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

        {equipmentMenuItems
          .filter((item) => !isThuyenTruong || item.id === "momay")
          .map((item) => (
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
        className={`menu-item ${page === "kehoach" ? "active" : ""}`}
        onClick={() => setPage("kehoach")}
      >
        Kế hoạch kỹ thuật
      </div>

      <div
        className={`menu-item ${page === "kehoachbaotri" ? "active" : ""}`}
        onClick={() => setPage("kehoachbaotri")}
      >
        Kế hoạch BQĐP - KSĐK
      </div>

      <div
        className={`menu-item ${page === "phieucongnghebaotri" ? "active" : ""}`}
        onClick={() => setPage("phieucongnghebaotri")}
      >
        Phiếu công nghệ BQĐP - KSĐK
      </div>

      {isAdmin && (
        <div
          className={`menu-item ${page === "tau" || page === "haidoi" ? "active" : ""}`}
          onClick={() => setPage("tau")}
        >
          Quản lý Hải đội, Tàu, Ngành
        </div>
      )}

      <div
        className={`menu-item ${page === "trangbi" ? "active" : ""}`}
        onClick={() => setPage("trangbi")}
      >
        Trang bị kỹ thuật
      </div>

      <div
        className={`menu-item ${page === "dennghisuachua" ? "active" : ""}`}
        onClick={() => setPage("dennghisuachua")}
      >
        Bảo dưỡng sửa chữa
      </div>

      <div
        className={`menu-item ${page === "baocao" ? "active" : ""}`}
        onClick={() => setPage("baocao")}
      >
        Kiểm kê trang bị
      </div>

    </div>
  );
}

export default Sidebar;
