import { useState } from "react";
import axios from "axios";

function getLocalDate() {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function Login({ setUser }) {
  const [formLogin, setFormLogin] = useState({
    username: "",
    password: ""
  });

  const [message, setMessage] = useState("");

  const handleChange = (e) => {
    setFormLogin({
      ...formLogin,
      [e.target.name]: e.target.value
    });
  };

  const handleLogin = async (e) => {
    e.preventDefault();

    try {
      const res = await axios.post(
        "http://localhost:3000/api/auth/login",
        formLogin
      );

      if (res.data.success) {
        setUser({
          ...res.data.user,
          session_token: res.data.token,
          ngay_dang_nhap: res.data.user?.ngay_dang_nhap || getLocalDate()
        });
        setMessage("");
      }
    } catch {
      setMessage("Sai tài khoản hoặc mật khẩu");
    }
  };

  return (
    <div className="login-page">
      <div className="login-shell">
        <header className="login-brand">
          <div className="brand-mark" aria-hidden="true">⚓</div>
          <span>HỆ THỐNG QUẢN LÝ TRANG BỊ KỸ THUẬT TRÊN TÀU</span>
        </header>

        <main className="login-card">
          <section className="login-visual" aria-label="Bộ Tư lệnh Vùng 5, Lữ đoàn 175">
            <div className="visual-title">
              <span>BỘ TƯ LỆNH VÙNG 5</span>
              <strong>LỮ ĐOÀN 175</strong>
            </div>
          </section>

          <section className="login-panel">
            <h2>Kính chào đồng chí</h2>

            {message && (
              <div className="error-box">
                {message}
              </div>
            )}

            <form onSubmit={handleLogin}>
              <div className="input-group">
                <label>Tài khoản</label>
                <input
                  type="text"
                  name="username"
                  value={formLogin.username}
                  onChange={handleChange}
                  placeholder="Nhập tài khoản"
                  autoComplete="username"
                  required
                />
              </div>

              <div className="input-group">
                <label>Mật khẩu</label>
                <input
                  type="password"
                  name="password"
                  value={formLogin.password}
                  onChange={handleChange}
                  placeholder="Nhập mật khẩu"
                  autoComplete="current-password"
                  required
                />
              </div>

              <div className="login-options">
                <label className="remember-me">
                  <input type="checkbox" />
                  <span>Ghi nhớ</span>
                </label>
                <button className="forgot-link" type="button">Quên mật khẩu</button>
              </div>

              <button className="login-submit" type="submit">
                Đăng nhập
              </button>
            </form>

            <p className="note">
              Chưa có tài khoản? Liên hệ cán bộ quản trị.
            </p>
          </section>
        </main>

        <footer className="login-footer">
          <strong>Lữ đoàn 175</strong>
          <span>Địa chỉ: Xã Năm Căn, tỉnh Cà Mau</span>
        </footer>
      </div>
    </div>
  );
}

export default Login;
