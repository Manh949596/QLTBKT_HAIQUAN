const fs = require("fs");
const path = require("path");

// Khổ rộng để các bảng, hình thoi và đường liên kết không bị dồn sát nhau.
const W = 6750;
const H = 3750;
const SX = 1.35;
const SY = 1.40;

const palette = {
  admin: ["#fef3c7", "#b7791f"],
  equipment: ["#dcfce7", "#27845a"],
  plan: ["#e8e1f5", "#7452a3"],
  inventory: ["#fee2e2", "#c65353"]
};

const groups = [
  { x: 47, y: 190, w: 6655, h: 1400, title: "NHÓM QUẢN TRỊ TỔ CHỨC, NGƯỜI DÙNG VÀ TRANG BỊ", fill: "#fffdf5", stroke: "#d6a936" },
  { x: 47, y: 1630, w: 4185, h: 870, title: "NHÓM QUẢN LÝ TRANG BỊ VÀ VẬN HÀNH KỸ THUẬT", fill: "#f6fcf8", stroke: "#55a77d" },
  { x: 47, y: 2620, w: 4185, h: 1080, title: "NHÓM KẾ HOẠCH, BẢO QUẢN VÀ KIỂM SỬA", fill: "#fbf9fe", stroke: "#9a7bc1" },
  { x: 4273, y: 1630, w: 2429, h: 2070, title: "NHÓM KIỂM KÊ TRANG BỊ", fill: "#fff8f8", stroke: "#dd7d7d" }
];

const E = [
  ["LuDoan", 70, 235, 350, "Lữ đoàn", ["MaLuDoan", "TenLuDoan", "MoTa"], "admin"],
  ["HaiDoi", 500, 235, 350, "Hải đội", ["MaHaiDoi", "MaLuDoan", "TenHaiDoi", "MoTa"], "admin"],
  ["Tau", 930, 235, 350, "Tàu", ["MaTau", "MaHaiDoi", "TenTau", "KyHieuTau", "MoTa"], "admin"],
  ["Nganh", 1360, 235, 350, "Ngành", ["MaNganh", "MaTau", "TenNganh", "MoTa"], "admin"],
  ["TrangBi", 1790, 205, 410, "Trang bị kỹ thuật", ["MaTrangBi", "MaTau", "MaNganh", "MaNguoiPhuTrach", "MaTrangBiKT", "TenTrangBi", "LoaiTrangBi", "ViTriLapDat", "TinhTrang"], "equipment"],
  ["NguoiDung", 2290, 205, 410, "Người dùng", ["MaNguoiDung", "MaVaiTro", "MaLuDoan", "MaHaiDoi", "MaTau", "MaNganh", "TenDangNhap", "HoTen", "TrangThai"], "admin"],
  ["VaiTro", 2790, 235, 350, "Vai trò", ["MaVaiTro", "TenVaiTro", "MoTa"], "admin"],
  ["PhanCong", 1790, 700, 410, "Phân công trang bị", ["MaPhanCong", "MaTrangBi", "MaNhanVien", "MaNguoiPhanCong", "NhiemVu", "NgayPhanCong", "TrangThai"], "equipment"],
  ["ThongBao", 2290, 700, 410, "Thông báo", ["MaThongBao", "MaNguoiNhan", "LoaiThongBao", "TieuDe", "NoiDung", "MaDoiTuong", "DaXem"], "admin"],

  ["KhoiMay", 90, 1275, 360, "Khối máy", ["MaKhoiMay", "MaTrangBi", "TenKhoi", "MaSo", "SoMay", "SoLuong"], "equipment"],
  ["ThongSo", 540, 1275, 360, "Thông số kỹ thuật", ["MaThongSo", "MaTrangBi", "TenThamSo", "DonViDo", "GiaTriTinhNang", "GhiChu"], "equipment"],
  ["LanDo", 990, 1275, 360, "Lần đo thông số", ["MaLanDo", "MaThongSo", "MaNguoiDo", "NgayDo", "GiaTriDo", "GhiChu"], "equipment"],
  ["NhatKy", 1440, 1275, 360, "Nhật ký mở máy", ["MaNhatKy", "MaTrangBi", "MaNguoiThucHien", "NgayMoMay", "LyDoMoMay", "CheDoLamViec", "SoGioHoatDong", "TinhTrangKyThuat"], "equipment"],
  ["DeNghi", 1890, 1275, 400, "Đề nghị sửa chữa", ["MaDeNghi", "MaNguoiDeNghi", "MaTau", "MaHaiDoi", "MaNganh", "TieuDe", "NgayDeNghi", "TrangThai"], "equipment"],
  ["ChiTietDeNghi", 2380, 1275, 400, "Chi tiết đề nghị sửa chữa", ["MaChiTiet", "MaDeNghi", "MaTrangBi", "STT", "TenTrangBi", "TinhTrangKyThuat", "NoiDungKiemTra"], "equipment"],

  ["KeHoachKT", 70, 2325, 380, "Kế hoạch kỹ thuật", ["MaKeHoach", "MaNguoiLap", "MaNguoiPheDuyet", "TenKeHoach", "LoaiKeHoach", "TuNgay", "DenNgay", "TrangThai"], "plan"],
  ["CongViec", 520, 2325, 380, "Công việc kế hoạch", ["MaCongViec", "MaKeHoach", "MaHaiDoi", "MaTau", "MaNganh", "MaNguoiPhuTrach", "NoiDungCongViec"], "plan"],
  ["Phieu", 970, 2325, 380, "Phiếu công nghệ bảo quản", ["MaPhieu", "MaTrangBi", "ChuKy", "SoPhieu", "TenPhieu", "NgayTao"], "plan"],
  ["ChiTietPhieu", 1420, 2325, 390, "Chi tiết phiếu công nghệ", ["MaChiTietPhieu", "MaPhieu", "STT", "LaNhom", "NhomCongViec", "NoiDungPhuongPhap", "DuTinhNhanLuc"], "plan"],
  ["TongHop", 1870, 2325, 390, "Kế hoạch bảo quản tổng hợp", ["MaTongHop", "MaTau", "MaThuyenTruong", "MaNguoiPheDuyet", "DotKeHoach", "LoaiKeHoach", "TrangThai"], "plan"],
  ["KeHoachBQ", 2320, 2325, 380, "Kế hoạch bảo quản", ["MaKeHoachBQ", "MaTongHop", "MaNguoiLap", "MaTau", "MaNganh", "LoaiKeHoach", "TrangThai"], "plan"],
  ["ChiTietKH", 2750, 2325, 350, "Chi tiết kế hoạch bảo quản", ["MaChiTietKH", "MaKeHoachBQ", "MaTrangBi", "STT", "NoiDungCongViec", "DuTinhNhanLuc", "KetQua"], "plan"],

  ["DotKiemKe", 3260, 1320, 410, "Đợt kiểm kê", ["MaDotKiemKe", "MaDot", "MaLuDoan", "MaHaiDoi", "MaTau", "MaNganh", "NguoiTao", "TuNgay", "DenNgay", "TrangThai"], "inventory"],
  ["PhanCongKK", 4100, 1320, 410, "Phân công kiểm kê", ["MaPhanCongKK", "MaDotKiemKe", "MaTrangBi", "MaNhanVien", "NgayChotPhanCong"], "inventory"],
  ["ChiTietKK", 3260, 2180, 410, "Chi tiết kiểm kê", ["MaChiTietKK", "MaDotKiemKe", "MaTrangBi", "MaNguoiKiemKe", "SoLuongSoSach", "SoLuongThucTe", "Cap1 ... Cap5", "Thua", "Thieu"], "inventory"],
  ["GuiCap", 4100, 2180, 410, "Gửi cấp kiểm kê", ["MaGuiCap", "MaDotKiemKe", "MaNguoiGui", "MaHaiDoi", "MaTau", "MaNganh", "CapGui", "NgayGui"], "inventory"]
].map(([id, x, y, w, title, fields, tone]) => ({
  id,
  x: x * SX,
  y: tone === "plan" ? 2730 : y * SY,
  w: w * 1.08,
  title,
  fields,
  tone,
  h: 76 + fields.length * 39
}));

const byId = Object.fromEntries(E.map(e => [e.id, e]));

const R = [
  ["LuDoan", "HaiDoi", 460, 420, "Quản lý"],
  ["HaiDoi", "Tau", 890, 420, "Quản lý"],
  ["Tau", "Nganh", 1320, 420, "Có"],
  ["Nganh", "TrangBi", 1750, 420, "Quản lý"],
  ["VaiTro", "NguoiDung", 2745, 420, "Phân quyền"],
  ["TrangBi", "PhanCong", 1995, 650, "Được phân công"],
  ["NguoiDung", "PhanCong", 2245, 790, "Tham gia"],
  ["NguoiDung", "ThongBao", 2495, 650, "Nhận"],

  ["TrangBi", "KhoiMay", 350, 1235, "Có"],
  ["TrangBi", "ThongSo", 720, 1235, "Có"],
  ["ThongSo", "LanDo", 945, 1470, "Có"],
  ["NguoiDung", "LanDo", 1170, 1235, "Thực hiện", true],
  ["TrangBi", "NhatKy", 1620, 1235, "Có"],
  ["NguoiDung", "NhatKy", 1820, 1235, "Ghi nhận", true],
  ["DeNghi", "ChiTietDeNghi", 2335, 1480, "Gồm"],
  ["TrangBi", "ChiTietDeNghi", 2620, 1235, "Liên quan"],
  ["NguoiDung", "DeNghi", 2130, 1235, "Lập / duyệt", true],

  ["NguoiDung", "KeHoachKT", 270, 2280, "Lập / duyệt", true],
  ["KeHoachKT", "CongViec", 485, 2530, "Gồm"],
  ["TrangBi", "Phieu", 1160, 2280, "Có mẫu"],
  ["Phieu", "ChiTietPhieu", 1385, 2530, "Gồm"],
  ["Tau", "TongHop", 2065, 2280, "Có"],
  ["TongHop", "KeHoachBQ", 2285, 2530, "Tổng hợp"],
  ["Nganh", "KeHoachBQ", 2510, 2280, "Lập"],
  ["KeHoachBQ", "ChiTietKH", 2725, 2530, "Gồm"],
  ["TrangBi", "ChiTietKH", 2930, 2280, "Áp dụng"],

  ["DotKiemKe", "PhanCongKK", 3885, 1510, "Chốt phân công"],
  ["DotKiemKe", "ChiTietKK", 3465, 2050, "Gồm"],
  ["DotKiemKe", "GuiCap", 3885, 2050, "Theo dõi gửi cấp"],
  ["TrangBi", "PhanCongKK", 4300, 1235, "Được kiểm kê"],
  ["TrangBi", "ChiTietKK", 3360, 1235, "Có kết quả"],
  ["NguoiDung", "DotKiemKe", 3465, 1060, "Tạo / chốt", true]
].map(([a, b, x, y, name, dashed = false]) => ({
  a,
  b,
  x: x * SX,
  y: y === 2280 ? 2560 : y === 2530 ? 2930 : y * SY,
  name,
  dashed
}));

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function nearestPoint(e, p) {
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  const dx = p.x - cx, dy = p.y - cy;
  if (Math.abs(dx / e.w) > Math.abs(dy / e.h)) return { x: dx > 0 ? e.x + e.w : e.x, y: Math.max(e.y + 18, Math.min(e.y + e.h - 18, p.y)) };
  return { x: Math.max(e.x + 18, Math.min(e.x + e.w - 18, p.x)), y: dy > 0 ? e.y + e.h : e.y };
}

function orthogonal(a, b) {
  if (Math.abs(a.x - b.x) < 8 || Math.abs(a.y - b.y) < 8) return `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
  const mx = (a.x + b.x) / 2;
  return `M ${a.x} ${a.y} H ${mx} V ${b.y} H ${b.x}`;
}

const out = [];
out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc">`);
out.push(`<title id="title">Hình 2.16. Mô hình thực thể - liên kết của hệ thống</title>`);
out.push(`<desc id="desc">Mô hình ERD kiểu Chen của hệ thống quản lý trang bị kỹ thuật trên tàu Hải quân.</desc>`);
out.push(`<defs><filter id="shadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity="0.14"/></filter><style>
text{font-family:Arial,"Segoe UI",sans-serif;fill:#172033}.title{font-size:46px;font-weight:700}.subtitle{font-size:26px;fill:#526174}.group{font-size:25px;font-weight:700}.entity{font-size:31px;font-weight:700}.attr{font-size:30px}.pk{font-weight:700;text-decoration:underline}.fk{font-weight:700;fill:#175cd3}.rel{font-size:22px;font-weight:700}.card{font-size:24px;font-weight:700}.line{fill:none;stroke:#6b7280;stroke-width:3}.line.dashed{stroke-dasharray:12 9;stroke:#9ca3af}</style></defs>`);
out.push(`<rect width="${W}" height="${H}" fill="#fff"/>`);
out.push(`<text x="${W / 2}" y="55" text-anchor="middle" class="title">HÌNH 2.16. MÔ HÌNH THỰC THỂ – LIÊN KẾT CỦA HỆ THỐNG</text>`);
out.push(`<text x="${W / 2}" y="92" text-anchor="middle" class="subtitle">Hệ thống quản lý trang bị kỹ thuật trên tàu Hải quân</text>`);

for (const g of groups) {
  out.push(`<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="14" fill="${g.fill}" stroke="${g.stroke}" stroke-width="2"/>`);
  out.push(`<text x="${g.x + 18}" y="${g.y + 34}" class="group" fill="${g.stroke}" style="fill:${g.stroke}">${esc(g.title)}</text>`);
}

// Đường liên kết được vẽ trước, hộp thực thể phủ lên các đoạn đi ngang qua vùng bảng.
for (const r of R) {
  const d = { x: r.x, y: r.y }, a = nearestPoint(byId[r.a], d), b = nearestPoint(byId[r.b], d);
  // Kích thước hình thoi thay đổi theo độ dài tên quan hệ để chữ luôn nằm trọn bên trong.
  const halfW = Math.max(82, Math.min(175, 28 + r.name.length * 7.5));
  const halfH = 44;
  out.push(`<path d="${orthogonal(a, {x:d.x - halfW, y:d.y})}" class="line${r.dashed ? " dashed" : ""}"/>`);
  out.push(`<path d="${orthogonal({x:d.x + halfW, y:d.y}, b)}" class="line${r.dashed ? " dashed" : ""}"/>`);
  out.push(`<polygon points="${d.x},${d.y - halfH} ${d.x + halfW},${d.y} ${d.x},${d.y + halfH} ${d.x - halfW},${d.y}" fill="#fff" stroke="#6b7280" stroke-width="2.5"/>`);
  out.push(`<text x="${d.x}" y="${d.y + 7}" text-anchor="middle" class="rel">${esc(r.name)}</text>`);
  out.push(`<text x="${a.x + 8}" y="${a.y - 8}" class="card">1</text>`);
  out.push(`<text x="${b.x + 8}" y="${b.y - 8}" class="card">N</text>`);
}

for (const e of E) {
  const [fill, stroke] = palette[e.tone];
  out.push(`<g filter="url(#shadow)"><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="#fff" stroke="${stroke}" stroke-width="2.5"/>`);
  out.push(`<rect x="${e.x}" y="${e.y}" width="${e.w}" height="66" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`);
  out.push(`<text x="${e.x + e.w / 2}" y="${e.y + 45}" text-anchor="middle" class="entity">${esc(e.title)}</text>`);
  e.fields.forEach((f, i) => {
    const cls = i === 0 ? "attr pk" : f.startsWith("Ma") ? "attr fk" : "attr";
    out.push(`<text x="${e.x + 15}" y="${e.y + 105 + i * 39}" class="${cls}">${esc(f)}</text>`);
  });
  out.push(`</g>`);
}

out.push(`</svg>`);

const target = path.resolve(__dirname, "..", "hinh-2.16-erd-he-thong.svg");
fs.writeFileSync(target, out.join("\n"), "utf8");
process.stdout.write(`${target}\n`);
