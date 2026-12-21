# Phát hành FCFund lên VM103

Production chạy bằng Docker trên VM103. **Push lên `main` không tự deploy.** Lệnh chạy trên máy quản trị, build tại máy đó và SSH sang VM103 để nạp image mới. Không bật lại Vercel, không đổi DNS.

## Phát hành

Yêu cầu Git, Node 22.12+, npm, Docker/Compose, Bash và khóa SSH `~/.ssh/fcfund_vm103_ed25519`. SSH dùng `gsadmin@192.168.10.248` và bắt buộc máy VM103 đã được xác minh trong `known_hosts`. Không đưa khóa, DB dump, file `.env` hay token vào Git.

Sau khi commit/push, chạy từ checkout `main` trên máy quản trị:

```bash
bash scripts/release-vm103.sh --dry-run
bash scripts/release-vm103.sh --deploy
```

Không có tham số mặc định là `--dry-run`. Dry-run so HEAD với `main` trên GitHub, kiểm tra Compose trên VM, đúng container/DB và journal migration. Nó không build/nạp image, không đổi container và không ghi DB.

`--deploy` chỉ dùng đối tượng Git đã commit (`git archive`); file untracked và env cục bộ không vào build. Lệnh chạy TypeScript và các test ổ ảnh, ACB, Giải đấu; build image `fcfund:vm103-<commit>` cho `linux/amd64`, chuyển image qua SSH rồi kiểm tra image ID bên VM. Một khóa trên VM ngăn hai lệnh cập nhật `live-app` đồng thời. Compose trên VM phải trùng bản commit; nếu khác, xử lý thay đổi hạ tầng riêng trước.

Script chỉ cập nhật `live-app` của project `fcfund-live` tại `/home/gsadmin/fcfund-production`. PostgreSQL `fcfund_cutover`, volume ảnh, tunnel, redirect apex, cron và env tích hợp không bị thay đổi. Có thể có gián đoạn ngắn lúc thay một container. Kiểm tra sau khi thay gồm đăng nhập, báo cáo, logo, cron từ chối request không khóa và ACB chấp nhận khóa nhưng từ chối payload rỗng. Ba URL đọc cũng được kiểm tra qua domain chính.

## Migration chưa chạy hoặc khác nội dung

Script đối chiếu toàn bộ mốc và checksum migration trong commit với `drizzle.__drizzle_migrations` trên đúng DB `fcfund_cutover`, cả trước build/nạp và ngay trước thay container. Migration chưa áp dụng, khác checksum, nằm ngoài journal hoặc DB có migration mới hơn commit đều làm script dừng. **Không tự chạy SQL, `db:push`, seed hay restore.** Báo cho người quản trị danh sách script in ra; thử migration trên DB riêng, chuẩn bị backup và duyệt thứ tự triển khai trước khi làm ở production. Sau khi xác nhận schema, chạy lại `--dry-run`.

## Quay lui

Nếu kiểm tra sau deploy lỗi, script thử khôi phục image đang chạy trước đó, nhưng chỉ khi journal DB chưa đổi. Lệnh vẫn trả lỗi nếu đã phải tự quay lui để người vận hành không hiểu nhầm lần release thành công. Có thể yêu cầu quay lui lần phát hành thành công gần nhất:

```bash
bash scripts/release-vm103.sh --rollback
```

Image trước được giữ dưới tag `fcfund:vm103-retained-…`; không dọn tag này khi còn cần đường lui. `--rollback` không build, không tải image từ registry và không thay DB/volume. Nếu chưa có lần release thành công, image cũ bị dọn, container không còn chạy hoặc journal DB đã đổi, lệnh báo dừng. Không dùng backup cũ để ghi đè DB khi đã có giao dịch mới. Sau thành công, `compose.live.env` giữ tag có hiệu lực; khi thao tác Compose thủ công vẫn phải chỉ rõ `FCFUND_LIVE_DATABASE=fcfund_cutover` và dùng cả hai file Compose live.

## Kiểm thử mà không đụng production

```bash
bash scripts/test-release-vm103.sh
```

Lệnh tạo Docker lab cục bộ với image fixture và PostgreSQL rỗng, không có cổng công khai, không dùng SSH hoặc dữ liệu thật. Nó kiểm tra dry-run không đổi container, migration chặn phát hành, thay image thành công, tự quay lui khi image lỗi, quay lui thủ công, chặn quay lui khi lịch sử migration đổi, và giữ nguyên container DB/volume ảnh. Lab tự dọn tài nguyên riêng.
