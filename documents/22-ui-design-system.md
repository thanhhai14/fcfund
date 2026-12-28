# 22. FCFund UI 2.0 — Quy chuẩn thiết kế

**Trạng thái: đã duyệt định hướng.** Áp dụng cho màn hình mới và phần đang sửa, gồm trang nội bộ, công khai và PWA. Đây là tiêu chuẩn đích, không phải xác nhận mọi màn hình đã đạt. Khi khác [UI-FIX](task/UI-FIX.md) về bo góc, màu, điều hướng và Tổng quan, ưu tiên tài liệu này. Không tự thay đổi quyền, số liệu, dữ liệu công khai hay thuật toán.

## 1. Nhận diện và CSS
Giữ chất thể thao: hồng đậm chủ đạo, navy cho chữ, viền và bóng vuông nhẹ 2px của nút chính. Không phụ thuộc riêng màu để phân biệt trạng thái. Không đổi màu Tier, màu đội, biểu trưng CLB để khớp màu giao diện.

Pure CSS, ba lớp: giá trị gốc → biến theo vai trò → biến component. Ví dụ hồng đậm → --brand-primary-strong → nền hero. Chỉ khai báo màu thô ở lớp giá trị gốc, ngoại lệ màu do người dùng cấu hình. Ưu tiên tái sử dụng component; tách CSS theo nhóm khi đã có ảnh đối chiếu, không thêm tầng ghi đè cuối globals.css. Tách riêng quy tắc ảnh xuất và trình chiếu.

| Vai trò | Giá trị đích |
|---|---|
| Chính / đậm / hover / nền nhẹ | #C93365 / #AD315D / #962548 / #FFF0F5 |
| Navy trang trí / chữ / chữ phụ | #042F52 / #102E49 / #51647A |
| Nền trang / bề mặt / đường phân cách | #F7F8FA / #FFFFFF / #DCE3EB |
| Thành công / nguy hiểm / cảnh báo / thông tin | #18734B / #C52D48 / #925C0A / #176A9C |

Đo trên nền thực tế kể cả vùng sáng nhất của gradient: chữ thường ≥ 4,5:1, chữ lớn và dấu hiệu điều khiển cần nhận biết ≥ 3:1. Đường phân cách nhạt không thay thế viền cần thiết để nhận diện ô nhập. Focus bàn phím rõ, viền 2px cách 2px. Kiểm thử phóng to 200%, không khóa zoom.

## 2. Kích thước và nhịp điệu

| Thành phần | Desktop | Mobile/tablet ≤ 1024px |
|---|---:|---:|
| Tiêu đề trang / khu vực / thẻ | 26 / 18 / 16 | 22 / 17 / 15 |
| Số dư chính / chỉ số | 34 / 24 | 28 / 20 |
| Nội dung / tên thành viên đậm / nút | 14 | 14 |
| Dữ liệu bảng / phụ / nhãn nhỏ | 13 / 12 / 11 | 13 / 12 / 11 |
| Cỡ chữ ô nhập / chiều cao ô và nút | 14 / 40 | 16 / 44 |
| Vùng bấm icon | 36–40 | 44 |
| Lề trang / padding thẻ / khoảng giữa thẻ | 24 / 16 / 16 | 12–16 / 12 / 12 |

Đơn vị px; ưu tiên rem cho chữ. Khoảng cách 4, 8, 12, 16, 20, 24, 32. Không giảm chữ xuống 7–9px để nhét nội dung. Bo 4px cho nút, input, badge, avatar; 6px cho thẻ/menu; 10px cho dialog; 16px cho góc trên sheet; huy hiệu đội trưởng tròn. Tên dài được xuống dòng hoặc có cách xem đủ; số tiền căn phải, chữ số đều, giữ dấu và đơn vị.

## 3. Mẫu tương tác

- Nút chính, phụ, nguy hiểm, tối giản, icon: có tên truy cập và trạng thái thường, hover, nhấn, focus, disabled, pending. Không dịch bố cục khi đang lưu, chặn gửi lặp. Nút chỉ icon có nhãn theo hành động và đối tượng.
- Xóa khoản thu/giao dịch và đặt lại mật khẩu phải xác nhận đúng đối tượng, hậu quả, có hủy; giữ lý do bắt buộc của ACB. Không hiển thị mật khẩu cố định. Lỗi cạnh trường, không mất dữ liệu khi xác nhận bị hủy. Thành công ngắn dùng toast; lỗi quan trọng cần xác nhận.
- MoneyInput hiển thị dấu chấm hàng nghìn, bàn phím số; server và client cùng quy tắc. Phân biệt số dương, cho phép 0, để trống dùng mặc định. Số lượng và số lần phạt không phải tiền.
- SearchableMemberSelect: lọc không dấu, chọn theo ID, không coi chữ gõ là lựa chọn. Hỗ trợ mũi tên, Enter, Esc, nhãn combobox, thông báo khi giới hạn kết quả. Không hiển thị dữ liệu ngoài quyền.
- Popover cho chọn cột và menu nhỏ, dialog cho biểu mẫu, sheet cho bộ lọc mobile, hộp xác nhận cho hành động rủi ro. Chỉ nghe sự kiện khi đang mở; quản lý focus, Esc, khóa cuộn nền và trả focus đúng nơi. Không để bàn phím che nút lưu.
- Dùng CollectionToolbar. Desktop mặc định danh sách, mobile mặc định thẻ, tôn trọng lựa chọn người dùng, tránh nháy hai chế độ. Bảng rộng cuộn nội bộ. Giữ kỳ báo cáo dễ thấy, đồng bộ bộ lọc nội bộ/công khai, không thay đổi công thức.
- Thanh dưới tối đa 5 mục gồm Hộp thư và Thêm. Ưu tiên Tổng quan, Trận, Báo cáo cho thành viên; Tổng quan, Thu chi, Báo cáo cho thủ quỹ; Tổng quan, Trận, Giải đấu cho người tổ chức. Admin ưu tiên Tổng quan, Trận, Báo cáo. Lọc theo quyền thực tế trước khi hiển thị. Sidebar và drawer dùng cùng quy tắc.
- Tổng quan theo quyền: số dư đội hoặc cá nhân, không lặp thu/chi, không lộ số người nợ hay giao dịch ngoài quyền. Ưu tiên trận sắp tới, giao dịch và công nợ phù hợp. Ẩn giao diện không thay thế kiểm tra quyền phía máy chủ.
- Không tự mở rộng phạm vi xem avatar, không đổi thời lượng bốc thăm; hỗ trợ giảm chuyển động. Thống nhất tên CLB theo cấu hình và dùng tiếng Việt thay thuật ngữ nội bộ.

## 4. Bản đồ CSS từ giai đoạn 5

[globals.css](../src/app/globals.css) chỉ điều phối thứ tự import. Các file trong [src/styles](../src/styles) dùng selector CSS toàn cục có phạm vi theo chức năng, không phải CSS Modules sinh tên class. Không đổi thứ tự import khi chỉ sửa một màn hình.

**Không tạo file CSS trong `src/components/`.** Đặt CSS dùng chung hoặc theo nhóm chức năng trong `src/styles/` và import một lần từ `src/app/globals.css`, cạnh nhóm liên quan. Ví dụ: `match-calendar.css` ngay sau `matches.css`. CSS chỉ dùng cho một route có thể đặt cạnh trang trong `src/app/`.

| Khi sửa | File ưu tiên trong src/styles |
|---|---|
| Biến, nút, input, lớp nổi | tokens, base, forms, overlays |
| Khung trang, đăng nhập, PWA | shell, shell-responsive, dashboard, auth, pwa, navigation-feedback |
| Thẻ và bảng thành viên | members, member-list, identity-and-fields |
| Lịch, kết quả và chia đội | matches, match-calendar, teams, team-confirmation; team-draw riêng cho trình chiếu |
| Sổ quỹ, đối chiếu | finance, financial-cards |
| Báo cáo và công khai | reports, report-cards, public-report, public-lineup; report-export riêng cho ảnh |
| Cài đặt và thông báo | settings, accounts, inbox-and-payments |
| Toolbar và quy tắc giao nhau | collections, shared-controls, responsive, tabs-and-responsive |

CSS của Giải đấu giữ tại route tournaments và t/[token]. Kiểm tra cả List và Card, bảng nhiều tháng có cột cố định, cùng các breakpoint 1024/1025px nếu thay đổi quy tắc dùng chung. Khi tách tiếp, so sánh ảnh trước/sau trên cùng bộ dữ liệu và build Docker.

## 5. Các cổng nghiệm thu

1. Quyền hiển thị, xác nhận xóa/reset, kiểm tra chọn thành viên, tương phản, zoom.
2. Biến thiết kế, thang chữ, nút, ô nhập và tiền tệ.
3. Dialog, popover, toast, combobox bàn phím và toolbar.
4. Bố cục Tổng quan, sidebar, thanh dưới và List/Card responsive.
5. Chuẩn hóa từng chức năng, tách CSS theo module.
6. Kiểm thử toàn hệ thống, hiệu năng, hoàn thiện chi tiết.

Mỗi đợt: chạy bản gốc và bản sửa trên UAT riêng; ghi phiên bản, URL, tình huống, kết quả và phần chưa kiểm thử. Dừng chờ chủ sản phẩm duyệt trước đợt tiếp theo. Không tự phát hành production.

Kiểm thử 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920px, Chrome, Safari iPhone và PWA. Kiểm tra Admin, Thủ quỹ, Người tổ chức, Thành viên, tài khoản chưa liên kết và khách công khai. Bao gồm dữ liệu rỗng, tên dài, tiền lớn, tải chậm, lỗi, quyền tùy chỉnh, bàn phím, zoom và xoay màn hình. Không tràn trang, không đổi số liệu, không mất avatar khi chụp báo cáo, không phá replay. Test nghiệp vụ, lint, build và thử thật là các bước riêng biệt.
