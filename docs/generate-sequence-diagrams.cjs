const fs = require("fs");
const path = require("path");

const outputDirectory = path.resolve(__dirname, "..");

const diagrams = [
  {
    file: "hinh-2.10-sequence-dang-nhap",
    title: "HÌNH 2.10. BIỂU ĐỒ TUẦN TỰ – ĐĂNG NHẬP HỆ THỐNG",
    subtitle: "Xác thực tài khoản, xác định vai trò, phạm vi dữ liệu và khởi tạo phiên làm việc",
    participants: [
      ["user", "Người dùng", "Actor"],
      ["ui", "Giao diện đăng nhập", "Boundary"],
      ["api", "Dịch vụ xác thực", "Control"],
      ["db", "Cơ sở dữ liệu", "Entity"],
      ["scope", "Phân quyền và phạm vi", "Control"],
      ["log", "Nhật ký hệ thống", "Entity"]
    ],
    groups: [
      {
        title: "Luồng chính – tiếp nhận thông tin đăng nhập",
        tone: "blue",
        messages: [
          ["user", "ui", "Truy cập trang đăng nhập"],
          ["ui", "user", "Hiển thị biểu mẫu đăng nhập", "return"],
          ["user", "ui", "Nhập tên đăng nhập, mật khẩu"],
          ["ui", "api", "Gửi yêu cầu đăng nhập"],
          ["api", "api", "Kiểm tra dữ liệu bắt buộc", "self"],
          ["api", "db", "Tra cứu tài khoản và vai trò"],
          ["db", "api", "Trả thông tin tài khoản", "return"]
        ]
      },
      {
        title: "Xác thực thành công",
        tone: "green",
        messages: [
          ["api", "api", "Đối chiếu mật khẩu, trạng thái", "self"],
          ["api", "scope", "Xác định vai trò và phạm vi"],
          ["scope", "db", "Đọc đơn vị và phân công"],
          ["db", "scope", "Trả phạm vi được phép", "return"],
          ["scope", "api", "Trả tập quyền truy cập", "return"],
          ["api", "log", "Ghi nhận đăng nhập thành công"],
          ["log", "db", "Lưu nhật ký đăng nhập"],
          ["api", "ui", "Trả phiên đăng nhập và hồ sơ", "return"],
          ["ui", "user", "Chuyển đến Dashboard theo vai trò", "return"]
        ]
      },
      {
        title: "alt – thông tin không hợp lệ hoặc tài khoản bị khóa",
        tone: "red",
        messages: [
          ["api", "log", "Ghi nhận lần đăng nhập thất bại"],
          ["log", "db", "Cập nhật nhật ký, số lần sai"],
          ["api", "ui", "Trả thông báo lỗi, không tạo phiên", "return"],
          ["ui", "user", "Hiển thị yêu cầu kiểm tra lại", "return"]
        ]
      }
    ],
    footer: "Kết quả thành công: người dùng nhận phiên làm việc và chỉ truy cập dữ liệu đúng vai trò, phạm vi."
  },
  {
    file: "hinh-2.11-sequence-thong-so-khoi-may-mo-may",
    title: "HÌNH 2.11. BIỂU ĐỒ TUẦN TỰ – THÔNG SỐ, KHỐI MÁY VÀ MỞ MÁY",
    subtitle: "Đăng ký khối máy, cấu hình thông số kỹ – chiến thuật, ghi kết quả đo và nhật ký vận hành",
    participants: [
      ["staff", "Trưởng ngành / NVKT", "Actor"],
      ["ui", "Giao diện trang bị", "Boundary"],
      ["api", "Dịch vụ kỹ thuật", "Control"],
      ["access", "Kiểm tra phân công", "Control"],
      ["db", "Cơ sở dữ liệu", "Entity"],
      ["history", "Lịch sử kỹ thuật", "Entity"]
    ],
    groups: [
      {
        title: "Chọn trang bị và đăng ký khối máy",
        tone: "blue",
        messages: [
          ["staff", "ui", "Mở hồ sơ trang bị"],
          ["ui", "api", "Yêu cầu danh sách theo phạm vi"],
          ["api", "access", "Kiểm tra quyền trên trang bị"],
          ["access", "db", "Đọc phân công đang hiệu lực"],
          ["db", "access", "Trả kết quả phân công", "return"],
          ["access", "api", "Cho phép truy cập", "return"],
          ["api", "ui", "Trả hồ sơ và các khối máy", "return"],
          ["staff", "ui", "Nhập thông tin khối máy"],
          ["ui", "api", "Gửi yêu cầu lưu khối máy"],
          ["api", "db", "Tạo hoặc cập nhật khối máy"],
          ["db", "api", "Xác nhận đã lưu", "return"]
        ]
      },
      {
        title: "Quản lý thông số kỹ – chiến thuật và kết quả đo",
        tone: "green",
        messages: [
          ["staff", "ui", "Khai báo tham số kỹ thuật"],
          ["ui", "api", "Gửi tên, đơn vị, giới hạn chuẩn"],
          ["api", "db", "Lưu cấu hình thông số"],
          ["staff", "ui", "Nhập ngày đo và giá trị thực tế"],
          ["ui", "api", "Gửi kết quả đo"],
          ["api", "api", "Kiểm tra kiểu dữ liệu, giới hạn", "self"],
          ["api", "db", "Lưu lần đo thông số"],
          ["api", "history", "Ghi lịch sử thay đổi kỹ thuật"],
          ["api", "ui", "Trả kết quả và cảnh báo", "return"]
        ]
      },
      {
        title: "Đăng ký nhật ký mở máy",
        tone: "purple",
        messages: [
          ["staff", "ui", "Chọn khối máy và mở nhật ký"],
          ["ui", "api", "Tải lịch sử mở máy"],
          ["api", "db", "Tra cứu nhật ký theo khối máy"],
          ["db", "api", "Trả danh sách nhật ký", "return"],
          ["staff", "ui", "Nhập lý do, chế độ, số giờ"],
          ["staff", "ui", "Nhập tình trạng và hỏng hóc"],
          ["ui", "api", "Gửi nhật ký mở máy"],
          ["api", "db", "Lưu nhật ký vận hành"],
          ["api", "history", "Cập nhật lịch sử trang bị"],
          ["api", "ui", "Thông báo lưu thành công", "return"]
        ]
      }
    ],
    footer: "Mọi thao tác cập nhật chỉ được thực hiện đối với trang bị thuộc phạm vi người dùng được phân công."
  },
  {
    file: "hinh-2.12-sequence-ke-hoach-ky-thuat",
    title: "HÌNH 2.12. BIỂU ĐỒ TUẦN TỰ – KẾ HOẠCH KỸ THUẬT",
    subtitle: "Lập dự thảo, trình Lữ đoàn trưởng, phê duyệt, ban hành và khai thác theo phạm vi",
    participants: [
      ["admin", "Quản trị viên", "Actor"],
      ["ui", "Giao diện kế hoạch", "Boundary"],
      ["api", "Dịch vụ kế hoạch", "Control"],
      ["db", "Cơ sở dữ liệu", "Entity"],
      ["commander", "Lữ đoàn trưởng", "Actor"],
      ["notify", "Dịch vụ thông báo", "Control"],
      ["unit", "Người dùng đơn vị", "Actor"]
    ],
    groups: [
      {
        title: "Lập và hoàn thiện dự thảo",
        tone: "blue",
        messages: [
          ["admin", "ui", "Chọn Lập kế hoạch"],
          ["ui", "api", "Gửi thông tin kế hoạch"],
          ["api", "api", "Kiểm tra tên, loại, thời gian", "self"],
          ["api", "db", "Lưu kế hoạch trạng thái Soạn thảo"],
          ["db", "api", "Trả mã kế hoạch", "return"],
          ["admin", "ui", "Bổ sung danh sách công việc"],
          ["ui", "api", "Gửi công việc, đơn vị, phụ trách"],
          ["api", "db", "Lưu chi tiết kế hoạch"],
          ["api", "ui", "Hiển thị dự thảo hoàn chỉnh", "return"]
        ]
      },
      {
        title: "Trình duyệt và phê duyệt",
        tone: "green",
        messages: [
          ["admin", "ui", "Chọn Trình duyệt"],
          ["ui", "api", "Yêu cầu chuyển Chờ phê duyệt"],
          ["api", "db", "Cập nhật trạng thái kế hoạch"],
          ["api", "notify", "Tạo thông báo chờ duyệt"],
          ["notify", "commander", "Thông báo kế hoạch mới"],
          ["commander", "ui", "Mở và xem chi tiết kế hoạch"],
          ["ui", "api", "Yêu cầu dữ liệu kế hoạch"],
          ["api", "db", "Đọc kế hoạch và công việc"],
          ["db", "api", "Trả nội dung chi tiết", "return"],
          ["api", "ui", "Hiển thị nội dung xem xét", "return"],
          ["commander", "ui", "Chọn Phê duyệt"],
          ["ui", "api", "Gửi người phê duyệt"],
          ["api", "db", "Lưu trạng thái Đã phê duyệt"],
          ["api", "notify", "Thông báo kết quả phê duyệt"]
        ]
      },
      {
        title: "Ban hành và khai thác",
        tone: "purple",
        messages: [
          ["notify", "admin", "Kế hoạch đã được duyệt"],
          ["admin", "ui", "Chọn Ban hành"],
          ["ui", "api", "Yêu cầu ban hành kế hoạch"],
          ["api", "db", "Cập nhật Đã ban hành, thời điểm"],
          ["api", "notify", "Gửi thông báo xuống đơn vị"],
          ["notify", "unit", "Thông báo kế hoạch đã ban hành"],
          ["unit", "ui", "Tra cứu kế hoạch"],
          ["ui", "api", "Yêu cầu danh sách theo phạm vi"],
          ["api", "db", "Đọc kế hoạch và công việc"],
          ["db", "api", "Trả dữ liệu được phép", "return"],
          ["api", "ui", "Hiển thị kế hoạch chỉ đọc", "return"]
        ]
      },
      {
        title: "alt – Lữ đoàn trưởng từ chối",
        tone: "red",
        messages: [
          ["commander", "ui", "Chọn Từ chối kế hoạch"],
          ["ui", "api", "Yêu cầu chuyển trạng thái Từ chối"],
          ["api", "db", "Cập nhật trạng thái Từ chối"],
          ["api", "notify", "Thông báo cho Quản trị viên"],
          ["notify", "admin", "Yêu cầu sửa và trình lại"]
        ]
      }
    ],
    footer: "Luồng trạng thái: Soạn thảo → Chờ phê duyệt → Đã phê duyệt → Đã ban hành; nhánh thay thế chuyển sang Từ chối."
  },
  {
    file: "hinh-2.13-sequence-bqdp-ksdk",
    title: "HÌNH 2.13. BIỂU ĐỒ TUẦN TỰ – BẢO QUẢN DỰ PHÒNG, KIỂM SỬA ĐỊNH KỲ",
    subtitle: "Lập kế hoạch ngành, phê duyệt hai cấp, thực hiện và ghi nhận kết quả",
    width: 2200,
    participants: [
      ["chief", "Trưởng ngành", "Actor"],
      ["ui", "Giao diện BQĐP–KSĐK", "Boundary"],
      ["api", "Dịch vụ BQĐP–KSĐK", "Control"],
      ["db", "Cơ sở dữ liệu", "Entity"],
      ["captain", "Thuyền trưởng", "Actor"],
      ["fleet", "Hải đội", "Actor"],
      ["staff", "Nhân viên kỹ thuật", "Actor"]
    ],
    groups: [
      {
        title: "Trưởng ngành lập kế hoạch từ phiếu công nghệ",
        tone: "blue",
        messages: [
          ["chief", "ui", "Tạo kế hoạch ngành"],
          ["ui", "api", "Gửi đợt, chu kỳ, thời gian"],
          ["api", "db", "Lưu kế hoạch trạng thái Nháp"],
          ["chief", "ui", "Chọn trang bị và phiếu công nghệ"],
          ["ui", "api", "Yêu cầu phiếu theo trang bị, chu kỳ"],
          ["api", "db", "Đọc phiếu và các dòng công việc"],
          ["db", "api", "Trả nội dung phiếu", "return"],
          ["api", "ui", "Hiển thị các dòng có thể chọn", "return"],
          ["chief", "ui", "Chọn công việc đưa vào kế hoạch"],
          ["ui", "api", "Gửi chi tiết công việc"],
          ["api", "db", "Lưu chi tiết theo trang bị"]
        ]
      },
      {
        title: "Thuyền trưởng xem xét và tổng hợp theo tàu",
        tone: "green",
        messages: [
          ["chief", "ui", "Chọn Gửi Thuyền trưởng"],
          ["ui", "api", "Yêu cầu chuyển trạng thái"],
          ["api", "db", "Lưu Đã gửi Thuyền trưởng"],
          ["api", "captain", "Thông báo kế hoạch ngành mới"],
          ["captain", "ui", "Mở và xem kế hoạch ngành"],
          ["ui", "api", "Tải kế hoạch và chi tiết"],
          ["api", "db", "Đọc dữ liệu theo tàu"],
          ["captain", "ui", "Chọn Phê duyệt kế hoạch ngành"],
          ["ui", "api", "Gửi quyết định phê duyệt"],
          ["api", "db", "Lưu Thuyền trưởng đã duyệt"],
          ["captain", "ui", "Chọn Tổng hợp gửi Hải đội"],
          ["ui", "api", "Gửi nhóm tàu, đợt, chu kỳ"],
          ["api", "db", "Tạo bản tổng hợp, liên kết ngành"],
          ["api", "fleet", "Thông báo bản tổng hợp mới"]
        ]
      },
      {
        title: "Hải đội phê duyệt và đơn vị thực hiện",
        tone: "purple",
        messages: [
          ["fleet", "ui", "Mở bản tổng hợp của tàu"],
          ["ui", "api", "Yêu cầu nội dung tổng hợp"],
          ["api", "db", "Đọc các kế hoạch ngành liên quan"],
          ["db", "api", "Trả bản tổng hợp", "return"],
          ["fleet", "ui", "Chọn Phê duyệt"],
          ["ui", "api", "Gửi người phê duyệt"],
          ["api", "db", "Duyệt tổng hợp và kế hoạch con"],
          ["api", "staff", "Thông báo kế hoạch được thực hiện"],
          ["staff", "ui", "Mở công việc theo trang bị"],
          ["ui", "api", "Tải công việc đã phê duyệt"],
          ["api", "db", "Đọc dữ liệu theo phân công"],
          ["staff", "ui", "Nhập nhân lực, thời gian, kết quả"],
          ["ui", "api", "Gửi kết quả thực hiện"],
          ["api", "api", "Kiểm tra trạng thái và quyền", "self"],
          ["api", "db", "Lưu kết quả theo dòng công việc"],
          ["api", "ui", "Thông báo cập nhật thành công", "return"]
        ]
      },
      {
        title: "alt – từ chối tại cấp Thuyền trưởng hoặc Hải đội",
        tone: "red",
        messages: [
          ["captain", "ui", "Từ chối kế hoạch ngành"],
          ["ui", "api", "Gửi quyết định từ chối"],
          ["api", "db", "Chuyển kế hoạch sang Từ chối"],
          ["api", "chief", "Thông báo kế hoạch bị từ chối"],
          ["fleet", "ui", "Từ chối bản tổng hợp"],
          ["ui", "api", "Gửi quyết định từ chối tổng hợp"],
          ["api", "db", "Từ chối tổng hợp và kế hoạch con"],
          ["api", "captain", "Thông báo kết quả từ chối"]
        ]
      }
    ],
    footer: "Trạng thái chính: Nháp → Đã gửi Thuyền trưởng → Thuyền trưởng đã duyệt → Đã gửi Hải đội → Đã phê duyệt."
  },
  {
    file: "hinh-2.14-sequence-lap-phieu-cong-nghe-bqdp-ksdk",
    title: "HÌNH 2.14. BIỂU ĐỒ TUẦN TỰ – LẬP PHIẾU CÔNG NGHỆ BQĐP–KSĐK",
    subtitle: "Tạo phiếu theo trang bị và chu kỳ, quản lý nhóm, dòng công việc và cung cấp mẫu cho kế hoạch",
    participants: [
      ["manager", "Trưởng ngành / Admin", "Actor"],
      ["ui", "Giao diện phiếu", "Boundary"],
      ["api", "Dịch vụ phiếu công nghệ", "Control"],
      ["db", "Cơ sở dữ liệu", "Entity"],
      ["plan", "Lập kế hoạch BQĐP–KSĐK", "Control"]
    ],
    groups: [
      {
        title: "Tạo thông tin chung của phiếu",
        tone: "blue",
        messages: [
          ["manager", "ui", "Mở chức năng Phiếu công nghệ"],
          ["ui", "api", "Yêu cầu danh sách trang bị, phiếu"],
          ["api", "db", "Đọc trang bị theo phạm vi"],
          ["db", "api", "Trả phiếu Tuần, Tháng, Quý", "return"],
          ["api", "ui", "Hiển thị chu kỳ còn thiếu", "return"],
          ["manager", "ui", "Chọn Thêm phiếu"],
          ["manager", "ui", "Nhập trang bị, chu kỳ, số phiếu"],
          ["ui", "api", "Gửi yêu cầu tạo phiếu"],
          ["api", "api", "Kiểm tra dữ liệu bắt buộc", "self"],
          ["api", "db", "Kiểm tra trùng trang bị và chu kỳ"],
          ["db", "api", "Xác nhận chưa tồn tại", "return"],
          ["api", "db", "Lưu thông tin chung của phiếu"],
          ["db", "api", "Trả mã phiếu", "return"]
        ]
      },
      {
        title: "Bổ sung nhóm và dòng công việc chi tiết",
        tone: "green",
        messages: [
          ["api", "ui", "Hiển thị phiếu vừa tạo", "return"],
          ["manager", "ui", "Thêm tiêu đề nhóm công việc"],
          ["ui", "api", "Gửi loại dòng và tên nhóm"],
          ["api", "db", "Lưu dòng nhóm"],
          ["manager", "ui", "Thêm dòng công việc chi tiết"],
          ["manager", "ui", "Nhập nội dung, phương pháp"],
          ["manager", "ui", "Nhập nhân lực, thời gian"],
          ["manager", "ui", "Nhập dụng cụ, vật tư, TCKT"],
          ["ui", "api", "Gửi dữ liệu dòng phiếu"],
          ["api", "api", "Kiểm tra số thứ tự và nội dung", "self"],
          ["api", "db", "Lưu dòng chi tiết"],
          ["db", "api", "Xác nhận đã lưu", "return"],
          ["api", "ui", "Hiển thị phiếu theo thứ tự", "return"]
        ]
      },
      {
        title: "Sử dụng phiếu khi lập kế hoạch",
        tone: "purple",
        messages: [
          ["plan", "api", "Yêu cầu phiếu theo trang bị, chu kỳ"],
          ["api", "db", "Đọc phiếu và dòng chi tiết"],
          ["db", "api", "Trả nội dung mẫu", "return"],
          ["api", "plan", "Cung cấp các dòng có thể chọn", "return"],
          ["plan", "db", "Sao chép dòng vào kế hoạch"]
        ]
      },
      {
        title: "alt – phiếu trùng hoặc thao tác sửa, xóa",
        tone: "red",
        messages: [
          ["db", "api", "Báo đã có phiếu cùng chu kỳ", "return"],
          ["api", "ui", "Từ chối tạo phiếu trùng", "return"],
          ["manager", "ui", "Chọn sửa hoặc xóa phiếu"],
          ["ui", "api", "Gửi yêu cầu quản lý phiếu"],
          ["api", "db", "Cập nhật hoặc xóa dữ liệu liên quan"],
          ["api", "ui", "Thông báo kết quả thao tác", "return"]
        ]
      }
    ],
    footer: "Mỗi trang bị chỉ có một phiếu cho mỗi chu kỳ; sửa mẫu không tự động thay đổi các kế hoạch đã sao chép trước đó."
  },
  {
    file: "hinh-2.15-sequence-kiem-ke-trang-bi",
    title: "HÌNH 2.15. BIỂU ĐỒ TUẦN TỰ – KIỂM KÊ TRANG BỊ",
    subtitle: "Ban hành đợt, nhập số liệu theo phân công, tổng hợp 4 cấp và Admin chốt",
    width: 2400,
    participants: [
      ["admin", "Quản trị viên", "Actor"],
      ["system", "Hệ thống kiểm kê", "Control"],
      ["db", "Cơ sở dữ liệu", "Entity"],
      ["staff", "Nhân viên kỹ thuật", "Actor"],
      ["chief", "Trưởng ngành", "Actor"],
      ["captain", "Thuyền trưởng", "Actor"],
      ["fleet", "Hải đội", "Actor"],
      ["commander", "Lữ đoàn trưởng", "Actor"]
    ],
    groups: [
      {
        title: "Quản trị viên tạo và ban hành đợt",
        tone: "blue",
        messages: [
          ["admin", "system", "Tạo đợt kiểm kê"],
          ["system", "system", "Kiểm tra mã đợt, thời gian", "self"],
          ["system", "db", "Lưu đợt trạng thái Nháp"],
          ["db", "system", "Trả mã đợt", "return"],
          ["system", "admin", "Hiển thị đợt nháp", "return"],
          ["admin", "system", "Ban hành xuống đơn vị"],
          ["system", "db", "Đọc phân công đang hiệu lực"],
          ["db", "system", "Trả trang bị và người phụ trách", "return"],
          ["system", "db", "Chốt KiemKePhanCong của đợt"],
          ["system", "db", "Chuyển trạng thái Đang kiểm kê"],
          ["system", "staff", "Thông báo đợt kiểm kê mới"]
        ]
      },
      {
        title: "Nhân viên kỹ thuật nhập và gửi kết quả",
        tone: "green",
        messages: [
          ["staff", "system", "Mở đợt kiểm kê"],
          ["system", "db", "Đọc trang bị được phân công"],
          ["db", "system", "Trả danh sách trang bị", "return"],
          ["system", "staff", "Hiển thị biểu nhập số liệu", "return"],
          ["staff", "system", "Nhập sổ sách, thực tế, C1–C5"],
          ["staff", "system", "Nhập đơn vị tính và thuyết minh"],
          ["system", "system", "Kiểm tra số nguyên không âm", "self"],
          ["system", "db", "Lưu hoặc cập nhật ChiTietKiemKe"],
          ["system", "system", "Tính thừa, thiếu tự động", "self"],
          ["staff", "system", "Gửi kết quả lên ngành"],
          ["system", "system", "Kiểm tra đủ trang bị, cân C1–C5", "self"],
          ["system", "db", "Ghi nhận cấp Kỹ thuật viên đã gửi"],
          ["system", "chief", "Thông báo kết quả chờ tổng hợp"]
        ]
      },
      {
        title: "Tổng hợp tuần tự qua Ngành, Tàu và Hải đội",
        tone: "purple",
        messages: [
          ["chief", "system", "Xem tiến độ Kỹ thuật viên"],
          ["system", "db", "Kiểm tra đủ báo cáo trong ngành"],
          ["db", "system", "Trả số đã gửi / tổng số", "return"],
          ["chief", "system", "Tổng hợp và gửi lên tàu"],
          ["system", "db", "Ghi nhận cấp Ngành đã gửi"],
          ["system", "captain", "Thông báo ngành đã hoàn thành"],
          ["captain", "system", "Tổng hợp và gửi Hải đội"],
          ["system", "db", "Kiểm tra đủ ngành, ghi cấp Tàu"],
          ["system", "fleet", "Thông báo tàu đã hoàn thành"],
          ["fleet", "system", "Tổng hợp và gửi Admin"],
          ["system", "db", "Kiểm tra đủ tàu, ghi cấp Hải đội"],
          ["system", "admin", "Thông báo Hải đội đã gửi"]
        ]
      },
      {
        title: "Admin chốt và khai thác số liệu",
        tone: "orange",
        messages: [
          ["admin", "system", "Chọn Chốt đợt kiểm kê"],
          ["system", "db", "Kiểm tra đủ báo cáo Hải đội"],
          ["db", "system", "Xác nhận hoàn thành toàn bộ", "return"],
          ["system", "db", "Lưu Đã chốt, người và thời điểm"],
          ["system", "staff", "Thông báo đợt đã chốt"],
          ["system", "chief", "Thông báo đợt đã chốt"],
          ["system", "captain", "Thông báo đợt đã chốt"],
          ["system", "fleet", "Thông báo đợt đã chốt"],
          ["commander", "system", "Tra cứu báo cáo kiểm kê"],
          ["system", "db", "Đọc số liệu đã chốt theo phạm vi"],
          ["db", "system", "Trả dữ liệu báo cáo", "return"],
          ["system", "commander", "Hiển thị hoặc xuất biểu mẫu", "return"]
        ]
      },
      {
        title: "alt – chưa đủ báo cáo hoặc số liệu chưa cân",
        tone: "red",
        messages: [
          ["system", "staff", "Không cho gửi khi tổng C1–C5 lệch", "return"],
          ["system", "chief", "Chờ đủ Kỹ thuật viên", "return"],
          ["system", "captain", "Chờ đủ báo cáo ngành", "return"],
          ["system", "fleet", "Chờ đủ báo cáo tàu", "return"],
          ["system", "admin", "Không chốt khi thiếu báo cáo Hải đội", "return"]
        ]
      }
    ],
    footer: "Trạng thái đợt: Nháp → Đang kiểm kê → Đã chốt; mỗi cấp chỉ gửi một lần sau khi nhận đủ kết quả cấp dưới."
  }
];

const toneStyles = {
  blue: ["#ffffff", "#75a9d5", "#2e658f"],
  green: ["#ffffff", "#83b969", "#447d2c"],
  purple: ["#ffffff", "#7e9fd2", "#426aa6"],
  orange: ["#ffffff", "#e2a52e", "#9d6800"],
  red: ["#ffffff", "#dc7770", "#9c3c36"]
};

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapText(value, maxLength) {
  const words = String(value).split(/\s+/);
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxLength || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function textBlock(lines, x, y, className, anchor = "middle", lineHeight = 17) {
  return `<text x="${x}" y="${y}" class="${className}" text-anchor="${anchor}">${lines
    .map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`)
    .join("")}</text>`;
}

function renderDiagram(diagram) {
  const width = diagram.width || Math.max(1800, 420 + diagram.participants.length * 225);
  const marginX = 220;
  const boxWidth = Math.min(205, (width - marginX * 2) / diagram.participants.length - 26);
  const firstX = marginX + boxWidth / 2;
  const lastX = width - marginX - boxWidth / 2;
  const spacing = diagram.participants.length === 1
    ? 0
    : (lastX - firstX) / (diagram.participants.length - 1);
  const participantMap = Object.fromEntries(
    diagram.participants.map((participant, index) => [
      participant[0],
      { participant, x: firstX + index * spacing }
    ])
  );

  let cursorY = 255;
  const renderedGroups = [];
  for (const group of diagram.groups) {
    const groupTop = cursorY;
    const messageLayouts = [];
    cursorY += 42;

    for (const message of group.messages) {
      const [from, to, label, type = "call"] = message;
      const fromX = participantMap[from].x;
      const toX = participantMap[to].x;
      const available = Math.max(22, Math.floor(Math.abs(toX - fromX) / 8));
      const maxLength = from === to ? 30 : Math.min(42, available);
      const lines = wrapText(label, maxLength);
      const height = 55 + Math.max(0, lines.length - 2) * 16;
      messageLayouts.push({ from, to, label, type, lines, y: cursorY + 30, height });
      cursorY += height;
    }

    cursorY += 18;
    renderedGroups.push({ group, top: groupTop, bottom: cursorY, messages: messageLayouts });
    cursorY += 22;
  }

  const bottomBoxY = cursorY + 12;
  const footerY = bottomBoxY + 105;
  const height = footerY + 55;
  const lifelineBottom = bottomBoxY;

  const output = [];
  output.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`);
  output.push(`<title id="title">${escapeXml(diagram.title)}</title>`);
  output.push(`<desc id="desc">${escapeXml(diagram.subtitle)}</desc>`);
  output.push(`<defs>
    <marker id="arrow" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M1 1 L10 6 L1 11 Z" fill="#111" stroke="#111" stroke-width="1.2"/></marker>
    <style>
      text { font-family: Arial, "Segoe UI", sans-serif; }
      .title { font-size: 27px; font-weight: 700; fill: #111; }
      .subtitle { font-size: 14px; font-style: italic; fill: #555; }
      .participant { fill: #fff; stroke: #111; stroke-width: 1.8; }
      .participant-name { font-size: 16px; font-weight: 400; fill: #111; }
      .lifeline { stroke: #111; stroke-width: 1.5; stroke-dasharray: 5 5; }
      .actor-line { fill: none; stroke: #111; stroke-width: 2; stroke-linecap: round; }
      .activation { fill: #fff; stroke: #111; stroke-width: 1.6; }
      .message { fill: none; stroke: #111; stroke-width: 1.7; marker-end: url(#arrow); }
      .message.return { stroke-dasharray: 10 8; }
      .message.notify { stroke: #111; stroke-dasharray: 10 8; }
      .self-message { fill: none; stroke: #111; stroke-width: 1.7; marker-end: url(#arrow); }
      .message-label { font-size: 15px; font-weight: 400; fill: #111; }
      .group-title { font-size: 15px; font-weight: 400; }
      .footer { font-size: 13px; font-style: italic; fill: #555; }
    </style>
  </defs>`);
  output.push(`<rect width="${width}" height="${height}" fill="#fff"/>`);
  output.push(textBlock([diagram.title], width / 2, 42, "title"));
  output.push(textBlock([diagram.subtitle], width / 2, 69, "subtitle"));
  output.push(`<rect x="45" y="82" width="${width - 90}" height="${height - 126}" fill="#fff" stroke="none"/>`);

  for (const { participant, x } of Object.values(participantMap)) {
    const nameLines = wrapText(participant[1], 21);
    if (participant[2] === "Actor") {
      output.push(`<circle class="actor-line" cx="${x}" cy="112" r="11"/>`);
      output.push(`<line class="actor-line" x1="${x}" y1="123" x2="${x}" y2="154"/>`);
      output.push(`<line class="actor-line" x1="${x - 17}" y1="136" x2="${x + 17}" y2="136"/>`);
      output.push(`<line class="actor-line" x1="${x}" y1="154" x2="${x - 17}" y2="176"/>`);
      output.push(`<line class="actor-line" x1="${x}" y1="154" x2="${x + 17}" y2="176"/>`);
      output.push(textBlock(nameLines, x, 198, "participant-name", "middle", 18));
    } else {
      output.push(`<rect class="participant" x="${x - boxWidth / 2}" y="105" width="${boxWidth}" height="70"/>`);
      output.push(textBlock(nameLines, x, 133, "participant-name", "middle", 18));
    }
  }

  for (const rendered of renderedGroups) {
    const [fill, stroke, titleColor] = toneStyles[rendered.group.tone] || toneStyles.blue;
    const frameX = 55;
    const frameWidth = width - 110;
    const titleWidth = Math.min(width - 250, Math.max(210, rendered.group.title.length * 8.4));
    output.push(`<rect x="${frameX}" y="${rendered.top}" width="${frameWidth}" height="${rendered.bottom - rendered.top}" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>`);
    output.push(`<path d="M${frameX} ${rendered.top} H${frameX + titleWidth} V${rendered.top + 23} L${frameX + titleWidth - 17} ${rendered.top + 42} H${frameX} Z" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>`);
    output.push(`<text x="${frameX + 14}" y="${rendered.top + 26}" class="group-title" fill="${titleColor}">${escapeXml(rendered.group.title)}</text>`);
  }

  for (const { x } of Object.values(participantMap)) {
    output.push(`<line class="lifeline" x1="${x}" y1="178" x2="${x}" y2="${lifelineBottom}"/>`);
  }

  for (const rendered of renderedGroups) {
    for (const message of rendered.messages) {
      const fromX = participantMap[message.from].x;
      const toX = participantMap[message.to].x;
      const y = message.y;

      if (message.from === message.to || message.type === "self") {
        output.push(`<rect class="activation" x="${fromX - 8}" y="${y - 17}" width="16" height="52"/>`);
        output.push(`<path class="self-message" d="M${fromX} ${y} h62 v28 h-62"/>`);
        const labelX = fromX + 74;
        const labelY = y - 12;
        output.push(textBlock(message.lines, labelX, labelY, "message-label", "start", 16));
      } else {
        const direction = toX > fromX ? 1 : -1;
        const startX = fromX + direction * 7;
        const endX = toX - direction * 7;
        const className = message.type === "return" ? "message return" : message.type === "notify" ? "message notify" : "message";
        if (message.type !== "return") {
          output.push(`<rect class="activation" x="${toX - 8}" y="${y - 17}" width="16" height="45"/>`);
        }
        output.push(`<line class="${className}" x1="${startX}" y1="${y}" x2="${endX}" y2="${y}"/>`);
        const centerX = (fromX + toX) / 2;
        const longest = Math.max(...message.lines.map((line) => line.length));
        const labelWidth = Math.min(Math.abs(toX - fromX) - 16, Math.max(80, longest * 7.2 + 18));
        const labelHeight = message.lines.length * 16 + 8;
        output.push(`<rect x="${centerX - labelWidth / 2}" y="${y - labelHeight - 5}" width="${labelWidth}" height="${labelHeight}" rx="5" fill="#fff" fill-opacity="0.94"/>`);
        output.push(textBlock(message.lines, centerX, y - labelHeight + 8, "message-label", "middle", 16));
      }
    }
  }

  output.push(`<line x1="105" y1="${footerY - 28}" x2="${width - 105}" y2="${footerY - 28}" stroke="#d5e2ea" stroke-width="1.4"/>`);
  output.push(textBlock([diagram.footer], width / 2, footerY, "footer"));
  output.push(`</svg>`);
  return output.join("\n");
}

for (const diagram of diagrams) {
  const outputPath = path.join(outputDirectory, `${diagram.file}.svg`);
  fs.writeFileSync(outputPath, renderDiagram(diagram), "utf8");
  process.stdout.write(`${path.basename(outputPath)}\n`);
}
