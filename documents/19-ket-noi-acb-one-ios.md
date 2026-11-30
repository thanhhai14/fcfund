# Nối Phím tắt ACB ONE với FCFund

Admin chọn **Tắt**, **Mô phỏng** hoặc **Tự động ghi nhận** trong **Cài đặt → Tích hợp ACB**. Mô phỏng chỉ lưu lịch sử. Khi ghi nhận thật, khoản tiền khớp mã thành viên được tạo trong **Thu & chi** với nguồn **ACB ONE · iOS**; khoản tiền vào hợp lệ nhưng thiếu mã, sai mã, có nhiều mã hoặc không khớp thành viên đang hoạt động vào **Chờ đối chiếu**. Lịch sử hiển thị cả email và iOS.

## Cấu hình server

1. Vào **Cài đặt → Tích hợp ACB**. Ô **Tài khoản nhận ACB** phải chứa đầy đủ số tài khoản xuất hiện sau chữ TK trong thông báo ACB ONE. QR và nút thanh toán tiếp tục dùng tài khoản ở **Thông tin đội bóng**.
2. Tạo khóa riêng bằng `openssl rand -hex 32`. Đặt khóa trong biến môi trường server `ACB_IOS_API_KEY`. Đặt `ACB_IOS_CLUB_ID` bằng UUID của đội bóng. Có thể tra UUID bằng truy vấn chỉ đọc `SELECT id, name FROM clubs ORDER BY name;`.
3. Trên Vercel, thêm hai biến rồi deploy. Giữ khóa trong bản Phím tắt riêng và xóa khóa khỏi bản chia sẻ qua iCloud.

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
| IGNORED / PAYROLL_EXCLUDED | Nội dung sau `GD:` bắt đầu bằng `HB LUONG THANG`. Không lưu khoản lương vào FCFund. |
| IGNORED / BEFORE_ACTIVATION | Giờ giao dịch trên thông báo nằm trước mốc bật ghi nhận iOS |
| IGNORED / INVALID_CREDIT | Không đọc được giao dịch tiền vào hoặc ngày giờ không hợp lệ |
| IGNORED / ACCOUNT_MISMATCH | Tài khoản trong thông báo khác tài khoản nhận quỹ |
| 401 | Kiểm tra key, header Authorization và biến môi trường server |
| 409 | Kiểm tra ô Tài khoản nhận ACB. Số tài khoản bị che không đủ để đối chiếu. |

Tích hợp iOS yêu cầu DB đã có migration 0024. Nếu bản iOS hiện tại đã chạy được thì không cần chạy lại migration; danh sách Chờ đối chiếu không có migration mới. Khi chỉ dùng iOS, giữ ô **Nhận thêm qua Gmail** bỏ chọn.

## Xác nhận khoản chờ đối chiếu

Trong **Thu & chi → Chờ đối chiếu**, Thủ quỹ (hoặc người có quyền quản lý tiền nộp) xem ngày giờ, số tiền và nội dung chuyển khoản đã che các dãy số dài. Chọn thành viên đang hoạt động rồi bấm **Xác nhận**. Hệ thống giữ nguyên số tiền và ngày giao dịch ngân hàng, ghi người xác nhận vào lịch sử thao tác, rồi mới cộng tiền cho thành viên. Mỗi dòng chờ chỉ xử lý được một lần. Các thông báo đã bị bỏ qua trên phiên bản cũ không tự chuyển sang danh sách chờ.

Nếu khoản tiền không thuộc đội bóng, bấm **Hủy đối chiếu**, nhập lý do rồi **Xác nhận hủy**. Dòng rời khỏi danh sách chờ nhưng vẫn được lưu, kèm người thao tác và thời điểm hủy. Hủy đối chiếu không tạo giao dịch Thu & chi, không sửa số dư và không hoàn tiền ngân hàng.

Mở **Chờ đối chiếu → Lịch sử ACB** để xem tất cả các lượt từ ACB ONE và Gmail. Có thể lọc theo nguồn hoặc trạng thái, chẳng hạn **Đã hủy đối chiếu**, và chuyển trang để xem các khoản cũ.

Khi chuyển sang **Tự động ghi nhận**, dùng thông báo giao dịch mới. Thông báo ACB chỉ có giờ tới phút nên để thử, chọn giao dịch từ phút kế tiếp sau khi bật. Shortcut nên gửi mỗi thông báo một lần. API iOS xử lý độc lập từng lần gọi, kể cả lần chạy lại thủ công.
