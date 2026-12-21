# FCFund: diễn tập phục hồi bằng Docker

Đây là môi trường thử, không phải cấu hình chuyển production. Compose dùng project
`fcfund-rehearsal`, PostgreSQL 17 riêng, hai volume riêng và network nội bộ.
Không publish cổng lên VM, không gắn tunnel, không sửa DNS, không chạy cron.

1. Build ngoài VM: `docker build -t fcfund:vm103-rehearsal .`. Image chạy Node
   standalone, có `sharp`; build context không chứa các file `.env` hay backup.
2. Từ máy quản trị, chạy `node --env-file=.env.production.local --import tsx scripts/export-docker-rehearsal.ts /đường/dẫn/chưa/tồn/tại`.
   Script cần PostgreSQL client có `pg_dump` tương thích và quyền **đọc** PostgreSQL/Blob.
   Schema và tập dữ liệu cho phép được đọc từ cùng snapshot; không mang mật khẩu thật,
   webhook, thiết bị push, cấu hình ngân hàng để tự thu hay định danh Zalo sang bản thử.
   Nếu kho Blob chưa cấp quyền đọc, chạy với `--db-only`. Sau khi có quyền, chạy lại
   với `--assets-only` trên cùng thư mục xuất để lấy ảnh đúng theo snapshot, không đọc lại DB.
   Bản sao vẫn chứa dữ liệu nghiệp vụ và ảnh thật: bảo vệ thư mục xuất, không đưa vào Git
   hay container image. `login.env` chỉ lưu ở máy quản trị.
3. Trên VM, chuyển image và `compose.rehearsal.yaml`. Đặt `compose.env` riêng
   (quyền 0600). Dùng `docker compose --env-file compose.env -f compose.rehearsal.yaml`.
   Bắt đầu với DB/volume mới, khởi động riêng `db`, xác nhận DB đích là
   `fcfund_rehearsal` và không có bảng, sau đó chạy `psql -X -1 -v ON_ERROR_STOP=1 -f -`
   trong container DB, truyền `restore.sql` qua stdin. Không chạy vào DB đã có dữ liệu.
4. Nạp nội dung thư mục `assets` vào volume tại `/var/lib/fcfund/assets` với UID
   của app; đối chiếu `assets.sha256` **trong volume** rồi mới bật app. App tìm ảnh
   theo key cũ qua volume, không cần token Blob và không phục vụ volume trực tiếp.
5. Lấy IP bridge hiện tại của container app bằng Docker Inspect trên VM và dùng
   SSH port forwarding tới IP đó, cổng 3000 (ví dụ `-L 127.0.0.1:31803:IP_BRIDGE:3000`).
   IP có thể đổi khi tạo lại container. Đối chiếu số bản ghi và tổng thu/chi
   với snapshot; kiểm tra ảnh công khai, ảnh cần đăng nhập, banner preview, truy vấn
   Thu & Chi và cron bị vô hiệu. Không gắn endpoint ngân hàng thật vào bản thử.

Hai volume thuộc riêng project: có thể dừng bằng `docker compose down` (không dùng
`-v` nếu cần giữ dữ liệu). Không chạy lệnh dọn Docker toàn VM.

## Mở bản thử qua Cloudflare Tunnel riêng

Tạo Cloudflare Access cho **đúng** hostname thử, chỉ cho email người thử; bật
**Protect with Access** trên route với team name và AUD của ứng dụng đó.
Dùng tunnel ID mới và route đến `http://app:3000`, không thêm hostname chính.

Chép `compose.rehearsal-tunnel.yaml` và `scripts/start-rehearsal-tunnel.sh` vào thư
mục thử trên VM. Pull đúng image connector trong file Compose, rồi chạy script
tương tác với UUID tunnel mới. Dán **token riêng**, không phải cả lệnh cài đặt do
Cloudflare gợi ý. Script giữ token ở file `tunnel.token` quyền 0600. Connector
không kết nối mạng có PostgreSQL; app và connector chỉ dùng chung mạng origin riêng.

Chuyển thật cần kế hoạch riêng: backup phục hồi đầy đủ cả schema và lịch sử migration,
đối soát khóa tích hợp và push, chặn ghi song song, đồng bộ ảnh/DB lần cuối, xác nhận
hostname và tunnel mới, rồi chuyển DNS có phương án giữ lại giao dịch sau cutover.
