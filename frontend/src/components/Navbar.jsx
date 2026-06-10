import ThongBaoBell from "../pages/ThongBaoBell";

function Navbar({ user, setUser }) {
  return (
    <div className="top-navbar">
      <div className="system-title">
        ⚓ HỆ THỐNG QLTBKT TÀU HẢI QUÂN - LỮ ĐOÀN 175
      </div>

      <div className="user-area">
        <ThongBaoBell user={user} />

        <div className="avatar">
          👤
        </div>

        <div className="user-info">
          <div className="user-name">
            {user?.ho_ten}
          </div>

          <div className="user-role">
            {user?.ten_vai_tro}
          </div>
        </div>

        <button
          className="logout-btn"
          onClick={() => setUser(null)}
        >
          Đăng xuất
        </button>
      </div>
    </div>
  );
}

export default Navbar;