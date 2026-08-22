const fs = require("fs");
const path = require("path");

const W = 6200;
const H = 4100;

const colors = {
  admin: ["#fff2cc", "#c9a227"],
  equipment: ["#d9ead3", "#6aa66f"],
  plan: ["#e4d9f2", "#8a6bb7"],
  inventory: ["#f4cccc", "#c96d6d"]
};

const data = [
  ["KhoiMay", 90, 220, 470, "Khối máy", ["MaKhoiMay", "MaTrangBi", "TenKhoi", "MaSo", "SoMay", "SoLuong"], "equipment"],
  ["ThongSo", 850, 170, 500, "Thông số kỹ thuật", ["MaThongSo", "MaTrangBi", "TenThamSo", "DonViDo", "GiaTriTinhNang", "GhiChu"], "equipment"],
  ["NhatKy", 1660, 170, 520, "Nhật ký mở máy", ["MaNhatKy", "MaTrangBi", "MaNguoiThucHien", "NgayMoMay", "LyDoMoMay", "CheDoLamViec", "SoGioHoatDong", "TinhTrangKyThuat"], "equipment"],
  ["Nganh", 2600, 120, 470, "Ngành", ["MaNganh", "MaTau", "TenNganh", "MoTa"], "admin"],
  ["Tau", 3380, 90, 470, "Tàu", ["MaTau", "MaHaiDoi", "TenTau", "KyHieuTau", "MoTa"], "admin"],
  ["HaiDoi", 4160, 120, 470, "Hải đội", ["MaHaiDoi", "MaLuDoan", "TenHaiDoi", "MoTa"], "admin"],
  ["LuDoan", 4940, 170, 470, "Lữ đoàn", ["MaLuDoan", "TenLuDoan", "MoTa"], "admin"],

  ["LanDo", 850, 1080, 500, "Lần đo thông số", ["MaLanDo", "MaThongSo", "MaNguoiDo", "NgayDo", "GiaTriDo", "GhiChu"], "equipment"],
  ["TrangBi", 2600, 720, 560, "Trang bị kỹ thuật", ["MaTrangBi", "MaTau", "MaNganh", "MaNguoiPhuTrach", "MaTrangBiKT", "TenTrangBi", "LoaiTrangBi", "ViTriLapDat", "TinhTrang"], "equipment"],
  ["NguoiDung", 3780, 720, 560, "Người dùng", ["MaNguoiDung", "MaVaiTro", "MaLuDoan", "MaHaiDoi", "MaTau", "MaNganh", "TenDangNhap", "HoTen", "TrangThai"], "admin"],
  ["VaiTro", 4940, 810, 470, "Vai trò", ["MaVaiTro", "TenVaiTro", "MoTa"], "admin"],
  ["DeNghi", 1530, 1370, 540, "Đề nghị sửa chữa", ["MaDeNghi", "MaNguoiDeNghi", "MaTau", "MaHaiDoi", "MaNganh", "TieuDe", "NgayDeNghi", "TrangThai"], "equipment"],
  ["ChiTietDeNghi", 2350, 1540, 620, "Chi tiết đề nghị sửa chữa", ["MaChiTiet", "MaDeNghi", "MaTrangBi", "STT", "TenTrangBi", "TinhTrangKyThuat", "NoiDungKiemTra"], "equipment"],
  ["PhanCong", 3260, 1500, 560, "Phân công trang bị", ["MaPhanCong", "MaTrangBi", "MaNhanVien", "MaNguoiPhanCong", "NhiemVu", "NgayPhanCong", "TrangThai"], "equipment"],
  ["ThongBao", 4170, 1500, 550, "Thông báo", ["MaThongBao", "MaNguoiNhan", "LoaiThongBao", "TieuDe", "NoiDung", "MaDoiTuong", "DaXem"], "admin"],

  ["Phieu", 100, 2310, 590, "Phiếu công nghệ bảo quản", ["MaPhieu", "MaTrangBi", "ChuKy", "SoPhieu", "TenPhieu", "NgayTao"], "plan"],
  ["ChiTietPhieu", 920, 2390, 610, "Chi tiết phiếu công nghệ", ["MaChiTietPhieu", "MaPhieu", "STT", "LaNhom", "NhomCongViec", "NoiDungPhuongPhap", "DuTinhNhanLuc"], "plan"],
  ["KeHoachKT", 1780, 2290, 560, "Kế hoạch kỹ thuật", ["MaKeHoach", "MaNguoiLap", "MaNguoiPheDuyet", "TenKeHoach", "LoaiKeHoach", "TuNgay", "DenNgay", "TrangThai"], "plan"],
  ["CongViec", 2600, 2440, 580, "Công việc kế hoạch", ["MaCongViec", "MaKeHoach", "MaHaiDoi", "MaTau", "MaNganh", "MaNguoiPhuTrach", "NoiDungCongViec"], "plan"],
  ["TongHop", 3450, 2250, 590, "Kế hoạch bảo quản tổng hợp", ["MaTongHop", "MaTau", "MaThuyenTruong", "MaNguoiPheDuyet", "DotKeHoach", "LoaiKeHoach", "TrangThai"], "plan"],
  ["KeHoachBQ", 4300, 2370, 560, "Kế hoạch bảo quản", ["MaKeHoachBQ", "MaTongHop", "MaNguoiLap", "MaTau", "MaNganh", "LoaiKeHoach", "TrangThai"], "plan"],
  ["ChiTietKH", 5120, 2470, 610, "Chi tiết kế hoạch bảo quản", ["MaChiTietKH", "MaKeHoachBQ", "MaTrangBi", "STT", "NoiDungCongViec", "DuTinhNhanLuc", "KetQua"], "plan"],

  ["DotKiemKe", 520, 3370, 570, "Đợt kiểm kê", ["MaDotKiemKe", "MaDot", "MaLuDoan", "MaHaiDoi", "MaTau", "MaNganh", "NguoiTao", "TuNgay", "DenNgay", "TrangThai"], "inventory"],
  ["PhanCongKK", 1900, 3420, 570, "Phân công kiểm kê", ["MaPhanCongKK", "MaDotKiemKe", "MaTrangBi", "MaNhanVien", "NgayChotPhanCong"], "inventory"],
  ["ChiTietKK", 3300, 3370, 570, "Chi tiết kiểm kê", ["MaChiTietKK", "MaDotKiemKe", "MaTrangBi", "MaNguoiKiemKe", "SoLuongSoSach", "SoLuongThucTe", "Cap1 ... Cap5", "Thua", "Thieu"], "inventory"],
  ["GuiCap", 4700, 3420, 570, "Gửi cấp kiểm kê", ["MaGuiCap", "MaDotKiemKe", "MaNguoiGui", "MaHaiDoi", "MaTau", "MaNganh", "CapGui", "NgayGui"], "inventory"]
].map(([id, x, y, w, title, fields, tone]) => ({ id, x, y, w, title, fields, tone, h: 68 + fields.length * 36 }));

const entities = Object.fromEntries(data.map(e => [e.id, e]));

const relations = [
  ["Nganh", "Tau", 3220, 300, "Thuộc"],
  ["Tau", "HaiDoi", 4000, 300, "Thuộc"],
  ["HaiDoi", "LuDoan", 4780, 300, "Thuộc"],
  ["Nganh", "TrangBi", 2835, 650, "Có"],
  ["NguoiDung", "VaiTro", 4630, 950, "Phân quyền"],
  ["TrangBi", "KhoiMay", 1450, 760, "Có"],
  ["TrangBi", "ThongSo", 2050, 870, "Có"],
  ["ThongSo", "LanDo", 1100, 970, "Có"],
  ["NguoiDung", "LanDo", 2200, 1200, "Thực hiện"],
  ["TrangBi", "NhatKy", 2390, 560, "Có"],
  ["NguoiDung", "NhatKy", 3100, 500, "Ghi nhận"],
  ["TrangBi", "PhanCong", 3200, 1370, "Phân công"],
  ["NguoiDung", "PhanCong", 3850, 1390, "Tham gia"],
  ["NguoiDung", "ThongBao", 4450, 1390, "Nhận"],
  ["NguoiDung", "DeNghi", 3000, 1300, "Lập"],
  ["DeNghi", "ChiTietDeNghi", 2210, 1700, "Gồm"],
  ["TrangBi", "ChiTietDeNghi", 2800, 1450, "Liên quan"],
  ["TrangBi", "Phieu", 900, 2150, "Có mẫu"],
  ["Phieu", "ChiTietPhieu", 800, 2540, "Gồm"],
  ["NguoiDung", "KeHoachKT", 3150, 2150, "Lập"],
  ["KeHoachKT", "CongViec", 2470, 2630, "Gồm"],
  ["Tau", "TongHop", 3700, 2110, "Có"],
  ["TongHop", "KeHoachBQ", 4170, 2570, "Tổng hợp"],
  ["Nganh", "KeHoachBQ", 4100, 2020, "Lập"],
  ["KeHoachBQ", "ChiTietKH", 4990, 2700, "Gồm"],
  ["TrangBi", "ChiTietKH", 5000, 2110, "Áp dụng"],
  ["DotKiemKe", "PhanCongKK", 1500, 3580, "Phân công"],
  ["DotKiemKe", "ChiTietKK", 2700, 3270, "Gồm"],
  ["DotKiemKe", "GuiCap", 4200, 3270, "Gửi cấp"],
  ["TrangBi", "PhanCongKK", 2050, 3140, "Kiểm kê"],
  ["TrangBi", "ChiTietKK", 3400, 3140, "Kết quả"],
  ["NguoiDung", "DotKiemKe", 4600, 3140, "Tạo"]
].map(([a, b, x, y, label]) => ({ a, b, x, y, label }));

const esc = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function edgePoint(e, p) {
  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;
  const dx = p.x - cx;
  const dy = p.y - cy;
  if (Math.abs(dx / e.w) > Math.abs(dy / e.h)) {
    return { x: dx > 0 ? e.x + e.w : e.x, y: Math.max(e.y + 16, Math.min(e.y + e.h - 16, p.y)) };
  }
  return { x: Math.max(e.x + 16, Math.min(e.x + e.w - 16, p.x)), y: dy > 0 ? e.y + e.h : e.y };
}

function route(a, b) {
  if (Math.abs(a.x - b.x) < 6 || Math.abs(a.y - b.y) < 6) return `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
  const mx = (a.x + b.x) / 2;
  return `M ${a.x} ${a.y} H ${mx} V ${b.y} H ${b.x}`;
}

const svg = [];
svg.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
svg.push(`<defs><filter id="s" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="2" stdDeviation="1.6" flood-opacity="0.14"/></filter><style>
text{font-family:Arial,"Segoe UI",sans-serif;fill:#161616}.entity{font-size:29px;font-weight:700}.attr{font-size:27px}.pk{font-weight:700;text-decoration:underline}.fk{font-weight:700;fill:#1559c5}.rel{font-size:22px;font-weight:600}.card{font-size:24px;font-weight:700}.line{fill:none;stroke:#666;stroke-width:2.7}</style></defs>`);
svg.push(`<rect width="${W}" height="${H}" fill="#fff"/>`);

for (const r of relations) {
  const center = { x: r.x, y: r.y };
  const a = edgePoint(entities[r.a], center);
  const b = edgePoint(entities[r.b], center);
  const halfW = Math.max(65, 24 + r.label.length * 8.5);
  const halfH = 36;
  svg.push(`<path d="${route(a, { x: center.x - halfW, y: center.y })}" class="line"/>`);
  svg.push(`<path d="${route({ x: center.x + halfW, y: center.y }, b)}" class="line"/>`);
  svg.push(`<polygon points="${center.x},${center.y - halfH} ${center.x + halfW},${center.y} ${center.x},${center.y + halfH} ${center.x - halfW},${center.y}" fill="#fff" stroke="#666" stroke-width="2.3"/>`);
  svg.push(`<text x="${center.x}" y="${center.y + 7}" text-anchor="middle" class="rel">${esc(r.label)}</text>`);
  svg.push(`<text x="${a.x + 8}" y="${a.y - 8}" class="card">1</text>`);
  svg.push(`<text x="${b.x + 8}" y="${b.y - 8}" class="card">N</text>`);
}

for (const e of data) {
  const [fill, stroke] = colors[e.tone];
  svg.push(`<g filter="url(#s)"><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="#fff" stroke="${stroke}" stroke-width="2.3"/>`);
  svg.push(`<rect x="${e.x}" y="${e.y}" width="${e.w}" height="62" fill="${fill}" stroke="${stroke}" stroke-width="2.3"/>`);
  svg.push(`<text x="${e.x + e.w / 2}" y="${e.y + 41}" text-anchor="middle" class="entity">${esc(e.title)}</text>`);
  e.fields.forEach((field, index) => {
    const cls = index === 0 ? "attr pk" : field.startsWith("Ma") ? "attr fk" : "attr";
    svg.push(`<text x="${e.x + 14}" y="${e.y + 96 + index * 36}" class="${cls}">${esc(field)}</text>`);
  });
  svg.push(`</g>`);
}

svg.push(`</svg>`);
const output = path.resolve(__dirname, "..", "hinh-2.16-erd-theo-mau.svg");
fs.writeFileSync(output, svg.join("\n"), "utf8");
process.stdout.write(`${output}\n`);
