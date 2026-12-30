# API nhận tiền trực tiếp — hướng dẫn tích hợp và kiểm thử UAT

## 1. Chọn kênh

Admin mở **Cài đặt → API nhận tiền**. Xác minh tài khoản nhận tại **Đội bóng & quỹ → Thông tin đội bóng**. Chọn **API trực tiếp → Khóa API → Tạo khóa** và lưu khóa ngay; không gửi vào nhóm chat, ghi vào mã nguồn hay file thử. Tạo/đổi khóa tự chuyển kênh sang Mô phỏng. Nếu đã có khóa, chọn chế độ rồi bấm **Lưu kênh và chế độ**.

- Chỉ kênh đã lưu được tiếp nhận. Đổi sang API trực tiếp thì Phím tắt cũ bị chặn; chuyển lại Thông báo ngân hàng để dùng khóa thông báo cũ nếu chưa thu hồi hoặc đổi tài khoản.
- Khóa trực tiếp tách khỏi khóa thông báo và khóa Google Sheets. Thu hồi khóa đang dùng sẽ tắt API. Đổi tài khoản nhận quỹ vô hiệu hóa cả hai khóa.
- Bật Chính thức sẽ đặt mốc tiếp nhận mới khi đổi kênh hoặc chuyển từ mô phỏng. Không tự chuyển kết quả thử thành khoản thu. Đối chiếu thủ công khoản đến sát thời điểm chuyển kênh.
- Chỉ dùng nguồn gửi đáng tin cậy. Khóa xác thực bên gửi, không xác minh với ngân hàng rằng tiền đã về.

## 2. Gửi thử

**Kiểm tra mẫu JSON** trong Cài đặt chỉ phân tích, không lưu, không thử xác thực, chống gửi lại hay mốc kích hoạt. Để thử đầy đủ hãy gọi HTTP khi đang ở chế độ **Mô phỏng**.

- Ứng dụng: `POST /api/v1/bank/receipts`, `Content-Type: application/json`, `Authorization: Bearer <khóa trực tiếp>`.
- Riêng LAN UAT: [địa chỉ thử](https://192.168.10.232:31803/api/v1/bank/receipts). Trong Postman chọn Basic Auth với tài khoản **uat** và mật khẩu LAN. Thêm header `X-FCFund-API-Key` chứa khóa trực tiếp **không có chữ Bearer**. Proxy chuyển thành Bearer sau khi xác thực LAN. Không dùng header này trên production. Dùng chứng chỉ UAT tin cậy. Không đồng bộ khóa vào workspace dùng chung.

Ví dụ body JSON (thay tài khoản bằng chuỗi đúng cấu hình UAT, dùng mã thanh toán của thành viên đang hoạt động, cập nhật thời gian):

~~~json
{
  "eventId": "uat-001",
  "bankCode": "ACB",
  "accountNumber": "00123456",
  "amount": 200000,
  "currency": "VND",
  "direction": "IN",
  "occurredAt": "2026-01-01T18:30:00+07:00",
  "description": "FCF ABC234"
}
~~~

Tất cả trường đều bắt buộc, không gửi thêm trường. Tài khoản giữ số 0 đầu. Số tiền là số nguyên dương, không ghi dấu phân cách. Thời gian ISO có múi giờ, ngày ghi sổ quy về Việt Nam. Chỉ đọc mã từ nội dung. Không gửi mã thành viên dưới dạng trường riêng. Không gửi số dư. Giới hạn body 16 KiB và mô tả 4.096 ký tự.

## 3. Quy ước thử lại

- `eventId` là định danh ổn định do bên gửi cấp cho đúng một giao dịch: 1–128 ký tự, bắt đầu bằng chữ/số ASCII, sau đó có thể có dấu chấm, gạch dưới, gạch ngang và dấu hai chấm. Không sử dụng số tài khoản hoặc thông tin cá nhân làm ID.
- Gửi lại nguyên mẫu trên: lần đầu SIMULATED, lần sau thêm `replayed: true`. Giữ mã nhưng đổi số tiền → HTTP 409. Đổi mã và bỏ FCF khỏi nội dung → SIMULATED với `reviewRequired: true`. Thử quy tắc lương → IGNORED, không lưu số tiền.
- Phạm vi chống trùng: CLB, ngân hàng, tài khoản, kênh trực tiếp và chế độ thử/thật. Đổi khóa không đặt lại phạm vi. Không suy ra trùng từ số tiền. Khi mất phản hồi, dùng lại chính mã và dữ liệu cũ, không tạo mã khác.
- Sau khi ghi thật, kiểm tra **Thu & chi → Chờ đối chiếu → Lịch sử nhận tiền**. Cùng thành viên/ngày/số tiền với khoản nhập tay chưa liên kết sẽ cần kiểm tra thay vì tự cộng.

| HTTP | Kết quả | Xử lý |
|---|---|---|
| 200 | SIMULATED / RECORDED / REVIEW_REQUIRED / IGNORED | Chỉ RECORDED là đã ghi tự động. Đọc reason hoặc reviewRequired nếu có. |
| 200 | replayed: true | Không tạo thêm. Trạng thái hiện tại có thể là REVIEWED, LINKED, REVIEW_CANCELLED hoặc REVERSED. |
| 400 / 413 | INVALID_PAYLOAD / PAYLOAD_TOO_LARGE | Kiểm tra trường, kiểu, múi giờ, giới hạn. |
| 401 / 403 | UNAUTHORIZED / DISABLED | Kiểm tra khóa, kênh, chế độ và xác thực LAN. |
| 409 | EVENT_CONFLICT / CONFIGURATION_REQUIRED | Kiểm tra dữ liệu gốc hoặc cấu hình; không tự đổi ID để né lỗi. |
| 429 / 5xx | Quá 30 lượt trực tiếp mới được lưu trong phút hoặc lỗi dịch vụ | Chờ và thử lại có giới hạn với cùng ID. |
