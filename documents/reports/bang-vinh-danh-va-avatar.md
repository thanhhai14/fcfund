# Bảng Vinh Danh và ảnh đại diện

- Nội bộ: /members/awards (quyền xem thành viên và phong độ). Chỉ dùng thành viên liên kết tài khoản hiện tại để xác định vị trí cá nhân.
- Công khai: /public/awards, cùng nguyên tắc một CLB như báo cáo công khai; từ chối nếu có nhiều CLB. Không cần đăng nhập, không có liên kết hồ sơ, giá tiền, nội dung giao dịch, nhãn Bạn hay hàng cá nhân. Người có URL có thể đổi kỳ. Không phải liên kết riêng có thể thu hồi.
- Kỳ mặc định là tháng hiện tại. Ví dụ: ?month=2026-12, ?period=range&from=2026-08&to=2026-12 hoặc ?period=year&year=2026. Tính đến hết ngày hiện tại theo múi giờ ứng dụng. Nếu đảo đầu kỳ và cuối kỳ, tự đổi thứ tự.
- Chỉ tính trận thường có kết quả trực tiếp, không bị ẩn, xóa hay hủy. Chuỗi thắng nối theo các trận đã tham gia trong kỳ. Phong độ dùng trọng số hiện hành trên toàn kỳ, ít nhất 3 trận; không thay đổi hồ sơ.
- Cống hiến cộng số lượng phạt tại thời điểm ghi nhận, theo ngày trận đối với kết quả và ngày phát sinh đối với khoản nhập tay. Không lấy đơn giá hoặc số tiền, không chuyển kỳ. Bỏ qua khoản đã xóa và khoản gán tự động. Hiển thị icon và màu của loại thu tương ứng.
- Xếp theo thành tích, đồng hạng kiểu 1, 2, 2, 4. Hiển thị đến hết hạng 10; không thêm thành tích bằng 0 để đủ người. Bục đầu hiển thị ba người đầu tiên theo tên khi đồng hạng. Ảnh xuất một nhóm hay toàn bảng đều bỏ dữ liệu cá nhân hóa.

## Thumbnail trên VM dùng kho file local

Ảnh gốc vẫn là nguồn chuẩn. Chỉ sau khi kiểm tra quyền như trước, các API avatar có thể trả WebP theo size=96 hoặc size=256. Không truyền size là ảnh gốc. Thiếu file dẫn xuất thì trả ảnh gốc; không resize trong request đọc. Đường dẫn dẫn xuất tính theo URL gốc bất biến. Upload mới sinh cả hai kích thước, xóa/thay ảnh dọn cả bộ.

Chạy scripts/backfill-avatar-thumbnails.ts trong môi trường có DATABASE_URL và FCFUND_STORAGE_DIR trỏ đúng cùng một môi trường. Không dùng biến của production để chạy thử. Mặc định chỉ đếm, thêm --apply để sinh các bản còn thiếu. SQL chỉ đọc; không migration, không sửa file gốc. Mỗi lần chỉ xử lý một avatar. Có thể chạy lại sau gián đoạn.

Trong container standalone không có tsx, bundle script từ đúng commit với esbuild (platform node, external sharp), chạy bằng Node trong container app đã xác minh. Đối chiếu originals/completed/failed và thử cả URL nhỏ, URL gốc, quyền truy cập trước khi phát hành. Quay lại phiên bản app cũ không cần khôi phục DB; bản cũ chỉ đọc ảnh gốc.

Kiểm tra local: node --import tsx scripts/test-avatar-assets.ts và node --import tsx scripts/test-monthly-awards.ts.
