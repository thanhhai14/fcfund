# Nối Phím tắt ACB ONE với FCFund

## Cấu hình bản đa ngân hàng

1. Trong **Cài đặt → Đội bóng & quỹ → Thông tin đội bóng**, xác nhận ngân hàng ACB và tài khoản đầy đủ khớp với thông báo và QR. Dừng nếu không khớp, không đổi tài khoản chỉ để thử.
2. Mở **API nhận tiền → Thông báo ngân hàng**. Chỉ một kênh hoạt động. Khóa iOS cũ chỉ còn hợp lệ khi migration xác định đích khớp, biến môi trường đúng CLB và chưa đổi hoặc thu hồi khóa. Không cần đổi Phím tắt nếu đang dùng khóa hợp lệ.
3. Nếu cần, tạo khóa riêng trong Cài đặt, lưu ngay vào Phím tắt cá nhân. Tạo/đổi khóa chuyển sang **Mô phỏng**. Không chia sẻ Phím tắt còn chứa khóa. Khóa API trực tiếp và khóa đọc Sheets không thay được khóa này.
4. **Kiểm tra mẫu** chỉ phân tích, không ghi lịch sử. **Mô phỏng** có lưu lượt thử hợp lệ nhưng không cộng tiền. Thử đúng mã FCF, thiếu mã, giao dịch chi, sai tài khoản và lương. Xác nhận kết quả trong lịch sử trước khi chọn **Chính thức**. Chỉ dùng tiền vào mới; không phát lại dữ liệu thử.

## Thêm các khối vào Phím tắt

Giữ automation hiện tại nhận thông báo ACB ONE với tiêu đề **Thong bao thay doi so du tai khoan**. Phím tắt chỉ lọc chiều giao dịch, không lọc theo mã thành viên:

1. Giữ biến đang cấp **toàn bộ nội dung thông báo thật** cho khối Match Text đầu tiên (cũng chính là biến đã gửi vào trường `notification` khi thử thành công). Không chọn biến **Matches**, **Updated Text** hoặc số tiền đã tách.
2. Trong **Match Text**, tìm mẫu `(?i)\bACB\s*:\s*TK\s+[0-9]+\s*\(\s*VND\s*\)\s*\+` trong biến đó. Dấu `+` phải nằm sau `(VND)`, không kiểm tra dấu cộng ở bất kỳ vị trí nào trong thông báo.
3. **Count Items** trong **Matches** của khối này. Thêm hoặc giữ **If Count is 1**. Kéo khối **URL** và **Get Contents of URL** vào ngay trong nhánh này. **Otherwise** để trống hoặc dùng **Stop This Shortcut**.
4. Bỏ khối **Match Text** tìm `FCF`, các khối đếm/If dành riêng cho mã, và bước tách số tiền nếu chỉ dùng để thử. Đừng đặt khối gọi API bên trong nhánh kiểm tra mã.
5. Giữ URL `https://www.trailang.io.vn/api/integrations/acb-ios`, **Method → POST**, header `Authorization: Bearer <khóa iOS>`, **Request Body → JSON**. Trường kiểu **Text** tên `notification` là **toàn bộ nội dung thông báo gốc**. FCFund sẽ tự kiểm tra tài khoản, số tiền, thời gian và mã.
6. Khi thử thủ công, có thể thêm **Show Alert** hoặc **Quick Look** ngay sau khối gọi API và chọn **Contents of URL**. Gỡ khối xem kết quả trước khi chạy tự động.

Khi thử bằng nút Run, dùng cùng một văn bản mẫu cho **Match Text** và trường `notification`. Thử ở chế độ mô phỏng với một thông báo có mã đúng và một thông báo không có mã. Sau đó chuyển cả hai vị trí về biến thông báo thật.

| Kết quả | Ý nghĩa |
|---|---|
| SIMULATED | Chỉ mô phỏng, không cộng tiền. Nếu có `reviewRequired: true` thì trong chế độ thật khoản đó sẽ vào Chờ đối chiếu. |
| RECORDED | Tiền nộp đã được ghi vào Thu & chi |
| REVIEW_REQUIRED | Vào **Thu & chi → Chờ đối chiếu**, chưa cộng tiền |
| IGNORED / PAYROLL_EXCLUDED | Quy tắc mặc định đang bật, nội dung sau `GD:` bắt đầu bằng `HB LUONG THANG`. Không lưu khoản lương vào FCFund. |
| IGNORED / BEFORE_ACTIVATION | Giờ giao dịch trên thông báo nằm trước mốc bật ghi nhận iOS |
| IGNORED / INVALID_CREDIT | Không đọc được giao dịch tiền vào hoặc ngày giờ không hợp lệ |
| IGNORED / ACCOUNT_MISMATCH | Tài khoản trong thông báo khác tài khoản nhận quỹ |
| IGNORED / RULE_EXCLUDED | Khớp quy tắc riêng tư. Không lưu nội dung hoặc số tiền. |
| IGNORED / MISSING_DESCRIPTION | Thiếu nội dung GD hoặc bị cắt; không lưu số tiền, chỉ báo Admin khi ghi thật. |
| 401 / 403 | Kiểm tra khóa, kênh đã chọn và chế độ. |
| 409 | Kiểm tra đích nhận và khả năng hỗ trợ của bộ đọc. |

Bản này yêu cầu migration đến 0031. Gmail không còn nhận dữ liệu mới. Xem [hướng dẫn kênh JSON và cách xác thực riêng trên UAT](api-nhan-tien-truc-tiep.md).

## Xác nhận khoản chờ đối chiếu

Trong **Thu & chi → Chờ đối chiếu**, Thủ quỹ (hoặc người có quyền quản lý tiền nộp) xem ngày giờ, số tiền và nội dung chuyển khoản đã che các dãy số dài. Chọn thành viên đang hoạt động rồi bấm **Ghi nhận vào quỹ** nếu đây là khoản mới. Nếu đã nhập tay, chọn đúng khoản cùng người và số tiền rồi bấm **Liên kết** để không cộng thêm hoặc gửi lại thông báo. Hệ thống giữ nguyên số tiền và ngày giao dịch ngân hàng, ghi người xác nhận vào lịch sử thao tác, rồi mới cộng tiền cho thành viên. Mỗi dòng chờ chỉ xử lý được một lần. Các thông báo đã bị bỏ qua trên phiên bản cũ không tự chuyển sang danh sách chờ.

Nếu khoản tiền không thuộc đội bóng, bấm **Không thuộc quỹ**, nhập lý do rồi **Xác nhận loại bỏ**. Dòng rời khỏi danh sách chờ nhưng vẫn được lưu, kèm người thao tác và thời điểm hủy. Hủy đối chiếu không tạo giao dịch Thu & chi, không sửa số dư và không hoàn tiền ngân hàng.

Mở **Chờ đối chiếu → Lịch sử nhận tiền** để xem tất cả các lượt từ ACB ONE, API trực tiếp và Gmail cũ. Có thể lọc theo nguồn hoặc trạng thái, chẳng hạn **Đã hủy đối chiếu**, và chuyển trang để xem các khoản cũ.

Khi chuyển sang **Chính thức**, dùng thông báo giao dịch mới. Thông báo ACB chỉ có giờ tới phút nên để thử, chọn giao dịch từ phút kế tiếp sau khi bật. Shortcut nên gửi mỗi thông báo một lần. API iOS xử lý độc lập từng lần gọi, kể cả lần chạy lại thủ công.
