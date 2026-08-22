const fs = require("fs");
const path = require("path");

const W = 3300;
const H = 2300;

const groups = [
  { x: 35, y: 145, w: 1025, h: 960, title: "A. TỔ CHỨC – NGƯỜI DÙNG – TRANG BỊ", color: "#2563a8", fill: "#f4f8fd" },
  { x: 1090, y: 145, w: 1040, h: 960, title: "B. VẬN HÀNH KỸ THUẬT", color: "#16805a", fill: "#f3fbf7" },
  { x: 35, y: 1135, w: 2095, h: 1095, title: "C. KẾ HOẠCH VÀ PHIẾU CÔNG NGHỆ", color: "#6d4aa5", fill: "#faf7fd" },
  { x: 2160, y: 145, w: 1105, h: 2085, title: "D. KIỂM KÊ TRANG BỊ", color: "#c46b18", fill: "#fff9f2" }
];

const entities = [
  { id: "LuDoan", x: 65, y: 220, title: "LU_DOAN", fields: ["PK lu_doan_id", "ten_lu_doan", "mo_ta"], tone: "blue" },
  { id: "HaiDoi", x: 380, y: 220, title: "HAI_DOI", fields: ["PK hai_doi_id", "FK lu_doan_id", "ten_hai_doi", "mo_ta"], tone: "blue" },
  { id: "Tau", x: 710, y: 220, title: "TAU", fields: ["PK tau_id", "FK hai_doi_id", "ten_tau", "ky_hieu_tau"], tone: "blue" },
  { id: "VaiTro", x: 65, y: 505, title: "VAI_TRO", fields: ["PK vai_tro_id", "ten_vai_tro", "mo_ta"], tone: "blue" },
  { id: "NguoiDung", x: 380, y: 505, w: 325, title: "NGUOI_DUNG", fields: ["PK user_id", "FK vai_tro_id", "FK lu_doan_id", "FK hai_doi_id", "FK tau_id", "FK nganh_id", "username", "ho_ten", "trang_thai"], tone: "blue" },
  { id: "Nganh", x: 735, y: 505, title: "NGANH", fields: ["PK nganh_id", "FK tau_id", "ten_nganh", "mo_ta"], tone: "blue" },
  { id: "TrangBi", x: 365, y: 820, w: 360, title: "TRANG_BI_KY_THUAT", fields: ["PK trang_bi_id", "FK tau_id", "FK nganh_id", "FK nguoi_phu_trach_id", "ma_trang_bi", "ten_trang_bi", "loai_trang_bi", "tinh_trang"], tone: "blue" },

  { id: "PhanCong", x: 1120, y: 220, title: "PHAN_CONG_TRANG_BI", fields: ["PK phan_cong_id", "FK trang_bi_id", "FK nhan_vien_id", "FK nguoi_phan_cong_id", "nhiem_vu", "trang_thai"], tone: "green" },
  { id: "KhoiMay", x: 1450, y: 220, title: "KHOI_MAY", fields: ["PK khoi_may_id", "FK trang_bi_id", "ten_khoi", "ma_so", "so_may", "so_luong"], tone: "green" },
  { id: "ThongSo", x: 1780, y: 220, title: "THONG_SO_KY_THUAT", fields: ["PK thong_so_id", "FK trang_bi_id", "ten_tham_so", "don_vi_do", "gia_tri_theo_tinh_nang"], tone: "green" },
  { id: "DeNghi", x: 1120, y: 555, title: "DE_NGHI_SUA_CHUA", fields: ["PK request_id", "FK nguoi_de_nghi_id", "FK tau_id / hai_doi_id", "FK nganh_id", "tieu_de", "trang_thai", "ngay_de_nghi"], tone: "green" },
  { id: "NhatKy", x: 1450, y: 555, title: "NHAT_KY_MO_MAY", fields: ["PK operation_id", "FK trang_bi_id", "FK nguoi_thuc_hien_id", "ngay_mo_may", "so_gio_hoat_dong", "tinh_trang_ky_thuat"], tone: "green" },
  { id: "LanDo", x: 1780, y: 555, title: "LAN_DO_THONG_SO", fields: ["PK measure_id", "FK thong_so_id", "FK nguoi_do_id", "ngay_do", "gia_tri_do", "UQ thong_so_id + ngay_do"], tone: "green" },
  { id: "ChiTietDeNghi", x: 1120, y: 865, w: 315, title: "CHI_TIET_DE_NGHI_SC", fields: ["PK detail_id", "FK request_id", "FK trang_bi_id", "stt", "tinh_trang_ky_thuat", "noi_dung_kiem_tra"], tone: "green" },

  { id: "KeHoachKT", x: 65, y: 1210, w: 320, title: "KE_HOACH_KY_THUAT", fields: ["PK plan_id", "FK nguoi_lap_id", "FK nguoi_phe_duyet_id", "ten_ke_hoach", "tu_ngay / den_ngay", "trang_thai"], tone: "purple" },
  { id: "CongViec", x: 415, y: 1210, w: 320, title: "CONG_VIEC_KE_HOACH", fields: ["PK task_id", "FK plan_id", "FK hai_doi_id / tau_id", "FK nganh_id", "FK nguoi_phu_trach_id", "noi_dung_cong_viec"], tone: "purple" },
  { id: "ThongBao", x: 765, y: 1210, title: "THONG_BAO", fields: ["PK thong_bao_id", "FK nguoi_nhan_id", "loai_thong_bao", "doi_tuong_id", "doi_tuong_loai", "da_xem"], tone: "purple" },
  { id: "PhieuCongNghe", x: 1085, y: 1210, w: 330, title: "PHIEU_CONG_NGHE_BQ", fields: ["PK phieu_id", "FK trang_bi_id", "chu_ky", "so_phieu", "ten_phieu", "UQ trang_bi_id + chu_ky"], tone: "purple" },
  { id: "ChiTietPhieu", x: 1445, y: 1210, w: 345, title: "CHI_TIET_PHIEU_CONG_NGHE", fields: ["PK mau_detail_id", "FK phieu_id", "stt", "is_nhom", "noi_dung_va_phuong_phap", "du_tinh_so_nguoi"], tone: "purple" },
  { id: "TongHopBQ", x: 65, y: 1605, w: 340, title: "KE_HOACH_BQ_TONG_HOP", fields: ["PK tong_hop_id", "FK tau_id", "FK thuyen_truong_id", "FK nguoi_phe_duyet_id", "dot_ke_hoach", "trang_thai"], tone: "purple" },
  { id: "KeHoachBQ", x: 435, y: 1605, w: 330, title: "KE_HOACH_BAO_QUAN", fields: ["PK plan_id", "FK tong_hop_id", "FK nguoi_lap_id", "FK tau_id / nganh_id", "loai_ke_hoach", "trang_thai"], tone: "purple" },
  { id: "ChiTietKeHoach", x: 795, y: 1605, w: 350, title: "CHI_TIET_KE_HOACH_BQ", fields: ["PK detail_id", "FK plan_id", "FK trang_bi_id", "stt", "noi_dung_cong_viec", "ket_qua"], tone: "purple" },

  { id: "DotKiemKe", x: 2200, y: 230, w: 340, title: "DOT_KIEM_KE", fields: ["PK dot_kiem_ke_id", "UQ ma_dot", "FK lu_doan / hai_doi / tau", "FK nganh_id", "FK nguoi_tao / nguoi_chot", "tu_ngay / den_ngay", "trang_thai"], tone: "orange" },
  { id: "KiemKePhanCong", x: 2730, y: 230, w: 350, title: "KIEM_KE_PHAN_CONG", fields: ["PK kiem_ke_phan_cong_id", "FK dot_kiem_ke_id", "FK trang_bi_id", "FK nhan_vien_id", "ngay_chot_phan_cong", "UQ dot + trang_bi"], tone: "orange" },
  { id: "ChiTietKiemKe", x: 2200, y: 650, w: 350, title: "CHI_TIET_KIEM_KE", fields: ["PK chi_tiet_kiem_ke_id", "FK dot_kiem_ke_id", "FK trang_bi_id", "FK nguoi_kiem_ke_id", "so_luong_so_sach / thuc_te", "cap_1 ... cap_5", "thua / thieu (computed)"], tone: "orange" },
  { id: "KiemKeGuiCap", x: 2730, y: 650, w: 350, title: "KIEM_KE_GUI_CAP", fields: ["PK kiem_ke_gui_cap_id", "FK dot_kiem_ke_id", "FK nguoi_gui_id", "FK hai_doi / tau / nganh", "cap_gui", "ma_doi_tuong", "ngay_gui"], tone: "orange" }
];

const relations = [
  ["LuDoan", "HaiDoi", "quản lý"], ["HaiDoi", "Tau", "biên chế"], ["Tau", "Nganh", "gồm"],
  ["VaiTro", "NguoiDung", "phân quyền"], ["Tau", "TrangBi", "sở hữu"], ["Nganh", "TrangBi", "quản lý"],
  ["TrangBi", "PhanCong", "được phân công"], ["NguoiDung", "PhanCong", "tham gia", true],
  ["TrangBi", "KhoiMay", "gồm"], ["TrangBi", "ThongSo", "khai báo"], ["ThongSo", "LanDo", "có kết quả"],
  ["NguoiDung", "LanDo", "thực hiện", true], ["TrangBi", "NhatKy", "có nhật ký"], ["NguoiDung", "NhatKy", "ghi nhận", true],
  ["DeNghi", "ChiTietDeNghi", "gồm"], ["TrangBi", "ChiTietDeNghi", "được đề nghị"],
  ["NguoiDung", "KeHoachKT", "lập / duyệt", true], ["KeHoachKT", "CongViec", "gồm"], ["NguoiDung", "ThongBao", "nhận", true],
  ["TrangBi", "PhieuCongNghe", "có mẫu"], ["PhieuCongNghe", "ChiTietPhieu", "gồm"],
  ["TongHopBQ", "KeHoachBQ", "tổng hợp"], ["KeHoachBQ", "ChiTietKeHoach", "gồm"], ["TrangBi", "ChiTietKeHoach", "áp dụng"],
  ["DotKiemKe", "KiemKePhanCong", "chốt phân công"], ["DotKiemKe", "ChiTietKiemKe", "gồm số liệu"], ["DotKiemKe", "KiemKeGuiCap", "ghi nhận tiến độ"],
  ["TrangBi", "KiemKePhanCong", "được kiểm kê"], ["TrangBi", "ChiTietKiemKe", "có kết quả"], ["NguoiDung", "DotKiemKe", "tạo / chốt", true]
];

const colors = {
  blue: ["#dbeafe", "#1d4f91"], green: ["#dcfce7", "#157347"],
  purple: ["#ede9fe", "#6941a5"], orange: ["#ffedd5", "#b45309"]
};

function esc(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function dimensions(e) {
  return { w: e.w || 300, h: 52 + e.fields.length * 27 + 16 };
}

function anchor(a, b) {
  const ad = dimensions(a), bd = dimensions(b);
  const ac = { x: a.x + ad.w / 2, y: a.y + ad.h / 2 };
  const bc = { x: b.x + bd.w / 2, y: b.y + bd.h / 2 };
  const dx = bc.x - ac.x, dy = bc.y - ac.y;
  if (Math.abs(dx) > Math.abs(dy)) {
    return {
      s: { x: dx > 0 ? a.x + ad.w : a.x, y: ac.y },
      t: { x: dx > 0 ? b.x : b.x + bd.w, y: bc.y }, horizontal: true
    };
  }
  return {
    s: { x: ac.x, y: dy > 0 ? a.y + ad.h : a.y },
    t: { x: bc.x, y: dy > 0 ? b.y : b.y + bd.h }, horizontal: false
  };
}

const byId = Object.fromEntries(entities.map(e => [e.id, e]));
const out = [];
out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc">`);
out.push(`<title id="title">Hình 2.16. Mô hình thực thể - liên kết của hệ thống</title>`);
out.push(`<desc id="desc">ERD tổng quan cơ sở dữ liệu quản lý trang bị kỹ thuật Hải quân, chia theo bốn phân hệ.</desc>`);
out.push(`<defs>
  <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity="0.15"/></filter>
  <style>
    text { font-family: Arial, "Segoe UI", sans-serif; fill: #172033; }
    .title { font-size: 34px; font-weight: 700; }
    .subtitle { font-size: 18px; fill: #526174; }
    .group-title { font-size: 19px; font-weight: 700; }
    .entity-title { font-size: 18px; font-weight: 700; }
    .field { font-size: 15px; }
    .pk { font-weight: 700; fill: #b42318; }
    .fk { font-weight: 700; fill: #175cd3; }
    .relation { fill: none; stroke: #667085; stroke-width: 2; }
    .relation.secondary { stroke-dasharray: 8 7; stroke: #98a2b3; }
    .card { font-size: 14px; font-weight: 700; fill: #344054; }
    .rel-label { font-size: 13px; fill: #475467; }
    .legend { font-size: 15px; fill: #344054; }
  </style>
</defs>`);
out.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
out.push(`<text x="${W / 2}" y="55" text-anchor="middle" class="title">HÌNH 2.16. MÔ HÌNH THỰC THỂ – LIÊN KẾT (ERD)</text>`);
out.push(`<text x="${W / 2}" y="88" text-anchor="middle" class="subtitle">Hệ thống quản lý trang bị kỹ thuật trên tàu Hải quân – lược đồ logic theo các phân hệ chính</text>`);

for (const g of groups) {
  out.push(`<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="14" fill="${g.fill}" stroke="${g.color}" stroke-width="2"/>`);
  out.push(`<rect x="${g.x}" y="${g.y}" width="${g.w}" height="46" rx="14" fill="${g.color}"/>`);
  out.push(`<text x="${g.x + 18}" y="${g.y + 30}" class="group-title" fill="#fff" style="fill:#fff">${esc(g.title)}</text>`);
}

// Vẽ quan hệ trước để các hộp thực thể luôn nằm phía trên đường nối.
for (const [from, to, label, secondary = false] of relations) {
  const a = byId[from], b = byId[to];
  const p = anchor(a, b);
  let d;
  if (p.horizontal) {
    const mx = (p.s.x + p.t.x) / 2;
    d = `M ${p.s.x} ${p.s.y} H ${mx} V ${p.t.y} H ${p.t.x}`;
  } else {
    const my = (p.s.y + p.t.y) / 2;
    d = `M ${p.s.x} ${p.s.y} V ${my} H ${p.t.x} V ${p.t.y}`;
  }
  out.push(`<path d="${d}" class="relation${secondary ? " secondary" : ""}"/>`);
  out.push(`<circle cx="${p.s.x}" cy="${p.s.y}" r="4" fill="#344054"/>`);
  out.push(`<path d="M ${p.t.x} ${p.t.y - 9} L ${p.t.x} ${p.t.y + 9} M ${p.t.x} ${p.t.y} L ${p.t.x - 10} ${p.t.y - 9} M ${p.t.x} ${p.t.y} L ${p.t.x - 10} ${p.t.y + 9}" stroke="#344054" stroke-width="2" fill="none" transform="rotate(${p.horizontal && p.t.x < p.s.x ? 180 : p.horizontal ? 0 : p.t.y < p.s.y ? -90 : 90} ${p.t.x} ${p.t.y})"/>`);
  const lx = (p.s.x + p.t.x) / 2, ly = (p.s.y + p.t.y) / 2 - 7;
  out.push(`<rect x="${lx - 58}" y="${ly - 15}" width="116" height="20" rx="4" fill="#fff" fill-opacity="0.9"/>`);
  out.push(`<text x="${lx}" y="${ly}" text-anchor="middle" class="rel-label">${esc(label)}</text>`);
  out.push(`<text x="${p.s.x + 8}" y="${p.s.y - 8}" class="card">1</text>`);
  out.push(`<text x="${p.t.x + 8}" y="${p.t.y - 8}" class="card">N</text>`);
}

for (const e of entities) {
  const { w, h } = dimensions(e);
  const [header, border] = colors[e.tone];
  out.push(`<g filter="url(#shadow)">`);
  out.push(`<rect x="${e.x}" y="${e.y}" width="${w}" height="${h}" rx="8" fill="#fff" stroke="${border}" stroke-width="2"/>`);
  out.push(`<path d="M ${e.x + 8} ${e.y} H ${e.x + w - 8} Q ${e.x + w} ${e.y} ${e.x + w} ${e.y + 8} V ${e.y + 46} H ${e.x} V ${e.y + 8} Q ${e.x} ${e.y} ${e.x + 8} ${e.y}" fill="${header}"/>`);
  out.push(`<text x="${e.x + w / 2}" y="${e.y + 30}" text-anchor="middle" class="entity-title">${esc(e.title)}</text>`);
  e.fields.forEach((field, i) => {
    const cls = field.startsWith("PK") || field.startsWith("UQ") ? "field pk" : field.startsWith("FK") ? "field fk" : "field";
    out.push(`<text x="${e.x + 14}" y="${e.y + 70 + i * 27}" class="${cls}">${esc(field)}</text>`);
    if (i < e.fields.length - 1) out.push(`<line x1="${e.x + 10}" y1="${e.y + 78 + i * 27}" x2="${e.x + w - 10}" y2="${e.y + 78 + i * 27}" stroke="#eef1f5"/>`);
  });
  out.push(`</g>`);
}

out.push(`<g transform="translate(2195 1160)">`);
out.push(`<rect width="1000" height="250" rx="12" fill="#fff" stroke="#d0d5dd" stroke-width="2"/>`);
out.push(`<text x="24" y="38" class="group-title">CHÚ GIẢI</text>`);
out.push(`<text x="24" y="76" class="legend"><tspan class="pk">PK</tspan><tspan> – Khóa chính; </tspan><tspan class="fk">FK</tspan><tspan> – Khóa ngoại; </tspan><tspan class="pk">UQ</tspan><tspan> – Ràng buộc duy nhất</tspan></text>`);
out.push(`<line x1="25" y1="112" x2="145" y2="112" class="relation"/><text x="165" y="118" class="legend">Quan hệ nghiệp vụ trực tiếp</text>`);
out.push(`<line x1="25" y1="152" x2="145" y2="152" class="relation secondary"/><text x="165" y="158" class="legend">Quan hệ phạm vi, người thực hiện hoặc dấu vết phê duyệt</text>`);
out.push(`<text x="24" y="200" class="legend">Ký hiệu 1–N: một bản ghi phía “1” liên kết với nhiều bản ghi phía “N”.</text>`);
out.push(`<text x="24" y="228" class="legend">Hình chỉ thể hiện thuộc tính tiêu biểu để bảo đảm khả năng đọc khi in.</text>`);
out.push(`</g>`);

out.push(`<text x="${W / 2}" y="2272" text-anchor="middle" class="subtitle">Nguồn: tổng hợp từ lược đồ SQL Server và các mô-đun nghiệp vụ của hệ thống.</text>`);
out.push(`</svg>`);

const outputPath = path.resolve(__dirname, "..", "hinh-2.16-erd-tong-quan.svg");
fs.writeFileSync(outputPath, out.join("\n"), "utf8");
process.stdout.write(`${outputPath}\n`);
