const fs = require("fs");
const path = require("path");

// Tỷ lệ gần khổ A3 nằm ngang; nội dung phủ gần hết trang để chữ lớn, dễ đọc.
const W = 5800;
const H = 4050;
const ROW = 44;
const HEADER = 76;

const colors = {
  admin: ["#fff2cc", "#c9a227"],
  equipment: ["#d9ead3", "#6aa66f"],
  plan: ["#d9e8fb", "#6e9bd1"],
  inventory: ["#f4cccc", "#c96d6d"]
};

const T = [
  ["KHOI_MAY", 80, 220, 500, "Khối máy", [["PK","MaKhoiMay"],["FK","MaTrangBi"],["","TenKhoi"],["","MaSo"],["","SoMay"],["","SoLuong"]], "equipment"],
  ["THONG_SO_KY_THUAT", 820, 150, 540, "Thông số kỹ thuật", [["PK","MaThongSo"],["FK","MaTrangBi"],["","TenThamSo"],["","DonViDo"],["","GiaTriTinhNang"],["","GhiChu"]], "equipment"],
  ["NHAT_KY_MO_MAY", 1570, 150, 560, "Nhật ký mở máy", [["PK","MaNhatKy"],["FK","MaTrangBi"],["FK","MaNguoiThucHien"],["","NgayMoMay"],["","LyDoMoMay"],["","CheDoLamViec"],["","SoGioHoatDong"],["","TinhTrangKyThuat"]], "equipment"],
  ["NGANH", 2500, 100, 500, "Ngành", [["PK","MaNganh"],["FK","MaTau"],["","TenNganh"],["","MoTa"]], "admin"],
  ["TAU", 3260, 70, 500, "Tàu", [["PK","MaTau"],["FK","MaHaiDoi"],["","TenTau"],["","KyHieuTau"],["","MoTa"]], "admin"],
  ["HAI_DOI", 4020, 100, 500, "Hải đội", [["PK","MaHaiDoi"],["FK","MaLuDoan"],["","TenHaiDoi"],["","MoTa"]], "admin"],
  ["LU_DOAN", 4780, 150, 500, "Lữ đoàn", [["PK","MaLuDoan"],["","TenLuDoan"],["","MoTa"]], "admin"],

  ["LAN_DO_THONG_SO", 820, 1010, 540, "Lần đo thông số", [["PK","MaLanDo"],["FK","MaThongSo"],["FK","MaNguoiDo"],["","NgayDo"],["","GiaTriDo"],["","GhiChu"]], "equipment"],
  ["TRANG_BI_KY_THUAT", 2500, 690, 590, "Trang bị kỹ thuật", [["PK","MaTrangBi"],["FK","MaTau"],["FK","MaNganh"],["FK","MaNguoiPhuTrach"],["","MaTrangBiKT"],["","TenTrangBi"],["","LoaiTrangBi"],["","ViTriLapDat"],["","TinhTrang"]], "equipment"],
  ["NGUOI_DUNG", 3690, 680, 600, "Người dùng", [["PK","MaNguoiDung"],["FK","MaVaiTro"],["FK","MaLuDoan"],["FK","MaHaiDoi"],["FK","MaTau"],["FK","MaNganh"],["","TenDangNhap"],["","MatKhau"],["","HoTen"],["","TrangThai"],["","LanDangNhapCuoi"]], "admin"],
  ["VAI_TRO", 4870, 790, 500, "Vai trò", [["PK","MaVaiTro"],["","TenVaiTro"],["","MoTa"]], "admin"],
  ["DE_NGHI_SUA_CHUA", 1460, 1390, 570, "Đề nghị sửa chữa", [["PK","MaDeNghi"],["FK","MaNguoiDeNghi"],["FK","MaTau"],["FK","MaHaiDoi"],["FK","MaNganh"],["","TieuDe"],["","NgayDeNghi"],["","TrangThai"]], "equipment"],
  ["CHI_TIET_DE_NGHI", 2220, 1570, 640, "Chi tiết đề nghị sửa chữa", [["PK","MaChiTiet"],["FK","MaDeNghi"],["FK","MaTrangBi"],["","STT"],["","TenTrangBi"],["","TinhTrangKyThuat"],["","NoiDungKiemTra"]], "equipment"],
  ["PHAN_CONG_TRANG_BI", 3140, 1500, 600, "Phân công trang bị", [["PK","MaPhanCong"],["FK","MaTrangBi"],["FK","MaNhanVien"],["FK","MaNguoiPhanCong"],["","NhiemVu"],["","NgayPhanCong"],["","TrangThai"]], "equipment"],
  ["THONG_BAO", 4060, 1510, 580, "Thông báo", [["PK","MaThongBao"],["FK","MaNguoiNhan"],["","LoaiThongBao"],["","TieuDe"],["","NoiDung"],["","MaDoiTuong"],["","DaXem"],["","ThoiGianTao"]], "admin"],

  ["PHIEU_CONG_NGHE", 80, 2330, 620, "Phiếu công nghệ bảo quản", [["PK","MaPhieu"],["FK","MaTrangBi"],["","ChuKy"],["","SoPhieu"],["","TenPhieu"],["","NgayTao"]], "plan"],
  ["CHI_TIET_PHIEU", 900, 2420, 620, "Chi tiết phiếu công nghệ", [["PK","MaChiTietPhieu"],["FK","MaPhieu"],["","STT"],["","LaNhom"],["","NhomCongViec"],["","NoiDungPhuongPhap"],["","DuTinhNhanLuc"]], "plan"],
  ["KE_HOACH_KY_THUAT", 1740, 2300, 590, "Kế hoạch kỹ thuật", [["PK","MaKeHoach"],["FK","MaNguoiLap"],["FK","MaNguoiPheDuyet"],["","TenKeHoach"],["","LoaiKeHoach"],["","TuNgay"],["","DenNgay"],["","TrangThai"]], "plan"],
  ["CONG_VIEC_KE_HOACH", 2560, 2470, 610, "Công việc kế hoạch", [["PK","MaCongViec"],["FK","MaKeHoach"],["FK","MaHaiDoi"],["FK","MaTau"],["FK","MaNganh"],["FK","MaNguoiPhuTrach"],["","NoiDungCongViec"]], "plan"],
  ["KE_HOACH_BQ_TONG_HOP", 3390, 2250, 620, "Kế hoạch bảo quản tổng hợp", [["PK","MaTongHop"],["FK","MaTau"],["FK","MaThuyenTruong"],["FK","MaNguoiPheDuyet"],["","DotKeHoach"],["","LoaiKeHoach"],["","TrangThai"]], "plan"],
  ["KE_HOACH_BAO_QUAN", 4250, 2380, 590, "Kế hoạch bảo quản", [["PK","MaKeHoachBQ"],["FK","MaTongHop"],["FK","MaNguoiLap"],["FK","MaTau"],["FK","MaNganh"],["","LoaiKeHoach"],["","TrangThai"]], "plan"],
  ["CHI_TIET_KE_HOACH_BQ", 5060, 2480, 650, "Chi tiết kế hoạch bảo quản", [["PK","MaChiTietKH"],["FK","MaKeHoachBQ"],["FK","MaTrangBi"],["","STT"],["","NoiDungCongViec"],["","DuTinhNhanLuc"],["","KetQua"]], "plan"],

  ["DOT_KIEM_KE", 470, 3410, 590, "Đợt kiểm kê", [["PK","MaDotKiemKe"],["","MaDot"],["FK","MaLuDoan"],["FK","MaHaiDoi"],["FK","MaTau"],["FK","MaNganh"],["FK","MaNguoiTao"],["","TuNgay"],["","DenNgay"],["","TrangThai"]], "inventory"],
  ["PHAN_CONG_KIEM_KE", 1840, 3450, 600, "Phân công kiểm kê", [["PK","MaPhanCongKK"],["FK","MaDotKiemKe"],["FK","MaTrangBi"],["FK","MaNhanVien"],["","NgayChotPhanCong"]], "inventory"],
  ["CHI_TIET_KIEM_KE", 3260, 3400, 600, "Chi tiết kiểm kê", [["PK","MaChiTietKK"],["FK","MaDotKiemKe"],["FK","MaTrangBi"],["FK","MaNguoiKiemKe"],["","SoLuongSoSach"],["","SoLuongThucTe"],["","Cap1 ... Cap5"],["","Thua"],["","Thieu"]], "inventory"],
  ["GUI_CAP_KIEM_KE", 4680, 3450, 600, "Gửi cấp kiểm kê", [["PK","MaGuiCap"],["FK","MaDotKiemKe"],["FK","MaNguoiGui"],["FK","MaHaiDoi"],["FK","MaTau"],["FK","MaNganh"],["","CapGui"],["","NgayGui"]], "inventory"]
].map(([id,x,y,w,title,fields,tone]) => ({id,x,y,w,title,fields,tone,h:HEADER+fields.length*ROW}));

const byId = Object.fromEntries(T.map(t => [t.id,t]));
const links = [
  ["HAI_DOI","MaLuDoan","LU_DOAN"], ["TAU","MaHaiDoi","HAI_DOI"], ["NGANH","MaTau","TAU"],
  ["NGUOI_DUNG","MaVaiTro","VAI_TRO"], ["NGUOI_DUNG","MaLuDoan","LU_DOAN"], ["NGUOI_DUNG","MaHaiDoi","HAI_DOI"], ["NGUOI_DUNG","MaTau","TAU"], ["NGUOI_DUNG","MaNganh","NGANH"],
  ["TRANG_BI_KY_THUAT","MaTau","TAU"], ["TRANG_BI_KY_THUAT","MaNganh","NGANH"], ["TRANG_BI_KY_THUAT","MaNguoiPhuTrach","NGUOI_DUNG"],
  ["KHOI_MAY","MaTrangBi","TRANG_BI_KY_THUAT"], ["THONG_SO_KY_THUAT","MaTrangBi","TRANG_BI_KY_THUAT"],
  ["LAN_DO_THONG_SO","MaThongSo","THONG_SO_KY_THUAT"], ["LAN_DO_THONG_SO","MaNguoiDo","NGUOI_DUNG"],
  ["NHAT_KY_MO_MAY","MaTrangBi","TRANG_BI_KY_THUAT"], ["NHAT_KY_MO_MAY","MaNguoiThucHien","NGUOI_DUNG"],
  ["PHAN_CONG_TRANG_BI","MaTrangBi","TRANG_BI_KY_THUAT"], ["PHAN_CONG_TRANG_BI","MaNhanVien","NGUOI_DUNG"], ["PHAN_CONG_TRANG_BI","MaNguoiPhanCong","NGUOI_DUNG"],
  ["THONG_BAO","MaNguoiNhan","NGUOI_DUNG"],
  ["DE_NGHI_SUA_CHUA","MaNguoiDeNghi","NGUOI_DUNG"], ["DE_NGHI_SUA_CHUA","MaTau","TAU"], ["DE_NGHI_SUA_CHUA","MaHaiDoi","HAI_DOI"], ["DE_NGHI_SUA_CHUA","MaNganh","NGANH"],
  ["CHI_TIET_DE_NGHI","MaDeNghi","DE_NGHI_SUA_CHUA"], ["CHI_TIET_DE_NGHI","MaTrangBi","TRANG_BI_KY_THUAT"],
  ["PHIEU_CONG_NGHE","MaTrangBi","TRANG_BI_KY_THUAT"], ["CHI_TIET_PHIEU","MaPhieu","PHIEU_CONG_NGHE"],
  ["KE_HOACH_KY_THUAT","MaNguoiLap","NGUOI_DUNG"], ["KE_HOACH_KY_THUAT","MaNguoiPheDuyet","NGUOI_DUNG"],
  ["CONG_VIEC_KE_HOACH","MaKeHoach","KE_HOACH_KY_THUAT"], ["CONG_VIEC_KE_HOACH","MaHaiDoi","HAI_DOI"], ["CONG_VIEC_KE_HOACH","MaTau","TAU"], ["CONG_VIEC_KE_HOACH","MaNganh","NGANH"], ["CONG_VIEC_KE_HOACH","MaNguoiPhuTrach","NGUOI_DUNG"],
  ["KE_HOACH_BQ_TONG_HOP","MaTau","TAU"], ["KE_HOACH_BQ_TONG_HOP","MaThuyenTruong","NGUOI_DUNG"], ["KE_HOACH_BQ_TONG_HOP","MaNguoiPheDuyet","NGUOI_DUNG"],
  ["KE_HOACH_BAO_QUAN","MaTongHop","KE_HOACH_BQ_TONG_HOP"], ["KE_HOACH_BAO_QUAN","MaNguoiLap","NGUOI_DUNG"], ["KE_HOACH_BAO_QUAN","MaTau","TAU"], ["KE_HOACH_BAO_QUAN","MaNganh","NGANH"],
  ["CHI_TIET_KE_HOACH_BQ","MaKeHoachBQ","KE_HOACH_BAO_QUAN"], ["CHI_TIET_KE_HOACH_BQ","MaTrangBi","TRANG_BI_KY_THUAT"],
  ["DOT_KIEM_KE","MaLuDoan","LU_DOAN"], ["DOT_KIEM_KE","MaHaiDoi","HAI_DOI"], ["DOT_KIEM_KE","MaTau","TAU"], ["DOT_KIEM_KE","MaNganh","NGANH"], ["DOT_KIEM_KE","MaNguoiTao","NGUOI_DUNG"],
  ["PHAN_CONG_KIEM_KE","MaDotKiemKe","DOT_KIEM_KE"], ["PHAN_CONG_KIEM_KE","MaTrangBi","TRANG_BI_KY_THUAT"], ["PHAN_CONG_KIEM_KE","MaNhanVien","NGUOI_DUNG"],
  ["CHI_TIET_KIEM_KE","MaDotKiemKe","DOT_KIEM_KE"], ["CHI_TIET_KIEM_KE","MaTrangBi","TRANG_BI_KY_THUAT"], ["CHI_TIET_KIEM_KE","MaNguoiKiemKe","NGUOI_DUNG"],
  ["GUI_CAP_KIEM_KE","MaDotKiemKe","DOT_KIEM_KE"], ["GUI_CAP_KIEM_KE","MaNguoiGui","NGUOI_DUNG"], ["GUI_CAP_KIEM_KE","MaHaiDoi","HAI_DOI"], ["GUI_CAP_KIEM_KE","MaTau","TAU"], ["GUI_CAP_KIEM_KE","MaNganh","NGANH"]
];

// Chia riêng các cổng vào bảng cha để nhiều quan hệ không dồn lên cùng một điểm.
const targetBuckets = new Map();
links.forEach((link,index) => {
  const source = byId[link[0]], target = byId[link[2]];
  const side = target.x + target.w / 2 > source.x + source.w / 2 ? "left" : "right";
  const key = `${link[2]}:${side}`;
  if (!targetBuckets.has(key)) targetBuckets.set(key, []);
  targetBuckets.get(key).push(index);
});
const targetPorts = new Map();
for (const indexes of targetBuckets.values()) {
  indexes.forEach((linkIndex,slot) => targetPorts.set(linkIndex,{slot,count:indexes.length}));
}

function rowY(table, field) {
  const index = table.fields.findIndex(f => f[1] === field);
  return table.y + HEADER + (index + 0.5) * ROW;
}

function linkGeometry(source, field, target, order) {
  const s = byId[source], t = byId[target];
  const leftToRight = t.x + t.w / 2 > s.x + s.w / 2;
  const a = {x:leftToRight ? s.x+s.w : s.x, y:rowY(s,field)};
  const port = targetPorts.get(order) || {slot:0,count:1};
  const usableHeight = Math.max(ROW, t.h - HEADER - 30);
  const targetY = t.y + HEADER + 15 + (port.slot + 1) * usableHeight / (port.count + 1);
  const b = {x:leftToRight ? t.x : t.x+t.w, y:targetY};
  if (Math.abs(a.y-b.y)<8) return {d:`M ${a.x} ${a.y} L ${b.x} ${b.y}`,a,b,leftToRight};
  // Mỗi khóa ngoại dùng một làn dọc riêng, bố trí sát bảng cha nhưng luôn nằm giữa hai bảng.
  const laneGap = 70 + port.slot * 34;
  const mx = leftToRight
    ? Math.max(a.x + 45, Math.min(b.x - 45, b.x - laneGap))
    : Math.min(a.x - 45, Math.max(b.x + 45, b.x + laneGap));
  return {d:`M ${a.x} ${a.y} H ${mx} V ${b.y} H ${b.x}`,a,b,leftToRight};
}

const esc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const svg=[];
svg.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
svg.push(`<defs><filter id="shadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="2" stdDeviation="1.5" flood-opacity="0.13"/></filter><style>
text{font-family:Arial,"Segoe UI",sans-serif;fill:#151515}.head{font-size:34px;font-weight:700}.key{font-size:28px;font-weight:700}.field{font-size:32px}.pk{font-weight:700;text-decoration:underline}.fk{font-weight:600}.link{fill:none;stroke:#5f6368;stroke-width:3;stroke-linejoin:round}.cardinality{fill:none;stroke:#303236;stroke-width:4;stroke-linecap:round;stroke-linejoin:round}</style></defs>`);
svg.push(`<rect width="${W}" height="${H}" fill="#fff"/>`);

const geometries = links.map((l,i)=>linkGeometry(l[0],l[1],l[2],i));
geometries.forEach(g=>svg.push(`<path d="${g.d}" class="link"/>`));

for (const t of T) {
  const [fill,stroke]=colors[t.tone];
  svg.push(`<g filter="url(#shadow)"><rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" fill="#fff" stroke="${stroke}" stroke-width="2.2"/>`);
  svg.push(`<rect x="${t.x}" y="${t.y}" width="${t.w}" height="${HEADER}" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/>`);
  svg.push(`<text x="${t.x+t.w/2}" y="${t.y+50}" text-anchor="middle" class="head">${esc(t.title)}</text>`);
  svg.push(`<line x1="${t.x+76}" y1="${t.y+HEADER}" x2="${t.x+76}" y2="${t.y+t.h}" stroke="#b8b8b8" stroke-width="1.4"/>`);
  t.fields.forEach((f,i)=>{
    const y=t.y+HEADER+(i+0.72)*ROW;
    svg.push(`<text x="${t.x+37}" y="${y}" text-anchor="middle" class="key">${f[0]}</text>`);
    svg.push(`<text x="${t.x+91}" y="${y}" class="field ${f[0]==="PK"?"pk":f[0]==="FK"?"fk":""}">${esc(f[1])}</text>`);
  });
  svg.push(`</g>`);
}

// Vẽ chân quạ nổi ở phía FK (N), mở vào trong bảng. Phía PK (1) không đặt ký hiệu.
for (const g of geometries) {
  const dir = g.leftToRight ? 1 : -1;
  const sx = g.a.x, sy = g.a.y;
  const pointX = sx + dir * 30;
  const insideX = sx - dir * 5;
  svg.push(`<path d="M ${pointX} ${sy} L ${insideX} ${sy - 17} M ${pointX} ${sy} L ${insideX} ${sy} M ${pointX} ${sy} L ${insideX} ${sy + 17}" class="cardinality"/>`);
}

svg.push(`</svg>`);
const output=path.resolve(__dirname,"..","hinh-2.17-luoc-do-quan-he-ro-net.svg");
fs.writeFileSync(output,svg.join("\n"),"utf8");
process.stdout.write(`${output}\n`);
