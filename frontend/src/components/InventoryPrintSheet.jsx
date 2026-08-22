import { Fragment } from "react";

const equipmentGrades = [1, 2, 3, 4, 5];

const formatDateVN = (value) => {
  if (!value) return "-";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : String(value);
};

const formatNumber = (value) => String(Number(value || 0));

const toRoman = (value) => {
  const romanNumerals = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"]
  ];
  let remaining = value;
  let result = "";

  romanNumerals.forEach(([number, numeral]) => {
    while (remaining >= number) {
      result += numeral;
      remaining -= number;
    }
  });

  return result;
};

const getGroups = (rows) => {
  const groups = new Map();

  rows.forEach((row) => {
    const groupName = row.ten_nganh || "Trang bị kỹ thuật";

    if (!groups.has(groupName)) {
      groups.set(groupName, []);
    }

    groups.get(groupName).push(row);
  });

  return Array.from(groups, ([name, items]) => ({ name, items }));
};

const getScopeLabel = (rows) => {
  const branches = [...new Set(rows.map((row) => row.ten_nganh).filter(Boolean))];
  const ships = [...new Set(rows.map((row) => row.ten_tau).filter(Boolean))];
  const branchLabel = branches.length === 1
    ? `Ngành ${branches[0]}`
    : branches.length > 1
      ? "các ngành"
      : "đơn vị";
  const shipLabel = ships.length === 1 ? ships[0] : "";

  return shipLabel ? `${branchLabel} – ${shipLabel}` : branchLabel;
};

function InventoryPrintSheet({ session, rows, className = "" }) {
  const groups = getGroups(rows);

  return (
    <div className={`inventory-document-sheet ${className}`.trim()}>
      <div className="inventory-form-code">Mẫu số 01/TB-N1</div>
      <h2>BIÊN BẢN KIỂM KÊ TRANG BỊ KỸ THUẬT</h2>
      <p className="inventory-print-usage">
        (Dùng cho cấp trung đội, ban, tàu, xưởng, Hải đội bộ)
      </p>
      <p>
        Đã kiểm kê trang bị kỹ thuật của {getScopeLabel(rows)} từ 0 giờ ngày{" "}
        {formatDateVN(session.tu_ngay)} đến 0 giờ ngày {formatDateVN(session.den_ngay)}
      </p>
      <p>Kết quả kiểm kê như sau:</p>

      <table className="inventory-document-table">
        <thead>
          <tr>
            <th rowSpan="2">Mã số</th>
            <th rowSpan="2">Tên ký hiệu trang bị kỹ thuật</th>
            <th rowSpan="2">ĐVT</th>
            <th rowSpan="2">Số lượng theo sổ sách</th>
            <th colSpan="6">Số lượng kiểm tra thực tế</th>
            <th colSpan="2">So sánh</th>
            <th rowSpan="2">Thuyết minh</th>
          </tr>
          <tr>
            <th>Tổng số</th>
            {equipmentGrades.map((grade) => (
              <th key={grade}>Cấp {grade}</th>
            ))}
            <th>Thừa</th>
            <th>Thiếu</th>
          </tr>
          <tr className="inventory-document-column-numbers">
            {Array.from({ length: 13 }, (_, index) => (
              <th key={index + 1}>{index + 1}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((group, groupIndex) => (
            <Fragment key={group.name}>
              <tr className="inventory-document-group-row">
                <td>{toRoman(groupIndex + 1)}</td>
                <td>{group.name}</td>
                <td colSpan="11" />
              </tr>
              {group.items.map((row) => {
                const actual = Number(row.so_luong_thuc_te || 0);
                const book = Number(row.so_luong_so_sach || 0);
                const surplus = row.thua ?? Math.max(0, actual - book);
                const shortage = row.thieu ?? Math.max(0, book - actual);

                return (
                  <tr key={row.chi_tiet_kiem_ke_id || row.trang_bi_id}>
                    <td>{row.ma_so || row.ma_trang_bi || "-"}</td>
                    <td>{row.ten_trang_bi || "-"}</td>
                    <td>{row.don_vi_tinh || "-"}</td>
                    <td>{formatNumber(book)}</td>
                    <td>{formatNumber(actual)}</td>
                    {equipmentGrades.map((grade) => (
                      <td key={grade}>
                        {Number(row.cap_trang_bi) === grade
                          ? formatNumber(actual)
                          : ""}
                      </td>
                    ))}
                    <td>{formatNumber(surplus)}</td>
                    <td>{formatNumber(shortage)}</td>
                    <td>{row.thuyet_minh || ""}</td>
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default InventoryPrintSheet;
