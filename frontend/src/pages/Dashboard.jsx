import { lazy, Suspense, useState } from "react";
import axios from "axios";
import Sidebar from "../components/Sidebar";
import ThongBaoBell from "../components/ThongBaoBell";
import RoleDashboard from "../components/RoleDashboard";
import NguoiDung from "./NguoiDung";
import QuanLyHaiDoiTau from "./QuanLyHaiDoiTau";
import KeHoach from "./KeHoach";
import KeHoachBaoQuan from "./KeHoachBaoQuan";
import PhieuCongNgheBaoQuan from "./PhieuCongNgheBaoQuan";
import TrangBiKyThuat from "./TrangBiKyThuat";
import BaoDuongSuaChua from "./BaoDuongSuaChua";
import BaoCaoThongKe from "./BaoCaoThongKe";
import "./Dashboard.css";

const LichSuThongBao = lazy(() => import("./LichSuThongBao"));

function Dashboard({ user, setUser }) {
  const [page, setPage] = useState("dashboard");
  const [focusPlanId, setFocusPlanId] = useState(null);
  const [focusPlanAction, setFocusPlanAction] = useState(null);
  const [focusBaoQuanPlanId, setFocusBaoQuanPlanId] = useState(null);
  const [focusBaoQuanTarget, setFocusBaoQuanTarget] = useState(null);
  const [focusRepairRequestId, setFocusRepairRequestId] = useState(null);
  const [focusInventorySessionId, setFocusInventorySessionId] = useState(null);
  const [focusTechnologyTarget, setFocusTechnologyTarget] = useState(null);
  const [focusNotificationId, setFocusNotificationId] = useState(null);
  const [notificationRefreshKey, setNotificationRefreshKey] = useState(0);
  const [selectedTrangBi, setSelectedTrangBi] = useState(null);
  const [equipmentPage, setEquipmentPage] = useState("khoimay");
  const [pendingRepairRegistration, setPendingRepairRegistration] = useState(null);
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
    setPendingRepairRegistration(null);
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setFocusNotificationId(null);
    setPage(nextPage);
  };

  const openTrangBiDetail = (item) => {
    setPendingRepairRegistration(null);
    setSelectedTrangBi(item);
    setEquipmentPage(isThuyenTruong ? "momay" : "khoimay");
    setPage("trangbi");
  };

  const openTrangBiTechnology = (item) => {
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setFocusTechnologyTarget({ type: "equipment", id: item.trang_bi_id });
    setPage("phieucongnghebaotri");
  };

  const backToTrangBiList = () => {
    setPendingRepairRegistration(null);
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
    if (options.type === "technical_source") {
      setFocusBaoQuanPlanId(null);
      setFocusBaoQuanTarget({ id: planId, type: "technical_source" });
    } else if (options.type === "tong_hop") {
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
    setPendingRepairRegistration(null);
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setFocusRepairRequestId(requestId);
    setPage("dennghisuachua");
  };

  const openRepairResultRegistration = async (request) => {
    const firstDetail = request?.details?.find((item) => item.trang_bi_id);
    if (!firstDetail) {
      alert("Đề nghị chưa có trang bị để đăng ký kết quả sửa chữa.");
      return;
    }

    try {
      const response = await axios.get("http://localhost:3000/api/trangbi", {
        params: {
          user_id: user.user_id,
          ten_vai_tro: user.ten_vai_tro,
          nganh_id: user.nganh_id,
          tau_id: user.tau_id,
          hai_doi_id: user.hai_doi_id
        }
      });
      const equipment = (Array.isArray(response.data) ? response.data : [])
        .find((item) => Number(item.trang_bi_id) === Number(firstDetail.trang_bi_id));

      if (!equipment) {
        throw new Error("Không tìm thấy trang bị thuộc đề nghị sửa chữa");
      }

      setPendingRepairRegistration({ request });
      setSelectedTrangBi(equipment);
      setEquipmentPage("ketquasuachua");
      setPage("trangbi");
    } catch (err) {
      alert(err.response?.data?.error || err.message || "Không thể mở trang đăng ký kết quả sửa chữa.");
    }
  };

  const cancelRepairResultRegistration = () => {
    const requestId = pendingRepairRegistration?.request?.request_id;
    setPendingRepairRegistration(null);
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setFocusRepairRequestId(requestId || null);
    setPage("dennghisuachua");
  };

  const openInventoryFromNotification = (sessionId) => {
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setFocusInventorySessionId(sessionId);
    setPage("baocao");
  };

  const openTechnologyFromNotification = (target) => {
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setFocusTechnologyTarget(target);
    setPage("phieucongnghebaotri");
  };

  const openNotificationHistory = (notificationId = null) => {
    setSelectedTrangBi(null);
    setEquipmentPage("khoimay");
    setFocusNotificationId(notificationId || null);
    setPage("thongbao");
  };

  const openRelatedFromNotification = (item) => {
    if (item.doi_tuong_loai === "KeHoachKyThuat" && item.doi_tuong_id) {
      openKeHoachFromNotification(item.doi_tuong_id, {
        action: item.loai_thong_bao === "KE_HOACH_TU_CHOI" ? "edit" : null
      });
      return;
    }
    if (item.doi_tuong_loai === "KeHoachBaoQuan" && item.doi_tuong_id) {
      openKeHoachBaoQuanFromNotification(item.doi_tuong_id);
      return;
    }
    if (item.doi_tuong_loai === "KeHoachBaoQuanCanLap" && item.doi_tuong_id) {
      openKeHoachBaoQuanFromNotification(item.doi_tuong_id, {
        type: "technical_source"
      });
      return;
    }
    if (item.doi_tuong_loai === "KeHoachBaoQuanTongHop" && item.doi_tuong_id) {
      openKeHoachBaoQuanFromNotification(item.doi_tuong_id, { type: "tong_hop" });
      return;
    }
    if (item.doi_tuong_loai === "NhatKyMoMay" && item.doi_tuong_id) {
      openNhatKyMoMayFromNotification(item.doi_tuong_id);
      return;
    }
    if (item.doi_tuong_loai === "DeNghiSuaChua" && item.doi_tuong_id) {
      openDeNghiSuaChuaFromNotification(item.doi_tuong_id);
      return;
    }
    if (item.doi_tuong_loai === "NhacHanKeHoachKyThuat") {
      openKeHoachFromNotification();
      return;
    }
    if (item.doi_tuong_loai === "DotKiemKe" && item.doi_tuong_id) {
      openInventoryFromNotification(item.doi_tuong_id);
      return;
    }
    if (item.doi_tuong_loai === "PhieuCongNgheThem" && item.doi_tuong_id) {
      openTechnologyFromNotification({ type: "add", id: item.doi_tuong_id });
      return;
    }
    if (item.doi_tuong_loai === "PhieuCongNgheSua" && item.doi_tuong_id) {
      openTechnologyFromNotification({ type: "edit", id: item.doi_tuong_id });
    }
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
            onOpenKiemKe={openInventoryFromNotification}
            onOpenPhieuCongNghe={openTechnologyFromNotification}
            onOpenHistory={openNotificationHistory}
            refreshKey={notificationRefreshKey}
            onNotificationStateChange={() =>
              setNotificationRefreshKey((current) => current + 1)
            }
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
            <RoleDashboard user={user} onOpenPage={openPage} />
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
              onOpenPhieuCongNghe={openTrangBiTechnology}
              onBackToList={backToTrangBiList}
              pendingRepairRegistration={pendingRepairRegistration}
              onCancelRepairRegistration={cancelRepairResultRegistration}
              onRepairRegistrationCompleted={() => setPendingRepairRegistration(null)}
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
          {page === "phieucongnghebaotri" && (
            <PhieuCongNgheBaoQuan
              user={user}
              focusTarget={focusTechnologyTarget}
              onFocusHandled={() => setFocusTechnologyTarget(null)}
            />
          )}
          {page === "dennghisuachua" && (
            <BaoDuongSuaChua
              user={user}
              focusRequestId={focusRepairRequestId}
              onFocusHandled={() => setFocusRepairRequestId(null)}
              onOpenRepairResult={openRepairResultRegistration}
            />
          )}
          {page === "baocao" && (
            <BaoCaoThongKe
              user={user}
              focusInventorySessionId={focusInventorySessionId}
              onInventoryFocusHandled={() => setFocusInventorySessionId(null)}
            />
          )}
          {page === "thongbao" && (
            <Suspense fallback={<div>Đang mở lịch sử thông báo...</div>}>
              <LichSuThongBao
                user={user}
                focusNotificationId={focusNotificationId}
                onFocusHandled={() => setFocusNotificationId(null)}
                onOpenRelated={openRelatedFromNotification}
                onNotificationStateChange={() =>
                  setNotificationRefreshKey((current) => current + 1)
                }
              />
            </Suspense>
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
