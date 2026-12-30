# API nhận tiền — nghiệm thu giai đoạn 5 và kế hoạch VM103

**Kết luận: đạt các kiểm tra tự động bên dưới trên local/UAT. Chưa cho phép phát hành production.** Chưa SSH vào VM103, chưa chạy dry-run trên VM, chưa kiểm tra hoặc thay đổi DB production. Mã ứng dụng nằm trong working tree trên main, nền 492bd40, chưa phải commit phát hành.

## 1. Bằng chứng và giới hạn

| Phạm vi | Kết quả |
|---|---|
| Build giai đoạn 5 | Docker build local thành công, tái sử dụng cache. Manifest ứng dụng 08a82863b05bf02358d2c1d9e66010b7bb64aebdccd9c3d845ddc0e626f6eeef, cùng cấu hình và lớp ứng dụng với giai đoạn 4. Không thay container LAN để giữ phiên thử. |
| Chất lượng | TypeScript không xuất file, ESLint, git diff --check đạt. |
| Hồi quy | Đạt: bộ đọc ACB và danh mục ngân hàng, xuất Thu & chi/Sheets, chuyển hướng nội bộ, vòng đời trận, chia đội, giải đấu, thao tác kho ảnh tạm. Không chạy script dùng DB live. |
| HTTPS LAN | Không nhập mật khẩu: 401. Sau lớp bảo vệ LAN: đăng nhập 200, báo cáo công khai 200, logo JPEG 200. Chưa đăng nhập app: Cài đặt, Thu & chi và Lịch sử nhận tiền đều 307. |
| API qua LAN | Thiếu khóa ứng dụng hoặc khóa giả: đường iOS và API nhận tiền trả 401; Gmail 403. Cron trả 404 theo chế độ rehearsal, khác với 401 mong đợi trên VM khi thiếu khóa. |
| Lab phát hành | scripts/test-release-vm103.sh đạt dry-run giả lập, chặn sai migration, cập nhật image, tự quay lui khi lỗi và quay lui thủ công, giữ DB và ổ ảnh. Lab dùng image mẫu, không chứng minh VM103 đã sẵn sàng. |
| Bằng chứng kế thừa từ giai đoạn 3–4 | 3 yêu cầu liên kết cạnh tranh chỉ 1 thành công, không cộng tiền hoặc gửi lại thông báo. 6 POST cùng eventId tạo 1 khoản; mã khác cùng số tiền được ghi riêng, cùng mã khác tiền trả 409. Đã thử xoay khóa, chuyển kênh, sai cấu trúc, loại trừ và gửi lại sau hủy trên CLB giả. Không chạy lại các fixture ghi này trên dữ liệu Hải đã nghiệm thu. |

**Chưa xác minh:** thao tác chính thức từ iPhone khóa màn hình, Push thật, dữ liệu Google Sheets trực tuyến, giao diện dưới từng vai trò và chặn chéo CLB bằng phiên người dùng thật, luồng chia quyền khi tài khoản bị thu hồi giữa yêu cầu, tải cao kéo dài. Không coi kiểm tra redirect 307 là kiểm thử phân quyền đầy đủ. Hai script test-acb-email-api.ts và test-acb-email-ui.ts mô tả giao diện Gmail cũ, không dùng làm tiêu chí đạt cho bản này.

## 2. Đối soát trước/sau

Chạy `node scripts/rehearse-bank-migrations.mjs` trên Docker **local**. Script kiểm tra 32 mục journal khớp tập SQL trong working tree; diễn tập đúng bốn SQL mới trên fcfund_rehearsal trong transaction luôn rollback. Fixture thêm ba tình huống: ACB khớp cả tài khoản và BIN giữ mốc LIVE; tài khoản lệch hoặc khác ngân hàng tắt LIVE và không cho dùng khóa cũ. Tất cả tắt Gmail. Kiểm tra nguyên trạng ID, số tiền, nguồn, liên kết, trạng thái, lý do của lịch sử giả. Không tạo journal production bằng script này.

| Chỉ tiêu | UAT trước 0028 | UAT sau 0031 |
|---|---:|---:|
| Dòng sổ quỹ, gồm cả dòng đã đánh dấu xóa | 166 | 166 |
| Dòng phải thu | 663 | 663 |
| Thành viên đối chiếu | 44 | 44 |
| Sự kiện thông báo | 25 | 25 |

Tổng thu, tổng chi, số dư quỹ không tính dòng đã hủy đều bằng nhau. Dấu kiểm tra toàn bộ dòng sổ, khoản phải thu và thông báo trùng khớp. Số dư từng thành viên so theo cùng ngày giờ Việt Nam, có xét khoản chuyển tháng, không có chênh lệch. Không đưa số tiền hay tên thật vào tài liệu.

Hai bản UAT không cùng lịch sử thử: hiện có **4 LINKED và 1 SIMULATED** so với bản gốc trống; đây là các thao tác nghiệm thu, không phải khoản ghi quỹ do migration. Hiện giữ DIRECT / SIMULATE. Trên bản gốc không có cấu hình ACB thật; việc chuyển chế độ chỉ được chứng minh bằng fixture. Chưa thử dữ liệu production hoặc chạy Drizzle trực tiếp lên VM.

| Migration | Nội dung | SHA-256 rút gọn để nhận diện |
|---|---|---|
| 0028 | Hash khóa thông báo, tương thích iOS, tắt Gmail | 6e4e39f12d05 |
| 0029 | Quy tắc loại trừ mặc định | 1b43709bee28 |
| 0030 | Thông tin đối chiếu, giới hạn một liên kết nhập tay | b3b3e9dccf6c |
| 0031 | Chọn kênh, khóa trực tiếp và nguồn ngân hàng | e3df3bcb043d |

Đối chiếu phát hành phải dùng **toàn bộ** hash và timestamp của journal, không dùng tiền tố ở bảng này.

## 3. Điều kiện phát hành — chưa thực hiện

- [ ] Hải chấp thuận riêng phạm vi commit/push, migration production và phát hành. Kiểm tra file untracked, cả thao tác di chuyển bộ đọc ACB; không đưa env, khóa, proxy LAN, dump hoặc ảnh thật vào Git. Xác nhận commit ứng viên trên main khớp GitHub. Chỉ dùng bản đã commit: script phát hành đọc git archive.
- [ ] Chạy dry-run thật theo [quy trình VM103](../docker-release-vm103.md) sau khi được phép. Nếu chỉ thiếu 0028–0031 thì ghi nhận và dừng chờ duyệt migration. Nếu checksum khác, thiếu mốc cũ hoặc thừa migration thì dừng điều tra. Không ép deploy, không db:push, không sửa journal tay.
- [ ] Xác minh đúng CLB, code/BIN, tài khoản trên QR thực tế (kể cả ảnh tải lên), account_pattern, khóa iOS trong môi trường và mốc bật. Không in bí mật. Nếu hai đích khác nhau, dừng trước 0028 ngay cả khi SQL tự tắt chế độ. Chọn kênh đầu tiên là Thông báo ngân hàng để không làm gián đoạn Phím tắt, không lấy cấu hình DIRECT của UAT sang PRD.
- [ ] Kiểm tra compose và smoke: compose.production-live-candidate.yaml yêu cầu ACB_IOS_CLUB_ID và file acb-ios.production.env. scripts/release-vm103-remote.sh yêu cầu ACB_IOS_API_KEY và POST {} vào endpoint cũ phải ra 400 INVALID_PAYLOAD. Không xóa các biến cũ trong lần chuyển này. Nếu thiếu, dừng. Phản hồi 400 xảy ra trước kiểm tra đầy đủ quyền ghi, không đủ chứng minh khóa cũ hoạt động. Không bỏ kiểm tra chỉ để vượt gate.
- [ ] Chốt khoảng tạm dừng nguồn gửi, tránh ghi đồng thời lúc đổi schema. Chủ Gmail tắt trigger cũ. Ghi lại mốc gần nhất, khóa cấu hình trong thời gian chuyển, chuẩn bị danh sách giao dịch cần kiểm tra sau. Sao lưu DB, xác minh phục hồi ở môi trường riêng, ghi nhận image cũ, phiên bản cấu hình, DB và volume ảnh. Chụp số liệu đối soát trên cùng mốc ngay trước khi đổi.
- [ ] Khi migration được duyệt, chỉ áp dụng mốc còn thiếu theo quy trình Drizzle có journal trên đúng DB fcfund_cutover. Đối chiếu toàn bộ lịch sử, số dư và khóa. Chạy lại dry-run, chỉ tiếp tục nếu 32/32 khớp và các điều kiện môi trường đạt. Không đổi Compose, DNS, cron hay tunnel trong đợt này.
- [ ] Khi có lệnh phát hành, dùng script chính thức. Kiểm tra login, báo cáo, logo, cron, Gmail bị chặn, API không khóa, kênh đã chọn, khóa cũ, mẫu riêng tư, lịch sử. Không tạo khoản thử ghi thật trên PRD. Đối soát khoản thực tiếp theo với sao kê. Với thông báo iOS chỉ chính xác tới phút, kiểm tra riêng phút chuyển đổi; không phát lại hàng loạt.

## 4. Dừng và quay lui

1. Khi số liệu lệch, sai đích, ghi trùng, lộ dữ liệu hoặc lỗi nghiêm trọng: tạm dừng nguồn gửi, tắt nhận tự động, ghi mốc và bảo toàn lịch sử. Dùng nhập tay có đối chiếu khi cần.
2. Kiểm tra image giữ lại và lịch sử migration. Chỉ rollback image khi có phê duyệt và script cho phép. Nếu journal đổi sau khi tạo mốc rollback, không ép chạy. Image cũ không hiểu kênh DIRECT, quy tắc động hoặc liên kết mới; giữ API tắt, không tự bật Gmail, không sử dụng khóa cũ đã thu hồi. Nếu không thể đảm bảo thì giữ kênh tắt và sửa tiến thay vì quay lui.
3. Không chạy SQL đảo ngược hoặc phục hồi đè DB đã phát sinh giao dịch mới. So lại từng khoản từ mốc chuyển đổi, trạng thái đối chiếu, số dư, thông báo và ảnh. Chỉ mở lại một kênh khi xác nhận đúng đích và không ghi hai lần.

Tham chiếu: [Kế hoạch V2](ke-hoach-tich-hop-da-ngan-hang-v2.md), [Phím tắt](../19-ket-noi-acb-one-ios.md), [JSON trực tiếp](../api-nhan-tien-truc-tiep.md).
