# Nối Phím tắt ACB ONE với FCFund

API iOS hiện chạy mô phỏng và trả kết quả trực tiếp cho Phím tắt. Luồng Gmail có thể tiếp tục hoạt động trong khi thử.

## Cấu hình server

1. Vào **Cài đặt → Tích hợp email ACB**. Ô **Tài khoản hiển thị trong email** phải chứa đầy đủ số tài khoản ACB xuất hiện sau chữ TK trong thông báo ACB ONE. API iOS dùng ô này kể cả khi chế độ email đang tắt. QR và nút thanh toán tiếp tục dùng tài khoản ở **Thông tin đội bóng**.
2. Tạo khóa riêng bằng `openssl rand -hex 32`. Đặt khóa trong biến môi trường server `ACB_IOS_API_KEY`. Đặt `ACB_IOS_CLUB_ID` bằng UUID của đội bóng. Có thể tra UUID bằng truy vấn chỉ đọc `SELECT id, name FROM clubs ORDER BY name;`.
3. Trên Vercel, thêm hai biến rồi deploy. Giữ khóa trong bản Phím tắt riêng và xóa khóa khỏi bản chia sẻ qua iCloud.

## Thêm các khối vào Phím tắt

Trong nhánh đã có đúng một khoản tiền vào và đúng một mã thành viên:

1. Thêm **Text** chỉ chứa biến **Trigger Output** hoặc biến **Message** đã xác nhận chứa nội dung giao dịch. Đặt tên biến kết quả là **Thông báo gốc**.
2. Thêm **URL** với địa chỉ `https://www.trailang.io.vn/api/integrations/acb-ios` sau khi bản này được deploy.
3. Thêm **Get Contents of URL**, chọn đầu vào là URL ở trên. Mở tùy chọn, đặt **Method → POST**. Trong **Headers**, thêm tên `Authorization` và giá trị `Bearer <khóa iOS>` với một dấu cách sau chữ Bearer.
4. Trong **Request Body**, chọn **JSON**. Thêm một trường kiểu **Text**, tên `notification`, giá trị là biến **Thông báo gốc**. FCFund sẽ đọc số tiền và mã từ chuỗi này.
5. Thêm **Quick Look** sau khối gọi API. Chọn biến **Contents of URL** để xem phản hồi khi thử lúc iPhone mở khóa.

Khi thử bằng nút Run, dùng cùng một văn bản mẫu cho hai khối Match Text và biến Thông báo gốc. Tài khoản trong mẫu phải khớp cấu hình và mã phải thuộc thành viên đang hoạt động. Sau đó đổi đầu vào về thông báo thật.

| Kết quả | Ý nghĩa |
|---|---|
| SIMULATED | Đã xác định thành viên, số tiền và ngày giờ giao dịch |
| IGNORED / INVALID_CREDIT_OR_REFERENCE | Mẫu tiền vào, ngày giờ hoặc mã thành viên không hợp lệ |
| IGNORED / ACCOUNT_MISMATCH | Tài khoản trong thông báo khác tài khoản nhận quỹ |
| IGNORED / UNKNOWN_MEMBER | Không tìm thấy thành viên đang hoạt động có mã đó trong đội |
| 401 | Kiểm tra key, header Authorization và biến môi trường server |
| 409 | Kiểm tra ô tài khoản trong Tích hợp email ACB. Số tài khoản bị che không đủ để đối chiếu. |

Trước khi bật ghi tiền thật, kiểm tra phản hồi với thông báo thật lúc mở và khóa máy. Cần đối chiếu giao dịch giữa Gmail và iPhone để tránh ghi trùng khi cùng một khoản chuyển sinh cả hai thông báo.
