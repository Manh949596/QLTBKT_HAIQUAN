import { useState } from "react";
import axios from "axios";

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
        setUser(res.data.user);
        setMessage("");
      }
    } catch (error) {
      setMessage("Sai tài khoản hoặc mật khẩu");
    }
  };

  return (
    <div className="login-page">
      <div className="overlay"></div>

      <div className="login-box">
        <div className="logo-circle">⚓</div>

        <h2>ĐĂNG NHẬP HỆ THỐNG</h2>

        <h4>
          QUẢN LÝ TRANG BỊ KỸ THUẬT<br />
          TÀU HẢI QUÂN - LỮ ĐOÀN 175
        </h4>

        {message && (
          <div className="error-box">
            {message}
          </div>
        )}

        <form onSubmit={handleLogin}>
          <div className="input-group">
            <label>Tên đăng nhập</label>
            <input
              type="text"
              name="username"
              value={formLogin.username}
              onChange={handleChange}
              placeholder="Nhập tên đăng nhập"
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
              required
            />
          </div>

          <button type="submit">
            ĐĂNG NHẬP
          </button>
        </form>

        <p className="note">
          Tài khoản mẫu: admin / 123456
        </p>
      </div>

      <div className="wave"></div>
    </div>
  );
}

export default Login;