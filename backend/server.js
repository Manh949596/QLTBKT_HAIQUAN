require("dotenv").config();

const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth.routes");
const vaiTroRoutes = require("./routes/vaitro.routes");
const nguoiDungRoutes = require("./routes/nguoidung.routes");
const haiDoiRoutes = require("./routes/haidoi.routes");
const tauRoutes = require("./routes/tau.routes");
const nganhRoutes = require("./routes/nganh.routes");
const keHoachRoutes = require("./routes/kehoach.routes");
const thongBaoRoutes = require("./routes/thongbao.routes");
const trangBiRoutes = require("./routes/trangbi.routes");
const phanCongRoutes = require("./routes/phancong.routes");
const khoiMayRoutes = require("./routes/khoimay.routes");
const thongSoKyThuatRoutes = require("./routes/thongsokythuat.routes");
const lanDoThongSoRoutes = require("./routes/landothongso.routes");
const nhatKyMoMayRoutes = require("./routes/nhatkymomay.routes");
const deNghiSuaChuaRoutes = require("./routes/dennghisuachua.routes");
const keHoachBaoTriRoutes = require("./routes/kehoachbaotri.routes");
const phieuCongNgheBaoTriRoutes = require("./routes/phieucongnghebaotri.routes");
const baoCaoRoutes = require("./routes/baocao.routes");
const kiemKeRoutes = require("./routes/kiemke.routes");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
    res.send("HE THONG QUAN LY TRANG BI KY THUAT TAU HAI QUAN - LU DOAN 175");
});

app.use("/api/auth", authRoutes);
app.use("/api/vaitro", vaiTroRoutes);
app.use("/api/nguoidung", nguoiDungRoutes);
app.use("/api/haidoi", haiDoiRoutes);
app.use("/api/tau", tauRoutes);
app.use("/api/nganh", nganhRoutes);
app.use("/api/kehoach", keHoachRoutes);
app.use("/api/thongbao", thongBaoRoutes);
app.use("/api/trangbi", trangBiRoutes);
app.use("/api/phancong", phanCongRoutes);
app.use("/api/khoimay", khoiMayRoutes);
app.use("/api/thongsokythuat", thongSoKyThuatRoutes);
app.use("/api/landothongso", lanDoThongSoRoutes);
app.use("/api/nhatkymomay", nhatKyMoMayRoutes);
app.use("/api/dennghisuachua", deNghiSuaChuaRoutes);
app.use("/api/kehoachbaotri", keHoachBaoTriRoutes);
app.use("/api/phieucongnghebaotri", phieuCongNgheBaoTriRoutes);
app.use("/api/baocao", baoCaoRoutes);
app.use("/api/kiemke", kiemKeRoutes);

if (require.main === module) {
    app.listen(3000, () => {
        console.log("Server dang chay tai http://localhost:3000");
    });
}

module.exports = app;
