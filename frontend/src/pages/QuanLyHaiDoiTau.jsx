import { useState } from "react";
import HaiDoi from "./HaiDoi";
import Tau from "./Tau";
import "./QuanLyHaiDoiTau.css";

function QuanLyHaiDoiTau({ initialTab = "tau" }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  return (
    <div className="quanly-haidoi-tau-page">
      <div className="module-tabs" role="tablist" aria-label="Quản lý hải đội, tàu và ngành">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "haidoi"}
          className={activeTab === "haidoi" ? "active" : ""}
          onClick={() => setActiveTab("haidoi")}
        >
          Hải đội
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "tau"}
          className={activeTab === "tau" ? "active" : ""}
          onClick={() => setActiveTab("tau")}
        >
          Tàu, Ngành
        </button>
      </div>

      <div className="module-tab-panel">
        {activeTab === "haidoi" ? <HaiDoi /> : <Tau />}
      </div>
    </div>
  );
}

export default QuanLyHaiDoiTau;
