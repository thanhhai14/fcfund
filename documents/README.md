# Tài liệu nghiệp vụ FC Fund

Thư mục này là nguồn mô tả nghiệp vụ và cấu trúc dữ liệu trước khi phát triển ứng dụng.

## Nguyên tắc làm việc

1. Phân tích dữ liệu thực tế.
2. Ghi rõ dữ kiện, giả thuyết và điểm chưa rõ.
3. Chủ quỹ xác nhận hoặc sửa nghiệp vụ.
4. Hoàn thiện mô hình dữ liệu, công thức tính và quy trình.
5. Chỉ bắt đầu xây dựng ứng dụng sau khi tài liệu được duyệt.

## Trạng thái hiện tại

- [`01-phan-tich-bang-quy-thang-7.md`](./01-phan-tich-bang-quy-thang-7.md): bản phân tích đầu tiên từ ảnh.
- [`02-cau-hoi-xac-nhan-nghiep-vu.md`](./02-cau-hoi-xac-nhan-nghiep-vu.md): các câu hỏi còn lại sau hai vòng xác nhận.
- [`03-mo-hinh-nghiep-vu-so-bo.md`](./03-mo-hinh-nghiep-vu-so-bo.md): mô hình nghiệp vụ đã hiệu chỉnh theo cơ chế sổ số dư.
- [`04-quy-tac-nghiep-vu.md`](./04-quy-tac-nghiep-vu.md): các quy tắc đã được người dùng xác nhận.
- [`05-mo-hinh-du-lieu-khai-niem.md`](./05-mo-hinh-du-lieu-khai-niem.md): các thực thể CSDL dự kiến ở mức khái niệm.
- [`06-kien-truc-ky-thuat.md`](./06-kien-truc-ky-thuat.md): kiến trúc Next.js, PWA, xác thực và CSDL đề xuất.
- [`07-pham-vi-mvp.md`](./07-pham-vi-mvp.md): chức năng và màn hình của phiên bản đầu tiên.
- [`08-schema-postgresql.md`](./08-schema-postgresql.md): thiết kế bảng, khóa và công thức dữ liệu.
- [`09-phan-quyen-va-chatter.md`](./09-phan-quyen-va-chatter.md): bốn vai trò, policy, self-service và nhật ký thay đổi.
- [`10-trien-khai-vercel.md`](./10-trien-khai-vercel.md): PostgreSQL, Blob, Cron và biến môi trường trên Vercel.
- [`11-chia-doi-random-va-seed-thanh-vien.md`](./11-chia-doi-random-va-seed-thanh-vien.md): nghiệp vụ chia đội, Seed Tier 1–7, vai trò thủ môn theo trận, phong độ và phiên bản đội hình.
- [`12-web-push-va-thong-bao.md`](./12-web-push-va-thong-bao.md): thiết kế Web Push, thiết bị/subscription, deep link, ma trận sự kiện và lộ trình triển khai notification.
- [`13-dang-nhap-zalo-cho-pwa.md`](./13-dang-nhap-zalo-cho-pwa.md): thiết kế đăng nhập Zalo cho Web/PWA, chỉ fuzzy-match với tài khoản chưa link Zalo, xác minh candidate và liên kết identity an toàn.
- [`14-nhac-no-theo-ky-va-hop-thu-thong-bao.md`](./14-nhac-no-theo-ky-va-hop-thu-thong-bao.md): nhắc nợ từng thành viên từ Báo cáo theo kỳ, QR chuyển khoản cố định và Hộp thư xem lại lời nhắc.
- [`15-thanh-toan-cong-no-qua-ung-dung-ngan-hang.md`](./15-thanh-toan-cong-no-qua-ung-dung-ngan-hang.md): deeplink ứng dụng ngân hàng, VietQR động, QR fallback và luồng thanh toán công nợ.
- [`16-vong-doi-tran-dau-va-ke-hoach-sua-luong.md`](./16-vong-doi-tran-dau-va-ke-hoach-sua-luong.md): audit xung đột Matches, lifecycle mục tiêu, action guards và kế hoạch sửa chữa theo từng phase.
- [`17-tu-dong-ghi-nhan-tien-nop-qua-email-acb.md`](./17-tu-dong-ghi-nhan-tien-nop-qua-email-acb.md): thiết kế Gmail → Apps Script → API, mã thanh toán, cấu hình Subject/API key, chống trùng, hủy giao dịch và nguồn trong Thu & chi.
- [`18-cai-dat-gmail-acb.md`](./18-cai-dat-gmail-acb.md): hướng dẫn migration, cấu hình Admin, Apps Script và kiểm tra mô phỏng trước khi bật ghi nhận thật.

- [21-giai-dau.md](./21-giai-dau.md): Giải đấu nội bộ, chia đội, nhánh đấu, bảng điểm và kỷ luật.
- [22-ui-design-system.md](./22-ui-design-system.md): Quy chuẩn FCFund UI 2.0 và các mốc nghiệm thu UAT.
- [23-binh-chon-hat-giong.md](./23-binh-chon-hat-giong.md): Đợt bình chọn, phiếu, quy tắc tính và cập nhật Hạt giống.

> Nghiệp vụ lõi và phần lớn schema vật lý đã được triển khai bằng Drizzle migration. Tài liệu trong thư mục này phải được đồng bộ theo source/migration hiện hành khi nghiệp vụ thay đổi.
