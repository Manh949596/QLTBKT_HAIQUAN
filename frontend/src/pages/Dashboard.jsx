import { useState } from "react";
import axios from "axios";
import Sidebar from "../components/Sidebar";
import ThongBaoBell from "../components/ThongBaoBell";
import NguoiDung from "./NguoiDung";
import QuanLyHaiDoiTau from "./QuanLyHaiDoiTau";
import KeHoach from "./KeHoach";
import KeHoachBaoQuan from "./KeHoachBaoQuan";
import PhieuCongNgheBaoQuan from "./PhieuCongNgheBaoQuan";
import TrangBiKyThuat from "./TrangBiKyThuat";
import BaoDuongSuaChua from "./BaoDuongSuaChua";
import BaoCaoThongKe from "./BaoCaoThongKe";
import "./Dashboard.css";

function Dashboard({ user, setUser }) {
  const [page, setPage] = useState("dashboard");
  const [focusPlanId, setFocusPlanId] = useState(null);
  const [focusPlanAction, setFocusPlanAction] = useState(null);
  const [focusBaoQuanPlanId, setFocusBaoQuanPlanId] = useState(null);
  const [focusBaoQuanTarget, setFocusBaoQuanTarget] = useState(null);
  const [focusRepairRequestId, setFocusRepairRequestId] = useState(null);
  const [selectedTrangBi, setSelectedTrangBi] = useState(null);
  const [equipmentPage, setEquipmentPage] = useState("khoimay");
  const normalizeRole = (value) =>
    String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Ä‘/g, "d")
      .trim();
  const isThuyenTruong = normalizeRole(user?.ten_vai_tro).includes("thuyen truong");
  const isAdmin = ["Admin", "Quản trị viên"].includes(user?.ten_vai_tro);

  const openPage = (nextPage) => {
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setPage(nextPage);
  };

  const openTrangBiDetail = (item) => {
    setSelectedTrangBi(item);
    setEquipmentPage(isThuyenTruong ? "momay" : "khoimay");
    setPage("trangbi");
  };

  const backToTrangBiList = () => {
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setPage("trangbi");
  };

  const openKeHoachFromNotification = (planId, options = {}) => {
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setFocusPlanId(planId);
    setFocusPlanAction(options.action || null);
    setPage("kehoach");
  };

  const openKeHoachBaoQuanFromNotification = (planId, options = {}) => {
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    if (options.type === "tong_hop") {
      setFocusBaoQuanPlanId(null);
      setFocusBaoQuanTarget({ id: planId, type: "tong_hop" });
    } else {
      setFocusBaoQuanPlanId(planId);
      setFocusBaoQuanTarget(null);
    }
    setPage("kehoachbaotri");
  };

  const openNhatKyMoMayFromNotification = async (operationId) => {
    try {
      const res = await axios.get(
        `http://localhost:3000/api/nhatkymomay/${operationId}`,
        {
          params: {
            user_id: user.user_id
          }
        }
      );
      const item = res.data;

      setSelectedTrangBi({
        trang_bi_id: item.trang_bi_id,
        tau_id: item.tau_id,
        nganh_id: item.nganh_id,
        nguoi_phu_trach_id: item.nguoi_phu_trach_id,
        ma_trang_bi: item.ma_trang_bi,
        ten_trang_bi: item.ten_trang_bi,
        loai_trang_bi: item.loai_trang_bi,
        vi_tri_lap_dat: item.vi_tri_lap_dat,
        nuoc_san_xuat: item.nuoc_san_xuat,
        nam_san_xuat: item.nam_san_xuat,
        tinh_trang: item.tinh_trang,
        ghi_chu: item.trang_bi_ghi_chu,
        hai_doi_id: item.hai_doi_id,
        ten_hai_doi: item.ten_hai_doi,
        ten_tau: item.ten_tau,
        ky_hieu_tau: item.ky_hieu_tau,
        ten_nganh: item.ten_nganh
      });
      setEquipmentPage("momay");
      setPage("trangbi");
    } catch (err) {
      alert(err.response?.data?.error || "Không thể mở nhật ký mở máy từ thông báo.");
    }
  };

  const openDeNghiSuaChuaFromNotification = (requestId) => {
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setFocusRepairRequestId(requestId);
    setPage("dennghisuachua");
  };

  return (
    <div className="admin-page">
      <div className="top-navbar">
        <div className="navbar-left"></div>

        <div className="system-title">
          ⚓ HỆ THỐNG QLTBKT TÀU HẢI QUÂN - LỮ ĐOÀN 175
        </div>

        <div className="user-area">
          <ThongBaoBell
            user={user}
            onOpenKeHoach={openKeHoachFromNotification}
            onOpenKeHoachBaoQuan={openKeHoachBaoQuanFromNotification}
            onOpenNhatKyMoMay={openNhatKyMoMayFromNotification}
            onOpenDeNghiSuaChua={openDeNghiSuaChuaFromNotification}
          />

          <div className="avatar">👤</div>

          <div className="user-text">
            <div className="user-name">{user?.ho_ten}</div>
            <div className="user-role">{user?.ten_vai_tro}</div>
          </div>

          <button className="logout-btn" onClick={() => setUser(null)}>
            Đăng xuất
          </button>
        </div>
      </div>

      <div className="layout">
        <Sidebar
          page={page}
          setPage={openPage}
          user={user}
          selectedTrangBi={selectedTrangBi}
          equipmentPage={equipmentPage}
          setEquipmentPage={setEquipmentPage}
        />

        <div className="content">
          {page === "dashboard" && (
            <div className="dashboard-cards">
              <div className="stat-card">
                <h3>👥 Người dùng</h3>
                <p>Quản lý tài khoản và phân quyền người dùng.</p>
              </div>

              <div className="stat-card">
                <h3>🚢 Tàu</h3>
                <p>Quản lý danh sách tàu thuộc Lữ đoàn 175.</p>
              </div>

              <div className="stat-card">
                <h3>⚙️ Trang bị</h3>
                <p>Quản lý trang bị kỹ thuật trên tàu hải quân.</p>
              </div>

              <div className="stat-card">
                <h3>📊 Báo cáo</h3>
                <p>Thống kê, tổng hợp tình trạng trang bị kỹ thuật.</p>
              </div>
            </div>
          )}

          {page === "nguoidung" && isAdmin && <NguoiDung user={user} />}
          {page === "haidoi" && <QuanLyHaiDoiTau initialTab="haidoi" />}
          {page === "tau" && <QuanLyHaiDoiTau />}
          {page === "trangbi" && (
            <TrangBiKyThuat
              user={user}
              selectedTrangBi={selectedTrangBi}
              equipmentPage={equipmentPage}
              onSelectTrangBi={openTrangBiDetail}
              onBackToList={backToTrangBiList}
            />
          )}
          {page === "kehoach" && (
            <KeHoach
              user={user}
              focusPlanId={focusPlanId}
              focusPlanAction={focusPlanAction}
              onFocusHandled={() => {
                setFocusPlanId(null);
                setFocusPlanAction(null);
              }}
            />
          )}
          {page === "kehoachbaotri" && (
            <KeHoachBaoQuan
              user={user}
              focusPlanId={focusBaoQuanPlanId}
              focusTarget={focusBaoQuanTarget}
              onFocusHandled={() => {
                setFocusBaoQuanPlanId(null);
                setFocusBaoQuanTarget(null);
              }}
            />
          )}
          {page === "phieucongnghebaotri" && <PhieuCongNgheBaoQuan user={user} />}
          {page === "dennghisuachua" && (
            <BaoDuongSuaChua
              user={user}
              focusRequestId={focusRepairRequestId}
              onFocusHandled={() => setFocusRepairRequestId(null)}
            />
          )}
          {page === "baocao" && <BaoCaoThongKe user={user} />}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
