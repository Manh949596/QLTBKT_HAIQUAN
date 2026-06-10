# Cau truc repo QLTBKT_HAIQUAN

```text
QLTBKT_HAIQUAN/
├── .gitignore
├── struct.md
├── backend/
│   ├── package.json
│   ├── package-lock.json
│   ├── server.js
│   ├── config/
│   │   └── db.js
│   └── routes/
│       ├── auth.routes.js
│       ├── haidoi.routes.js
│       ├── kehoach.routes.js
│       ├── nganh.routes.js
│       ├── nguoidung.routes.js
│       ├── phancong.routes.js
│       ├── tau.routes.js
│       ├── thongbao.routes.js
│       ├── trangbi.routes.js
│       └── vaitro.routes.js
├── database/
│   ├── create_khoimay_thongsokythuat.sql
│   └── create_phancong_trangbi.sql
└── frontend/
    ├── .gitignore
    ├── README.md
    ├── eslint.config.js
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── vite.config.js
    ├── public/
    │   ├── favicon.svg
    │   └── icons.svg
    └── src/
        ├── App.css
        ├── App.jsx
        ├── index.css
        ├── main.jsx
        ├── assets/
        │   ├── hero.png
        │   ├── react.svg
        │   └── vite.svg
        ├── components/
        │   ├── Navbar.jsx
        │   ├── Sidebar.jsx
        │   └── ThongBaoBell.jsx
        └── pages/
            ├── Dashboard.css
            ├── Dashboard.jsx
            ├── HaiDoi.css
            ├── HaiDoi.jsx
            ├── KeHoach.css
            ├── KeHoach.jsx
            ├── KeHoachChiTiet.css
            ├── KeHoachChiTiet.jsx
            ├── Login.jsx
            ├── Nganh.css
            ├── Nganh.jsx
            ├── NguoiDung.css
            ├── NguoiDung.jsx
            ├── PhanCongTrangBi.jsx
            ├── Tau.css
            ├── Tau.jsx
            ├── ThongBaoBell.jsx
            ├── TrangBiKyThuat.css
            └── TrangBiKyThuat.jsx
```

## Mo ta nhanh

- `backend/`: Ma nguon backend Node.js/Express, gom file khoi dong server, cau hinh ket noi database va cac route API.
- `backend/config/db.js`: Cau hinh ket noi co so du lieu.
- `backend/routes/`: Cac route API theo tung nghiep vu: dang nhap, hai doi, ke hoach, nganh, nguoi dung, phan cong, tau, thong bao, trang bi va vai tro.
- `database/`: Script SQL dung de tao/cap nhat cac bang lien quan.
- `frontend/`: Ung dung frontend Vite/React.
- `frontend/public/`: Tai nguyen tinh duoc phuc vu truc tiep.
- `frontend/src/assets/`: Anh va icon dung trong giao dien.
- `frontend/src/components/`: Component dung chung trong frontend.
- `frontend/src/pages/`: Cac man hinh chinh cua ung dung.

## File/thu muc khong dua len Git

Theo `.gitignore`, repo bo qua cac file phat sinh va thong tin nhay cam nhu:

- `node_modules/`
- `dist/`, `dist-ssr/`, `build/`
- File log `*.log`
- File moi truong `.env`, `.env.*`
- Cau hinh rieng cua he dieu hanh/editor
