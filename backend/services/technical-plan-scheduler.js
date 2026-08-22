const QUARTER_END_MONTHS = new Set([3, 6, 9, 12]);

const padNumber = (value) => String(value).padStart(2, "0");

const formatDate = (date) => {
  return [
    date.getUTCFullYear(),
    padNumber(date.getUTCMonth() + 1),
    padNumber(date.getUTCDate())
  ].join("-");
};

const addDays = (date, numberOfDays) => {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + numberOfDays);
  return result;
};

const getFirstMondayInMonth = (year, month) => {
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const daysUntilMonday = (8 - firstDay.getUTCDay()) % 7;
  return addDays(firstDay, daysUntilMonday);
};

const createDayColumns = (activeDays, value) => {
  const columns = {
    thu_2: "",
    thu_3: "",
    thu_4: "",
    thu_5: "",
    thu_6: "",
    thu_7: ""
  };

  activeDays.forEach((dayNumber) => {
    columns[`thu_${dayNumber}`] = value;
  });

  return columns;
};

const buildWeekSchedule = ({ year, month, weekNumber, monday }) => {
  const isThirdWeek = weekNumber === 3;
  const isQuarterWeek = isThirdWeek && QUARTER_END_MONTHS.has(month);
  const mode = isQuarterWeek ? "quý" : isThirdWeek ? "tháng" : "tuần";

  const configuration = {
    tuần: {
      type: "Kế hoạch tuần",
      dryingDays: [2, 3, 4, 5],
      technicalDays: [6],
      technicalContent: "Ngày KT tuần",
      dryingNote: "T2: 08h00-09h00; T3,4,5: 07h00-08h00"
    },
    tháng: {
      type: "Kế hoạch tháng",
      dryingDays: [2, 3, 4],
      technicalDays: [5, 6],
      technicalContent: "Ngày KT tháng",
      dryingNote: "T2: 08h00-09h00; T3,4: 07h00-08h00"
    },
    quý: {
      type: "Kế hoạch quý",
      dryingDays: [2, 3],
      technicalDays: [4, 5, 6],
      technicalContent: "Ngày KT quý",
      dryingNote: "T2: 08h00-09h00; T3: 07h00-08h00"
    }
  }[mode];

  const commonTaskFields = {
    ngay_thuc_hien: formatDate(monday),
    thanh_phan_tham_gia: "Khối Tàu",
    so_gio: "04",
    dia_diem: "Tại tàu",
    bien_phap_tien_hanh: "TT tổ chức thực hiện cho tàu"
  };

  return {
    weekNumber,
    mode,
    ten_ke_hoach: `Kế hoạch tuần ${weekNumber} tháng ${month}/${year}`,
    loai_ke_hoach: configuration.type,
    tu_ngay: formatDate(monday),
    den_ngay: formatDate(addDays(monday, 6)),
    ghi_chu: `Tự động tạo theo chế độ kỹ thuật ${mode}.`,
    tasks: [
      {
        ...commonTaskFields,
        noi_dung_cong_viec: "Thao tác, sấy VKTBKT buổi sáng",
        ...createDayColumns(configuration.dryingDays, "01"),
        ghi_chu: configuration.dryingNote
      },
      {
        ...commonTaskFields,
        noi_dung_cong_viec: configuration.technicalContent,
        ...createDayColumns(configuration.technicalDays, "08"),
        ghi_chu: ""
      }
    ]
  };
};

const buildNextWeekSchedule = (referenceDate = new Date()) => {
  const sourceDate =
    referenceDate instanceof Date ? referenceDate : new Date(referenceDate);

  if (Number.isNaN(sourceDate.getTime())) {
    throw new Error("Ngày tham chiếu không hợp lệ");
  }

  const currentDate = new Date(
    Date.UTC(
      sourceDate.getFullYear(),
      sourceDate.getMonth(),
      sourceDate.getDate()
    )
  );
  const currentDay = currentDate.getUTCDay();
  const daysUntilNextMonday =
    currentDay === 1 ? 7 : (8 - currentDay) % 7;
  const nextMonday = addDays(currentDate, daysUntilNextMonday);
  const year = nextMonday.getUTCFullYear();
  const month = nextMonday.getUTCMonth() + 1;
  const firstMonday = getFirstMondayInMonth(year, month);
  const weekNumber =
    Math.floor((nextMonday.getTime() - firstMonday.getTime()) / 604800000) + 1;

  return buildWeekSchedule({
    year,
    month,
    weekNumber,
    monday: nextMonday
  });
};

module.exports = {
  buildNextWeekSchedule
};
