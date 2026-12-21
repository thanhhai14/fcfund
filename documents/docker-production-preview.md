# VM103: stack production trước cutover

`compose.production.yaml` dùng riêng project `fcfund-production` và thư mục
`~/fcfund-production`. Các volume app/DB không dùng chung với bản rehearsal.
Không publish cổng, không có connector, network nội bộ. `FCFUND_PRE_CUTOVER=1`
chặn cron và cả hai API ACB, bỏ cập nhật thời điểm đăng nhập. App chỉ có quyền
SELECT và mount ảnh chỉ đọc. Đây chưa phải cấu hình mở ghi/chuyển chính thức.

1. Build ngoài VM bằng `docker build -t fcfund:vm103-production-preview .`.
2. Chạy `node --import tsx scripts/export-docker-production.ts /thư-mục-mới` với
   `DATABASE_URL` và token của đúng kho Blob nguồn trong môi trường riêng.
   Export tạo dump đầy đủ **hai schema ứng dụng** `public` và `drizzle` ở cùng
   snapshot chỉ đọc với checksum bảng và danh sách ảnh. Không xuất schema dịch vụ
   `neon_auth` vì app không dùng. Bundle có dữ liệu nhạy cảm, không đưa vào Git,
   image hoặc gửi qua chat.
3. Chép image/Compose và `compose.env` (0600) lên đúng thư mục. Khởi động riêng
   `db`, kiểm tra nhãn project và DB đích đang trống. Dùng `pg_restore` tương
   thích xuất SQL, bỏ owner/ACL nguồn, xử lý `public` đã tồn tại ở PostgreSQL
   đích, truyền vào `psql -X -1 -v ON_ERROR_STOP=1 -f -`. So khớp kết quả
   `verify.sql` với `expected.txt` rồi chạy `scripts/prepare-production-preview.sql`
   **chỉ trên DB mới**. Không chép dump thô vào container.
4. Dùng service `asset-loader` để phục hồi thư mục ảnh vào volume riêng; kiểm
   `assets.sha256` trong volume trước khi bật app. App không cần token Blob.
5. Kiểm tra báo cáo/ảnh qua SSH forward tới Docker bridge của app. Kiểm tra
   PostgreSQL role chỉ đọc, cron và ACB trả 404. Không bật webhook hoặc đổi DNS.

Vercel vẫn phát sinh dữ liệu sau mốc snapshot. Trước cutover phải tạm dừng ghi,
đối soát ACB và làm lại bản đồng bộ cuối theo quy trình riêng. Không coi volume
trên VM là backup; lưu bản backup được bảo vệ bên ngoài VM trước khi chuyển thật.
