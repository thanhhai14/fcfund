# Chia đội random, seed và phong độ thành viên

**Trạng thái:** Cập nhật Tier 1–7 và vai trò thủ môn ngày 17/08/2026. Lifecycle và các guard sửa/xóa/tạo version đang được chuẩn hóa theo tài liệu số 16.
**Phạm vi:** Mở rộng module Trận đấu; tài liệu chia đội/Seed. Quy tắc lifecycle mới nhất xem [16-vong-doi-tran-dau-va-ke-hoach-sua-luong.md](./16-vong-doi-tran-dau-va-ke-hoach-sua-luong.md).

## 1. Mục tiêu

- Đánh giá lại seed của từng người tham gia theo Tier 1–7 ở mỗi trận; khả năng bắt gôn được đánh dấu riêng.
- Chia từ 2 đội trở lên từ danh sách người tham gia trận.
- Chỉ cho chia đội khi có ít nhất 10 người và thỏa các ràng buộc cứng về quân số/thủ môn; không sinh đội hình nếu có đội dưới 4 cầu thủ sân hoặc tổng số thủ môn thật dưới 2.
- Quân số được phân bổ chênh lệch tối đa 1; đội chưa có thủ môn riêng được mượn thủ môn từ đội đang nghỉ.
- Cân bằng đồng thời trình độ và phong độ gần đây nhưng vẫn giữ tính ngẫu nhiên.
- Cho Admin chỉnh đội hình nháp rồi xác nhận bản cuối.
- Lưu phiên bản đã xác nhận để có lịch sử và tracking khi đội hình thay đổi.

Tính năng không yêu cầu quản lý hai đội thi đấu cố định, tỷ số hay diễn biến trận. Đội hình chỉ thuộc về từng trận.

## 2. Khái niệm

### 2.1. Seed tier

Mỗi người tham gia có đúng một seed trong phạm vi **một trận**:

| Seed | Ý nghĩa | Trọng số đề xuất |
|---|---|---:|
| Tier 1 | Mạnh nhất | 7 |
| Tier 2 | | 6 |
| Tier 3 | | 5 |
| Tier 4 | Trung tâm thang đánh giá | 4 |
| Tier 5 | | 3 |
| Tier 6 | | 2 |
| Tier 7 | Thấp nhất | 1 |

Tier càng nhỏ thì trình độ tổng quát càng cao, bao gồm năng lực ở các vị trí người đó có thể chơi. Thủ môn không còn là một Tier: người được chọn bắt gôn vẫn có Tier 1–7, nhưng đóng góp của Tier chỉ bằng **10%** và Điểm phong độ bằng **15%** cầu thủ sân.

**Thành viên → Seed mặc định** lưu Tier chuẩn của từng thành viên. Admin và Người tổ chức dùng quyền quản lý Seed hiện có để duyệt và lưu nhiều dòng. Bảng sắp từ Tier 1 đến Tier 7, dùng cùng màu với bảng đánh giá theo trận và ghi nhật ký cũ/mới. Nếu thành viên chưa từng lưu mặc định, bảng quản lý gợi ý Tier hợp lệ ở trận gần nhất; gợi ý chỉ có hiệu lực khi lưu. Có thể lưu trống để bỏ gợi ý hoặc xóa một mặc định đã đặt.

Khi tạo trận có sẵn danh sách, thêm thành viên vào trận chưa chốt hoặc thành viên lần đầu tự đăng ký tham gia, hệ thống chép Seed mặc định **đã lưu** vào `match_participants`. Người chưa có mặc định hoặc khách để trống; không lấy Seed lịch sử thay thế. Sửa mặc định không cập nhật người đã có trong trận. Trận tồn tại trước migration giữ nguyên mọi giá trị đã lưu; nếu còn trống, người quản lý nhập Seed theo trận.

Thành viên được xem seed của nhau theo từng trận. Chỉ Admin hoặc tài khoản có policy quản lý seed trận được thay đổi seed.

### 2.2. Random key

Mỗi lần hệ thống sinh đội hình có một `random_key`. Cùng dữ liệu đầu vào và cùng key phải cho cùng kết quả để có thể kiểm tra lại. `random_key` không phải seed trình độ của thành viên.

### 2.3. Khoản thu phạt thua

Loại thu bổ sung cờ:

```text
Tính là phạt thua khi chia đội: Có/Không
```

Tên kỹ thuật đề xuất là `is_loss_penalty`, thay vì `is_penalty`, vì các khoản phạt khác như đi trễ không phản ánh kết quả trận.

Một thành viên được suy luận là thua một trận khi có ít nhất một khoản phải thu của trận đó, thuộc loại thu được đánh dấu `is_loss_penalty`. Nhiều dòng hoặc số lượng lớn hơn 1 trong cùng trận vẫn chỉ tính là **một trận thua**.

Không dùng lịch sử nộp tiền để suy luận thắng/thua vì tiền nộp không được phân bổ vào từng khoản phải thu. Cũng không dùng số tiền phạt làm trọng số chính vì đơn giá có thể thay đổi theo thời gian.

### 2.4. Thắng/thua suy luận

Nếu club bảo đảm mọi người thuộc đội thua đều luôn phát sinh khoản phạt thua, có thể suy luận:

```text
Số trận thua = số trận tham gia có khoản phạt thua
Số trận thắng = số trận tham gia đã hoàn tất không có khoản phạt thua
Tỷ lệ thua = số trận thua / số trận tham gia hợp lệ
```

Một trận chỉ được xem là đã hoàn tất cho thống kê khi đã lưu thứ hạng đội hoặc có ít nhất một khoản phạt thua. Trận chưa nhập kết quả không được mặc định là thắng.

Nếu quy tắc phạt không được nhập đầy đủ, “không có khoản phạt” chỉ có nghĩa là **không bị ghi nhận phạt**, chưa chắc là thắng. UI và báo cáo phải ghi rõ đây là dữ liệu suy luận.

### 2.5. Điểm phong độ

Từ ngày 07/08/2026, dữ liệu chính để tính phong độ là thứ hạng đã ghi nhận của đội. Khoản phạt thua chỉ là nguồn dự phòng cho trận lịch sử chưa có kết quả chính thức.

Điểm của một trận được lưu theo thang `0–10000`:

```text
Điểm trận = (Số đội - Thứ hạng) / (Số đội - 1) × 10000
```

Các đội đồng hạng nhận cùng điểm. Ví dụ trận bốn đội: hạng 1 nhận 10000, hạng 2 nhận 6667, hạng 3 nhận 3333 và hạng 4 nhận 0.

Điểm phong độ dùng tối đa 10 kết quả gần nhất trước ngày của trận đang chia. Trận mới nhất có trọng số `1`, mỗi trận cũ hơn nhân tiếp `0,9`. Dữ liệu nền tương đương ba trận ở mức trung lập 5000:

```text
Điểm phong độ =
[Tổng(Điểm trận × Trọng số) + 3 × 5000]
÷ [Tổng trọng số + 3]
```

Người chưa có dữ liệu nhận 5000. Chỉ đánh dấu phong độ thấp khi đã có tối thiểu 3 trận và điểm dưới 4000. Seed vẫn là yếu tố năng lực chính; Điểm phong độ chỉ dùng sau Seed để phân bổ đều người đang có kết quả thấp và cân bằng điểm trung bình giữa các đội.

## 3. Điều kiện trước khi chia đội

Hệ thống chỉ cho bấm **Tạo đội** khi đồng thời thỏa mãn:

1. Trận đã được tạo và có danh sách người tham gia.
2. Số đội do người thao tác nhập là số nguyên và lớn hơn hoặc bằng 2.
3. Có ít nhất 10 người tham gia và số đội không vượt quá số người.
4. Tất cả người tham gia đều đã có Seed Tier 1–7.
5. Có ít nhất 2 ứng viên bắt gôn; mỗi đội có ít nhất 4 cầu thủ sân.
6. Tier và khả năng bắt gôn đã được lưu, khóa cho phiên bản đội hình đang chuẩn bị.

Nếu thiếu seed, hệ thống không tự gán Tier 3. UI hiển thị danh sách cụ thể những người còn thiếu và đưa con trỏ đến ô seed đầu tiên cần nhập.

Quân số các đội phải chênh nhau không quá 1. Mỗi đội có tối đa một thủ môn riêng. Với từ 3 đội trở lên, đội không có thủ môn riêng được mượn thủ môn từ đội đang nghỉ.

Quân số tối thiểu được tính bằng `4 × số đội + min(số ứng viên thủ môn, số đội)`. Ví dụ 14 người/3 đội/2 thủ môn được chia `5–5–4`; 19 người/4 đội/3 thủ môn được chia `5–5–5–4`.

Đội không có thủ môn riêng có thể chỉ chứa 4 người vì người thứ năm là thủ môn mượn. Mọi đội vẫn phải có đủ 4 cầu thủ sân; người dư được phân bổ làm dự bị.

Nếu có ít hơn 2 người được đánh dấu có thể bắt gôn, hệ thống chặn thao tác. Hai đội vẫn bắt buộc có đủ 2 thủ môn; từ 3 đội trở lên cho phép mượn thủ môn vì các trận diễn ra lần lượt.

## 4. Workflow giao diện

### 4.1. Từ danh sách trận

Mỗi trận có các thao tác tùy quyền và trạng thái:

```text
Bình chọn | Xem | Tạo đội/Xem đội | Sửa | Xóa
```

`Bình chọn` dành cho User có `member_id`. Thành viên có thể chọn `GOING` / `NOT_GOING`, khai báo khả năng chụp gôn và xem thống kê RSVP cho đến khi trận đã được bốc thăm hoặc có đội hình xác nhận.

`Tạo đội` điều hướng đến trang riêng, đề xuất route `/matches/[matchId]/teams`. Không dùng popup vì màn hình có nhiều bước, bảng thống kê và thao tác kéo/thả.

### 4.2. Bước 1 — Kiểm tra người tham gia và nhập seed

Trang tạo đội tải toàn bộ người đã được check tham gia trận và hiển thị:

| Thành viên | Seed trận này | Thủ môn? | Số trận | Hạng nhất | Phong độ |
|---|---|---:|---:|---:|---:|

- Seed Tier 1–7 và checkbox có thể bắt gôn có thể nhập nhanh ngay trong bảng. Checkbox mặc định lấy từ vị trí mong muốn trong CV và vẫn được phép chỉnh riêng cho trận.
- Seed được lưu trên bản ghi người tham gia của trận hiện tại, không ghi ngược vào bảng Seed mặc định.
- Dropdown hiển thị Seed đã nạp hoặc đã chỉnh của chính trận đó. Nếu chưa có thì để trống cho người quản lý đánh giá trước khi khóa.
- Người thiếu seed được tô cảnh báo.
- Thành viên không thuộc danh sách tham gia không xuất hiện trong trình tạo đội.

### 4.3. Bước 2 — Lưu và khóa tier

Người có quyền quản lý Seed bấm **Lưu và khóa tier**. Hệ thống lưu seed trên từng người tham gia trận và chụp snapshot vào phiên bản đội hình hiện tại.

- Khi đang khóa, dropdown seed chuyển sang chỉ đọc.
- Trước lần bốc thăm đầu tiên, người có quyền quản lý Seed có thể mở khóa để đánh giá lại.
- Sau lần bốc thăm đầu tiên của bản nháp, chỉ Admin được mở khóa Seed; thao tác này xóa đội hình nháp đã sinh vì đầu vào đã thay đổi.
- Người tổ chức hoặc Thủ quỹ muốn đánh giá lại Seed phải xác nhận đội hình hiện tại rồi tạo phiên bản mới.
- Seed của trận khác hoặc việc đánh giá lại sau này không làm đổi đội hình lịch sử.

### 4.4. Bước 3 — Cấu hình

Người có quyền quản lý đội nhập:

- số đội, tối thiểu 2;
- cửa sổ phong độ, mặc định 10 trận tham gia gần nhất;
- tên hoặc màu đội nếu cần.

UI hiển thị ngay quân số dự kiến từng đội và cảnh báo số thủ môn.

### 4.5. Bước 4 — Tạo đội

Sau khi hợp lệ, người có quyền quản lý đội bấm **Tạo đội**. Hệ thống sinh một đội hình nháp cân bằng và lưu một snapshot bất biến của kết quả bốc thăm gốc.

- Admin được bấm **Chia lại** trong cùng bản nháp. Mỗi lần chia lại thay thế đội hình nháp và snapshot bốc thăm gốc bằng kết quả mới nhất.
- Người tổ chức và Thủ quỹ không được chia lại sau lần bốc thăm đầu tiên. Họ chỉ được đổi người thủ công, lưu và xác nhận đội hình.
- Nếu người không phải Admin cần một kết quả random khác, phải xác nhận đội hình hiện tại, tạo phiên bản mới, đánh giá/khóa Seed và thực hiện lần bốc thăm đầu tiên của phiên bản mới.
- Không lưu lịch sử của mọi lần random thử; mỗi phiên bản chỉ giữ snapshot kết quả random gần nhất trước khi điều chỉnh thủ công.

### 4.6. Bước 5 — Kiểm tra và chỉnh thủ công

Mỗi đội hiển thị:

- danh sách thành viên và seed;
- số người;
- số thủ môn;
- tổng điểm cầu thủ sân;
- số lượng từng Tier 1–7 của cầu thủ sân;
- điểm phong độ trung bình và số người phong độ thấp.

Người có quyền quản lý đội được đổi người giữa các đội. Sau mỗi thay đổi, hệ thống tính lại các chỉ số và cảnh báo nếu vi phạm quân số hoặc phân bổ thủ môn. Các điều chỉnh thủ công chỉ thay đổi đội hình nháp hiện tại, không thay đổi snapshot bốc thăm gốc.

### 4.7. Bước 6 — Xác nhận

Chỉ cho **Xác nhận đội hình** khi các ràng buộc cứng đều hợp lệ. Phiên bản xác nhận là đội hình được thành viên nhìn thấy mặc định.

Sau xác nhận, không sửa trực tiếp phiên bản đó. Người có quyền quản lý đội bấm **Tạo phiên bản mới**, hệ thống sao chép đội hình hiện hành thành một bản nháp mới. Khi phiên bản mới được xác nhận, phiên bản cũ chuyển thành `SUPERSEDED` nhưng vẫn giữ để audit.

Quy ước này đáp ứng đồng thời:

- “chỉ lưu bản cuối”: không lưu các lần random nháp;
- “thay đổi tạo phiên bản mới”: giữ các bản đã từng được xác nhận.

### 4.8. Xem và chia sẻ đội hình

- Ở chi tiết trận, chế độ **Theo đội** hiển thị đồng thời toàn bộ card đội trên PC. Trên mobile dùng tab từng đội để tránh trang quá dài.
- Admin hoặc Người tổ chức có thể bật trang đội hình công khai sau khi đã xác nhận đội hình.
- Liên kết công khai dùng token ngẫu nhiên, có thể tắt hoặc tạo lại để vô hiệu hóa liên kết cũ.
- Trang công khai chỉ hiển thị tên đội bóng, logo, ngày thi đấu, tên đội, tên/avatar/số áo cầu thủ thuộc phiên bản đã xác nhận gần nhất.
- Không công khai Seed, Điểm phong độ, khoản thu, công nợ, số điện thoại hoặc thao tác quản trị.
- Avatar và logo công khai chỉ được trả về khi token còn hiệu lực và thành viên thuộc đội hình xác nhận của chính trận đó.
- Trang công khai cung cấp Open Graph và Twitter Card động. Ảnh preview 1200×630 sử dụng logo, tên đội bóng, ngày thi đấu, tên/màu các đội và tổng quân số; token đã tắt không được tạo metadata hoặc ảnh preview hợp lệ.
- **Xem lại bốc thăm** luôn phát lại snapshot kết quả random gốc của phiên bản, trước mọi lần đổi người thủ công. Đội hình chính thức, kết quả trận và trang công khai vẫn dùng đội hình cuối đã xác nhận.
- Phiên bản lịch sử được tạo trước khi có snapshot bốc thăm gốc được backfill từ đội hình cuối đã lưu. UI phải ghi rõ **Xem lại đội hình lịch sử** và không gọi đây là kết quả bốc thăm gốc, vì phiên bản đó có thể đã từng được điều chỉnh thủ công.

## 5. Thuật toán chia đội

### 5.1. Ràng buộc cứng

- Mọi người tham gia có seed.
- Có ít nhất 10 người tham gia.
- Số đội từ 2 trở lên.
- Số đội không vượt quá số người và không có đội rỗng.
- Chênh lệch quân số tối đa 1.
- Mỗi đội có 0 hoặc 1 thủ môn riêng; tổng số thủ môn thật tối thiểu là 2.
- Mỗi đội có ít nhất 4 cầu thủ sân sau khi loại người được phân công bắt gôn.
- Một người chỉ thuộc một đội trong một phiên bản.
- Người bị khóa đội không được thuật toán chuyển sang đội khác.

Không có phương án thỏa ràng buộc cứng thì phải dừng và thông báo nguyên nhân, không sinh đội hình sai rồi yêu cầu Admin tự phát hiện.

### 5.2. Mục tiêu mềm

Hiện tại chế độ bốc thăm chỉ chấm theo Tier. Công tắc `USE_POSITION_STRENGTH_AND_FORM` đang tắt, nên vị trí, thế mạnh và phong độ chỉ dùng để hiển thị. Tiêu chí đủ công/thủ và cách phân định cầu thủ cùng Tier theo phong độ cũng tạm tắt. Quân số, thủ môn và quy tắc rải Tier 1 vẫn áp dụng. Các tỷ lệ 75/20/5 và bước chọn người theo công/thủ bên dưới mô tả chế độ đầy đủ khi bật lại.

Trong các phương án hợp lệ, hệ thống tối thiểu hóa hàm chi phí khái niệm:

Sau khi thỏa các ràng buộc cứng, điểm so sánh phương án được chuẩn hóa theo tỷ lệ:

```text
Điểm mềm = 75% × chênh lệch sức mạnh Tier
          + 20% × chênh lệch vị trí/thế mạnh
          +  5% × chênh lệch Điểm phong độ
```

Trước khi so điểm mềm, chênh lệch Seed của đội hình ra sân năm người được ưu tiên mạnh: phần chênh vượt quá **1 điểm Seed** chịu hệ số phạt lớn và không được vị trí hoặc phong độ bù lại. Tier 1 vẫn phải được rải với chênh lệch số lượng tối đa 1; Tier 2–7 được phép lệch số lượng khi cần bù cho một Tier mạnh hiếm và làm tổng Seed công bằng hơn. Bên trong thành phần Tier, đội hình năm người chiếm 90%, sức mạnh toàn bộ danh sách kể cả dự bị chiếm 10%.

Sức mạnh Tier của một đội được tính trên đội hình thực tế sân 5: **4 cầu thủ sân mạnh nhất phù hợp công/thủ + 1 thủ môn**. Tier thủ môn chỉ tính 10%. Đội mượn thủ môn dùng Tier và phong độ trung bình của các thủ môn thật làm giá trị đại diện, nhưng không tạo hoặc nhân đôi thành viên. Các cầu thủ dự bị thực sự ngoài nhóm năm người chỉ đóng góp 25%.

Mỗi cầu thủ đa vị trí chỉ được gán một vai trò ảo trong lúc chấm phương án, tránh một người đồng thời bị đếm là hậu vệ, tiền vệ và tiền đạo. Vị trí và thế mạnh được ưu tiên trên đội hình chính (80% điểm chiến thuật), phần dự bị chỉ chiếm 20%.

Không cố xếp tất cả người từng thua nhiều vào cùng đội. Chỉ số thua nên dùng tỷ lệ trong **10 trận tham gia gần nhất** thay vì tổng thua trọn đời, tránh bất lợi cho người đã tham gia club lâu hơn.

Các tỷ lệ là cấu hình kỹ thuật ban đầu. Chưa mở UI cho Admin chỉnh để tránh cấu hình khó hiểu; có thể bổ sung sau khi có dữ liệu thực tế.

### 5.3. Các bước thực thi đề xuất

1. Sinh `random_key`, tạo 128 phương án đầu vào và xáo người trong các nhóm tương đương.
2. Chọn tối đa một thủ môn riêng cho mỗi đội từ các ứng viên; toàn đội hình cần ít nhất 2 thủ môn thật.
3. Giữ một chỗ cho đội có thủ môn riêng; đội còn lại nhận đủ 4 cầu thủ sân và được đánh dấu mượn thủ môn.
4. Xếp thủ môn sau cùng; Tier thủ môn nhân hệ số 0,10 và Điểm phong độ thủ môn nhân hệ số 0,15.
5. Với bóng đá sân 5, đội hình chính dùng đúng 1 thủ môn và 4 cầu thủ sân có tổng Tier tốt nhất trong các phương án vẫn bảo đảm khả năng tấn công lẫn phòng thủ; phong độ chỉ dùng để phân định nhẹ giữa các phương án gần nhau.
6. Tier 1 giữa các đội chênh tối đa 1. Ví dụ có 4 cầu thủ Tier 1 và 2 đội thì bắt buộc chia 2–2; các Tier còn lại được dùng để bù tổng sức mạnh đội hình thay vì bắt buộc chia đều riêng từng Tier.
7. Cân bằng sức mạnh và phong độ của đội hình chính trước; phần cầu thủ dự bị chỉ mang trọng số 25% trong điểm cân bằng tổng.
8. Lọc các phương án có chênh Seed đội hình năm người tốt nhất, ưu tiên ngưỡng tối đa 1 điểm.
9. Trong nhóm phương án có chi phí gần tối ưu, random chọn giữa các cấu trúc đội thực sự khác nhau; việc chỉ đảo tên Đội A/B không được tính là một phương án mới.
10. Khi chưa tìm được phương án trong ngưỡng Seed, tiếp tục hoán đổi cặp hoặc vòng ba người để giảm chênh lệch mà không phá ràng buộc cứng.

Đây là bài toán nhiều mục tiêu: quân số, kỹ năng, tier, thủ môn và lịch sử thua có thể cạnh tranh nhau. Vì vậy UI nên hiển thị các chỉ số cân bằng, không tuyên bố kết quả là “công bằng tuyệt đối”.

## 6. Báo cáo phong độ phục vụ chia đội

### 6.1. Phạm vi dữ liệu

Mặc định lấy 10 trận có kết quả gần nhất trước ngày của trận đang chia. Không tính trận tương lai, trận bị xóa hoặc trận chưa có kết quả hợp lệ. Ưu tiên dữ liệu `RECORDED` từ thứ hạng; chỉ dùng khoản phạt thua hợp lệ khi chưa có kết quả chính thức.

### 6.2. Chỉ số

- Tổng số trận có kết quả trong cửa sổ nhìn lại.
- Số lần hạng nhất và không hạng nhất.
- Điểm phong độ đã điều chỉnh theo độ mới và dữ liệu nền.
- Số trận lấy từ nguồn suy luận vẫn được đánh dấu trong thông tin thành viên. Độ tin cậy được tính nội bộ khi điều chỉnh Điểm phong độ nhưng không hiển thị tại bảng Seed và không trực tiếp tham gia chia đội.

### 6.3. Quy tắc dữ liệu thiếu

- Người chưa có trận lịch sử: Điểm phong độ trung lập 50, không xem là thắng hoặc thua.
- Trận có khoản phạt nhưng không gắn `match_id`: không dùng suy luận kết quả.
- Loại thu được bật cờ phạt sau này: cần quyết định có áp dụng hồi tố hay chỉ các khoản phát sinh mới. Khuyến nghị dùng snapshot cờ trên `MemberCharge` để lịch sử không đổi.

### 6.4. Giới hạn cần hiển thị

Báo cáo phân biệt rõ kết quả chính thức và số trận còn phải suy luận từ khoản phạt. Admin nhập thứ hạng cho từng đội trên phiên bản đội hình đã xác nhận. Nhiều đội được phép đồng hạng khi không tranh hạng; các đội đồng hạng nhận cùng Điểm phong độ của thứ hạng đó. Hệ thống vẫn tự tạo `hạng - 1` lần phạt cho mỗi thành viên của các đội không đứng hạng 1; không cần nhập tỷ số.

## 7. Mô hình dữ liệu đề xuất

### 7.1. Bổ sung `match_participants`

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| seed_tier | enum | NULL, TIER_1…TIER_7; GOALKEEPER chỉ giữ để đọc lịch sử cũ |
| goalkeeper_available | boolean | có thể bắt gôn trong trận hiện tại |
| seed_evaluated_at | timestamptz | thời điểm đánh giá seed cho trận |
| seed_evaluated_by | uuid | người đánh giá seed cho trận |

Không thêm `seed_tier` vào `members`. Muốn xem lịch sử seed của một thành viên thì truy vấn các `match_participants` theo thời gian.

### 7.2. Bổ sung `charge_types`

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| is_loss_penalty | boolean | loại thu được dùng suy luận trận thua, mặc định false |

Để bảo toàn lịch sử, `member_charges` nên lưu thêm `is_loss_penalty_snapshot` tại thời điểm phát sinh.

### 7.3. `match_team_versions`

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| id | uuid | PK |
| match_id | uuid | FK matches |
| version | integer | phiên bản đã xác nhận thứ mấy |
| status | enum | DRAFT, CONFIRMED, SUPERSEDED |
| random_key | varchar(100) | tái hiện lần sinh hiện tại |
| team_count | smallint | số đội, >= 2 |
| lookback_matches | smallint | mặc định 10 |
| tier_locked_at | timestamptz | thời điểm khóa seed |
| tier_locked_by | uuid | người khóa seed |
| metrics | jsonb | snapshot chỉ số cân bằng |
| created_by | uuid | người tạo |
| created_at | timestamptz | thời điểm tạo |
| confirmed_at | timestamptz | thời điểm xác nhận |

Mỗi trận có tối đa một `DRAFT` và một `CONFIRMED` hiện hành. Các bản xác nhận cũ mang trạng thái `SUPERSEDED`.

### 7.4. `match_teams`

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| id | uuid | PK |
| version_id | uuid | FK match_team_versions |
| team_index | smallint | thứ tự đội |
| name | varchar(80) | Đội A, Đội B... |
| color | varchar(20) | màu nhận diện |
| member_count | smallint | snapshot quân số |
| goalkeeper_count | smallint | snapshot số thủ môn |
| outfield_skill_score | integer | snapshot điểm cầu thủ sân |
| form_score_total | integer | tổng Điểm phong độ của đội theo thang 0–10000 |
| low_form_count | integer | số người phong độ thấp đã phân bổ vào đội |

### 7.5. `match_team_members`

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| id | uuid | PK |
| team_id | uuid | FK match_teams |
| version_id | uuid | FK match_team_versions, phục vụ ràng buộc duy nhất |
| participant_id | uuid | FK match_participants |
| seed_tier_snapshot | enum | seed lúc khóa tier |
| goalkeeper_available_snapshot | boolean | snapshot khả năng bắt gôn của trận |
| assigned_as_goalkeeper | boolean | người này được xếp bắt gôn trong đội hình |
| recent_match_count_snapshot | smallint | số trận trong cửa sổ |
| recent_loss_count_snapshot | smallint | số trận thua suy luận |
| recent_loss_rate_snapshot | numeric | tỷ lệ thua suy luận |
| form_score_snapshot | integer | Điểm phong độ tại thời điểm chia đội |
| form_confidence_snapshot | integer | độ tin cậy của dữ liệu theo thang 0–10000 |
| inferred_match_count_snapshot | integer | số trận trong cửa sổ lấy từ khoản phạt |
| is_locked | boolean | khóa đội khi chia lại |
| display_order | integer | thứ tự hiển thị |

### 7.6. `member_match_stats`

Mỗi dòng là kết quả của một thành viên trong một trận. Bảng này là nguồn dữ liệu riêng cho Điểm phong độ và không phụ thuộc vào việc khoản phạt còn tồn tại sau khi đã ghi nhận kết quả chính thức.

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| id | uuid | PK |
| club_id | uuid | FK clubs |
| member_id | uuid | FK members |
| match_id | uuid | FK matches |
| team_version_id | uuid | phiên bản đội hình tạo kết quả |
| team_id | uuid | đội của thành viên |
| played_on | date | ngày thi đấu phục vụ truy vấn lịch sử |
| team_count | integer | số đội khi ghi nhận kết quả |
| placement | integer | thứ hạng của đội |
| is_tied | boolean | kết quả có đồng hạng hay không |
| result | enum | WIN, LOSS hoặc UNRANKED |
| source | enum | RECORDED hoặc PENALTY_INFERRED |
| placement_score | integer | điểm riêng của trận, 0–10000 |
| formula_version | integer | phiên bản công thức |
| calculated_at | timestamptz | thời điểm đồng bộ thống kê |

`(member_id, match_id)` là duy nhất. Khi nhập hoặc sửa kết quả, các dòng của trận được tạo lại trong cùng transaction với thứ hạng và khoản phạt. Kết quả chính thức thay thế dữ liệu `PENALTY_INFERRED`.

## 8. Ràng buộc dữ liệu

- `(match_id, version)` là duy nhất.
- `(version_id, team_index)` là duy nhất.
- Một `participant_id` chỉ xuất hiện một lần trong một version.
- Dữ liệu mới chỉ nhận Seed Tier 1–7; `GOALKEEPER` chỉ được đọc để tương thích lịch sử.
- `team_count >= 2`, `lookback_matches > 0`.
- Không xác nhận nếu tổng người dưới 10 hoặc quân số giữa các đội chênh quá 1.
- Không xác nhận nếu có đội có hơn một thủ môn, toàn đội hình có ít hơn 2 thủ môn hoặc có đội dưới 4 cầu thủ sân.
- Xóa mềm trận làm ẩn đội hình nhưng không xóa audit/version.
- Chia đội không tự tạo, sửa hoặc xóa khoản thu tài chính.

## 9. Quyền và tracking

Các policy mới:

```text
match_seed.view
match_seed.manage
match_teams.view
match_teams.manage
match_form_report.view
```

Mặc định:

| Quyền | Admin | Thủ quỹ | Thành viên |
|---|---:|---:|---:|
| Xem seed | Có | Có | Có |
| Sửa seed trước khi bốc thăm | Có | Theo policy | Không |
| Mở khóa seed sau khi bốc thăm | Có | Không | Không |
| Xem đội hình xác nhận | Có | Có | Có |
| Tạo/chỉnh/xác nhận đội | Có | Theo policy | Không |
| Chia lại trong cùng bản nháp | Có | Không | Không |
| Xem phong độ suy luận | Có | Có | Theo policy |

Activity log tối thiểu ghi: đánh giá/thay đổi seed của trận, khóa/mở khóa tier, tạo bản nháp, chia lại, di chuyển thủ công, xác nhận và tạo phiên bản mới.

## 10. Tình huống biên

- 9 người, 2 đội: chặn vì tổng danh sách chưa đủ 10 người.
- 16 người, 3 đội: hợp lệ với quân số 6–5–5.
- 2 ứng viên thủ môn, 3 đội, 14 người: chia `5–5–4`; một đội mượn thủ môn.
- 3 ứng viên thủ môn, 4 đội, 19 người: chia `5–5–5–4`; một đội mượn thủ môn.
- 4 ứng viên thủ môn, 3 đội: chọn 3 người làm thủ môn, mỗi đội đúng 1 người; người còn lại vẫn có thể được chia như cầu thủ sân.
- Có người thiếu seed: chặn và liệt kê đúng người cần nhập.
- Tất cả cầu thủ sân cùng tier: cân bằng theo quân số và phong độ, random quyết định giữa các phương án tương đương.
- Người chưa có lịch sử: dùng mức phong độ trung tính.
- Xóa người tham gia sau khi đã có nháp: làm nháp mất hiệu lực và yêu cầu sinh lại.
- Thay đổi danh sách tham gia sau xác nhận: bắt buộc tạo phiên bản mới.
- Người tổ chức hoặc Thủ quỹ sửa ngày/danh sách tham gia sau khi đã bốc thăm: chặn để không vô hiệu hóa bản nháp và né quy trình tạo phiên bản mới.
- Đổi người thủ công rồi xác nhận: đội hình chính thức dùng danh sách đã đổi; **Xem lại bốc thăm** vẫn phát đúng danh sách random gốc.

## 11. Tiêu chí nghiệm thu chính

1. Không thể chia đội khi thiếu seed, số đội dưới 2, có dưới 2 thủ môn thật hoặc có đội dưới 4 cầu thủ sân.
2. Thủ môn luôn được phân bổ với chênh lệch không quá 1.
3. Mọi thành viên tham gia xuất hiện đúng một lần trong kết quả.
4. Cùng đầu vào và `random_key` tái hiện cùng đội hình.
5. Bấm chia lại trước xác nhận không tạo lịch sử đội hình rác.
6. Sau xác nhận, thay đổi chỉ được thực hiện qua phiên bản mới.
7. Seed được đánh giá riêng cho từng trận và snapshot của phiên bản cũ không thay đổi khi trận khác được đánh giá lại.
8. Khoản phạt thua được đếm theo trận, không theo số tiền đã nộp.
9. Thành viên được xem seed của nhau và đội hình đã xác nhận theo policy.
10. Kết quả vẫn cho phép Admin chỉnh thủ công nhưng không được xác nhận khi vi phạm ràng buộc cứng.

## 12. Cơ sở thiết kế thuật toán

Bài toán lập đội công bằng với nhiều tiêu chí là bài toán tối ưu tổ hợp, thường cần cân bằng nhiều mục tiêu và dùng heuristic thay vì kỳ vọng một phép chia đơn giản luôn cho nghiệm tối ưu. Thiết kế trên áp dụng random có kiểm soát, phân bổ ban đầu và local search theo hướng đó:

- [Fair Team Formation: a Multi-Objective Optimization Approach](https://arxiv.org/abs/2011.11611)
- [Fair Team Formation in Multiple Task-oriented Groups](https://arxiv.org/abs/2002.11621)

Các nguồn chỉ định hướng phương pháp tối ưu. Quy tắc Tier, thủ môn, tối thiểu 10 người tổng, tối thiểu 4 cầu thủ sân/đội và suy luận phạt thua là nghiệp vụ riêng của FCFUND.
