const equipmentMenuItems = [
  {
    id: "khoimay",
    label: "\u0110\u0102NG K\u00dd KH\u1ed0I M\u00c1Y"
  },
  {
    id: "thongso",
    label: "\u0110\u0102NG K\u00dd THAM S\u1ed0 K\u1ef8 - CHI\u1ebeN THU\u1eacT C\u1ee6A M\u00c1Y"
  },
  {
    id: "momay",
    label: "\u0110\u0102NG K\u00dd M\u1ede M\u00c1Y"
  },
  {
    id: "ketqua",
    label: "\u0110\u0102NG K\u00dd K\u1ebeT QU\u1ea2"
  },
  {
    id: "baoduong",
    label: "B\u1ea2O D\u01af\u1ee0NG V\u00c0 KI\u1ec2M S\u1eecA \u0110\u1ecaNH K\u1ef2"
  },
  {
    id: "ketquasuachua",
    label: "\u0110\u0102NG K\u00dd K\u1ebeT QU\u1ea2 S\u1eecA CH\u1eeeA"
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
  const isAdmin = ["Admin", "Qu\u1ea3n tr\u1ecb vi\u00ean", "Quáº£n trá»‹ viÃªn"].includes(user?.ten_vai_tro);

  if (selectedTrangBi) {
    return (
      <div className="sidebar equipment-sidebar">
        <div className="sidebar-header">
          <span>{"MENU TRANG B\u1eca"}</span>
          <small>{selectedTrangBi.ma_trang_bi}</small>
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
      <div className="sidebar-header">{"MENU H\u1ec6 TH\u1ed0NG"}</div>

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
          {"Qu\u1ea3n l\u00fd ng\u01b0\u1eddi d\u00f9ng"}
        </div>
      )}

      <div
        className={`menu-item ${page === "haidoi" ? "active" : ""}`}
        onClick={() => setPage("haidoi")}
      >
        {"Qu\u1ea3n l\u00fd H\u1ea3i \u0111\u1ed9i"}
      </div>

      <div
        className={`menu-item ${page === "kehoach" ? "active" : ""}`}
        onClick={() => setPage("kehoach")}
      >
        {"K\u1ebf ho\u1ea1ch k\u1ef9 thu\u1eadt"}
      </div>

      <div
        className={`menu-item ${page === "tau" ? "active" : ""}`}
        onClick={() => setPage("tau")}
      >
        {"Qu\u1ea3n l\u00fd T\u00e0u, Ng\u00e0nh"}
      </div>

      <div
        className={`menu-item ${page === "trangbi" ? "active" : ""}`}
        onClick={() => setPage("trangbi")}
      >
        {"Trang b\u1ecb k\u1ef9 thu\u1eadt"}
      </div>

      <div className="menu-item">{"B\u1ea3o d\u01b0\u1ee1ng s\u1eeda ch\u1eefa"}</div>

      <div className="menu-item">{"B\u00e1o c\u00e1o th\u1ed1ng k\u00ea"}</div>
    </div>
  );
}

export default Sidebar;
