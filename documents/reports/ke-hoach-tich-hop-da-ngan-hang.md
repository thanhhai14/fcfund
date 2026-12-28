# Tích hợp nhiều ngân hàng — đề xuất, chưa triển khai

Đợt UI chỉ đổi nhãn. ACB vẫn là ngân hàng duy nhất nhận dữ liệu tự động. Giữ API, Apps Script, Phím tắt, khóa, chế độ, lịch sử và quy tắc đối chiếu hiện tại. Tài khoản trên QR không mặc nhiên là tài khoản nhập giao dịch.

## Thiết kế cho đợt sau

1. Tách cấu hình theo CLB, ngân hàng và tài khoản nhận. Mỗi kết nối có khóa riêng, kênh iOS/email, thời điểm kích hoạt, chế độ tắt/mô phỏng/ghi thật. Chỉ Admin cấu hình.
2. Mỗi ngân hàng có bộ đọc và xác minh riêng theo kênh. Chuẩn hóa ngân hàng, tài khoản đích, mã tham chiếu, thời điểm, số tiền VND nguyên dương, nội dung, nguồn. Không tin mã ngân hàng do người gửi tự khai. Từ chối sai nguồn/tài khoản, giao dịch chi, mẫu lỗi; loại khoản riêng tư trước khi lưu.
3. Dùng chung xử lý khoản có: duy nhất một mã thành viên hợp lệ thì tự ghi, thiếu hoặc mơ hồ thì chờ đối chiếu. Thủ quỹ xác nhận hoặc hủy có lý do, lưu người thao tác. Hủy không tác động sổ quỹ.
4. Chống trùng trong cùng CLB và tài khoản bằng mã giao dịch ngân hàng xuyên kênh, ràng buộc duy nhất và giao dịch DB. Không gộp theo số tiền hoặc người nộp; thiếu mã đáng tin cậy khi chạy song song thì chuyển kiểm tra thủ công.
5. Giữ đường dẫn ACB cũ qua lớp tương thích. Bổ sung cấu hình và lịch sử theo kết nối, ánh xạ nguồn cũ, đối chiếu số lượng và tổng tiền trước/sau. Không phát lại giao dịch cũ. Giới hạn quyền xem thông tin tài khoản và che dữ liệu nhạy cảm trong log.

## Điều kiện nghiệm thu

Cần mẫu đã ẩn dữ liệu của ngân hàng thứ hai. Thử riêng trên UAT với tiền vào/ra, sai tài khoản, mã thiếu, trùng giữa kênh, hai giao dịch cùng số tiền khác mã, gửi đồng thời, chuyển chế độ và phân quyền. Đối soát trước khi cho phép ghi thật. Khi có sự cố, tắt riêng kết nối mới, giữ lịch sử và luồng ACB.
