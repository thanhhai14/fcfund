# FCFund UI 2.0 — Báo cáo rà soát và lộ trình UI 2.1

Tôi đã rà soát lại **FCFund UI 2.0 dưới góc độ người sử dụng thực tế**, không chỉ đánh giá màu sắc, khoảng cách hay kích thước nút mà còn xem xét ý nghĩa nghiệp vụ, cách người dùng ra quyết định và những tình huống dễ thao tác nhầm.

Tôi đã đối chiếu mã nguồn phiên bản `3226b0a`, tài liệu quy chuẩn UI và kiểm tra trực tiếp trên UAT bằng Chrome, bao gồm tài khoản Admin và Thành viên.

Nhận định của tôi là **FCFund đã tương đối hoàn thiện về mặt nhận diện giao diện, nhưng trải nghiệm nghiệp vụ vẫn còn một số điểm cần cải thiện đáng kể**, đặc biệt ở phần quản lý tài chính và chia đội.

## 1. Đánh giá tổng quan

Đây là điểm đánh giá định tính của tôi, không phải kết quả đo tự động.

| Hạng mục | Điểm | Nhận xét |
|---|---:|---|
| Nhận diện thương hiệu | 9/10 | Có bản sắc riêng, màu sắc nhất quán |
| Bố cục tổng thể | 8.5/10 | Phân vùng rõ ràng |
| Giao diện mobile | 8/10 | Một số vùng thao tác còn nhỏ |
| Hệ thống nút | 8/10 | Đồng bộ hơn nhưng còn nhiều nút không cần thiết |
| Từ ngữ và nhãn nghiệp vụ | 6.5/10 | Một số thuật ngữ dễ gây hiểu nhầm |
| Trải nghiệm quản lý tài chính | 6.5/10 | Phạm vi số liệu chưa nhất quán |
| Trải nghiệm tổ chức trận đấu | 7.5/10 | Nhiều chức năng nhưng chưa tối ưu thứ tự thao tác |
| Trải nghiệm Giải đấu | 8/10 | Có thể cải thiện luồng tổ chức |
| Phòng tránh thao tác nhầm | 6.5/10 | Còn tình huống xác nhận sai dữ liệu |
| Khả năng tiếp cận | 7/10 | Cần cải thiện vùng chạm và chữ nhỏ |

**Đánh giá chung: 7.6/10.**

Tôi không đề xuất thiết kế lại toàn bộ giao diện lần nữa. Bước tiếp theo nên tập trung vào UX và tính chính xác của nghiệp vụ.

## 2. Những vấn đề cần ưu tiên xử lý

Tôi phát hiện một số vấn đề không đơn thuần là giao diện mà có thể khiến người dùng hiểu nhầm hoặc ghi nhận sai dữ liệu.

### 2.1. Báo cáo theo kỳ — chuyển Danh sách sang Thẻ làm thay đổi công nợ

**Mức độ: Rất cao — đã tái hiện trên UAT.**

Tôi thực hiện thử nghiệm:

1. Mở Báo cáo theo kỳ.
2. Chọn lọc Đang nợ.
3. Chuyển sang Danh sách.
4. Ẩn các cột loại thu.
5. Chuyển sang Thẻ.

Kết quả:

| Thao tác | Số thành viên đang nợ |
|---|---:|
| Danh sách ban đầu | 5 |
| Danh sách sau khi ẩn loại thu | 1 |
| Chuyển sang Thẻ | 5 |

Nguyên nhân là chế độ Danh sách tính lại công nợ theo các cột được chọn, nhưng chế độ Thẻ lại sử dụng toàn bộ khoản phát sinh.

Trong khi đó, phần xuất ảnh vẫn nhận cấu hình cột đang ẩn.

Điều này dẫn đến nguy cơ người dùng nhìn thấy một số tiền trên màn hình nhưng xuất ảnh lại ra số tiền khác.

Trang báo cáo công khai cũng đang xử lý việc ẩn loại thu khác với trang nội bộ.

**Đề xuất:**

Tách rõ hai chức năng:

- **Loại thu tính vào báo cáo:** quyết định số tiền.
- **Cột hiển thị:** chỉ quyết định thông tin được trình bày.

```text
┌────────────────────────────────────────────┐
│ Loại thu tính vào báo cáo (2/3)         ⌄ │
├────────────────────────────────────────────┤
│ ☑ Quỹ tháng                               │
│ ☑ Huân chương                             │
│ ☐ Trận lẻ                                 │
└────────────────────────────────────────────┘
```

Khi đã chọn thì Danh sách, Thẻ và ảnh xuất phải sử dụng cùng một tập dữ liệu.

Không thay đổi công thức nghiệp vụ hiện tại của đội.

Nguồn: [report-collections.tsx](../../src/components/report-collections.tsx#L246).

### 2.2. Khoản phải thu — số liệu tổng không đồng bộ với bộ lọc

**Mức độ: Cao — đã tái hiện trên UAT.**

Kết quả kiểm tra:

| Trạng thái | Tổng trên đầu trang | Danh sách bên dưới |
|---|---:|---:|
| Mặc định | 500 khoản | 94 kết quả |
| Tìm kiếm không có dữ liệu | 500 khoản | 0 kết quả |

Nguyên nhân là đầu trang tính toàn bộ lịch sử, nhưng danh sách mặc định lọc 30 ngày.

Điều này khác với Thu & chi, nơi các thẻ thống kê đã tính theo bộ lọc.

**Đề xuất thiết kế:**

```text
┌────────────────┬────────────────┬────────────────┐
│ Khoản phát sinh│ Tổng phải thu  │ Thành viên     │
│       94       │  5.650.000 ₫   │       26       │
│ Theo bộ lọc    │ Theo bộ lọc    │ Có phát sinh   │
└────────────────┴────────────────┴────────────────┘

┃ [Tìm thành viên...] [Loại thu] [Ngày] [Sắp xếp]
```

Các số tiền và số thành viên trong bản vẽ chỉ để minh họa.

Nguồn: [charges/page.tsx](../../src/app/(app)/charges/page.tsx#L67).

### 2.3. Thu & chi — Điều chỉnh quỹ chưa thể hiện rõ tăng hay giảm

**Mức độ: Rất cao.**

Hiện tại khi thêm giao dịch có bốn lựa chọn:

- Thành viên nộp tiền.
- Thu khác.
- Khoản chi.
- Điều chỉnh quỹ.

Tôi đã kiểm tra trên UAT và nhận thấy khi chọn Điều chỉnh quỹ:

- Không có lựa chọn tăng hoặc giảm quỹ.
- Ô số tiền chỉ cho phép số dương.
- Danh mục vẫn hiển thị cả danh mục Thu và Chi.

Trong mã xử lý, nếu không truyền chiều giao dịch thì Điều chỉnh quỹ mặc định được ghi nhận là tiền vào.

Như vậy người dùng muốn giảm số dư quỹ nhưng chọn nhầm Điều chỉnh quỹ có thể làm tăng số dư.

**Đề xuất:**

```text
Loại giao dịch
[ Điều chỉnh quỹ                         ⌄ ]

Hình thức điều chỉnh
[  + Tăng quỹ  ] [  − Giảm quỹ  ]

Số tiền
[ 100.000                              ₫ ]

Số dư trước điều chỉnh        5.000.000 ₫
Số dư sau điều chỉnh          4.900.000 ₫

Lý do điều chỉnh *
[                                       ]

               [ Xác nhận giảm quỹ ]
```

Đồng thời lọc danh mục theo đúng chiều giao dịch và yêu cầu lý do khi điều chỉnh.

Nguồn: [transactions/page.tsx](../../src/app/(app)/transactions/page.tsx#L80) và [mutations.ts](../../src/app/(app)/mutations.ts#L986).

### 2.4. Chia đội — có thể xác nhận khi chưa lưu điều chỉnh

**Mức độ: Rất cao — phát hiện qua mã nguồn, chưa thực hiện xác nhận thật.**

Hiện tại sau khi bốc thăm có hai nút:

```text
[ Lưu điều chỉnh ]

[ Xác nhận đội hình ]
```

Hai nút nằm trong hai form độc lập.

Nếu người tổ chức:

1. Đổi đội cho một vài cầu thủ.
2. Quên bấm Lưu điều chỉnh.
3. Bấm Xác nhận đội hình.

Thì thao tác xác nhận đọc đội hình đã lưu trong database, không lấy các thay đổi chưa lưu trên màn hình.

Đây là tình huống rất dễ xảy ra khi tổ chức trận đấu ngoài sân.

**Đề xuất:**

```text
┌────────────────────────────────────────────┐
│ ⚠ Có 3 thay đổi chưa lưu                  │
│                                            │
│ [Hoàn tác]            [Lưu 3 thay đổi]     │
└────────────────────────────────────────────┘

[        Xác nhận đội hình (khóa)            ]
```

Sau khi lưu thành công mới cho xác nhận.

Hoặc tốt hơn, cho phép:

```text
[ Lưu bản nháp ]     [ Lưu và xác nhận ]
```

Trong đó Lưu và xác nhận phải xử lý đồng thời để không xảy ra tình trạng lưu một phần.

Nguồn: [teams/page.tsx](../../src/app/(app)/matches/%5Bid%5D/teams/page.tsx#L269) và [teams/actions.ts](../../src/app/(app)/matches/%5Bid%5D/teams/actions.ts#L459).

### 2.5. Chia sẻ báo cáo — link không mang theo kỳ đang xem

**Mức độ: Cao.**

Hiện tại nút chia sẻ sử dụng đường dẫn cố định:

`/public/report?tab=balances`

Nếu Thủ quỹ chọn tháng 8 đến tháng 10, sau đó chia sẻ, người nhận có thể mở báo cáo theo kỳ mặc định khác.

Người gửi và người nhận tưởng rằng đang xem cùng một báo cáo nhưng thực tế có thể không phải.

Đề xuất bổ sung hai lựa chọn:

| Lựa chọn | Hành vi |
|---|---|
| Chia sẻ kỳ đang xem | Giữ tháng bắt đầu, kết thúc và loại thu đã chọn |
| Chia sẻ báo cáo mới nhất | Luôn sử dụng kỳ mặc định của hệ thống |

Không đưa các thông tin tìm kiếm cá nhân hoặc dữ liệu riêng tư vào URL.

## 3. Đánh giá từng chức năng

### 3.1. Tổng quan

**Điểm tốt**

- Đã phân biệt quyền xem.
- Có số dư quỹ và thông tin trận đấu.
- Có đường dẫn nhanh đến các chức năng liên quan.

**Điểm cần cải thiện**

Hiện tại Tổng quan vẫn thiên về trình bày thông tin, chưa trả lời tốt câu hỏi:

> Hôm nay tôi cần làm gì?

Tôi đề xuất thêm khu vực **Việc cần xử lý** theo vai trò.

Ví dụ với Admin:

```text
┌─────────────────────────────────────────┐
│ VIỆC CẦN XỬ LÝ                          │
│                                         │
│ ⚽  Trận 26/12 chưa chia đội          › │
│ 💰  3 giao dịch chờ đối chiếu         › │
│ 🏆  Giải đấu chưa xếp lịch            › │
│ 📋  2 trận chưa ghi kết quả           › │
└─────────────────────────────────────────┘
```

Với Thành viên:

```text
┌─────────────────────────────────────────┐
│ TRẬN ĐẤU TIẾP THEO                      │
│ Thứ Ba · 29/12/2026                     │
│                                         │
│ 14 người tham gia                       │
│                                         │
│ [ Tham gia ]     [ Không tham gia ]     │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│ QUỸ CỦA TÔI                             │
│ Còn phải đóng             150.000 ₫     │
│                                         │
│ [ Xem chi tiết ] [ QR chuyển khoản ]    │
└─────────────────────────────────────────┘
```

Các con số trên là minh họa.

Đây là một trong những cải tiến tôi đánh giá có giá trị sử dụng cao nhất.

### 3.2. Trận đấu

Mặc dù các nút vừa được căn chỉnh đều nhau, tôi cho rằng **số lượng nút vẫn còn quá nhiều**.

Hiện tại một trận có thể hiển thị:

```text
[ Xem bình chọn ] [ Xem đội hình ] [ Xem ]
[ Sửa           ] [ Hủy trận     ] [ Ẩn trận ]
```

Vấn đề:

- Có quá nhiều nút bắt đầu bằng chữ Xem.
- Nút Xem không mô tả đang xem nội dung gì.
- Hủy trận và Ẩn trận có mức độ nổi bật tương đương thao tác thường xuyên.
- Trận đã hủy còn xuất hiện hai nút cùng ghi Đã hủy. Tôi đã xác nhận trường hợp này trên UAT.
- Danh sách đang có 37 thẻ trận trong dữ liệu UAT nhưng chưa có thanh tìm kiếm và lọc theo trạng thái.

**Đề xuất bố cục mới**

```text
┌──────────────────────────────────────────────────┐
│ 26  Thứ Bảy · 26/12/2026       ● Chưa chia đội  ⋯│
│ T12 16 thành viên · 2 GK                         │
│                                                  │
│ Khoản phát sinh                      250.000 ₫   │
│                                                  │
│ [ Bình chọn ] [ Chi tiết ] [ Chia đội ]          │
└──────────────────────────────────────────────────┘
```

Menu `⋯` chứa:

```text
✎  Chỉnh sửa trận
◉  Ẩn trận
───────────────────
✕  Hủy trận
```

Nút chính thay đổi theo vòng đời trận đấu, tùy quyền của người dùng:

| Trạng thái | Hành động chính |
|---|---|
| Đang đăng ký | Bình chọn / Chia đội |
| Đội hình nháp | Tiếp tục chia đội |
| Đã chốt đội | Nhập kết quả |
| Đã có kết quả | Xem kết quả |
| Đã hủy | Xem chi tiết |

Thêm thanh công cụ:

```text
┃ [Tìm trận đấu...] [Khoảng ngày] [Trạng thái] [Sắp xếp]
```

Không cần thiết phải thêm nút Danh sách/Thẻ nếu chế độ thẻ hiện tại đã đáp ứng tốt.

### 3.3. Chi tiết trận đấu

Tôi phát hiện một hướng dẫn chưa phù hợp với nghiệp vụ.

Hiện tại cuối trang có nội dung:

> Muốn đổi người tham gia hoặc khoản thu? Quay lại danh sách trận và chọn Sửa.

Tuy nhiên sau khi xác nhận đội hình, danh sách thành viên trong chức năng Sửa đã bị khóa. Người dùng cần vào Thành viên → Theo đội để bổ sung hoặc thay người trước khi ghi kết quả.

Vì vậy hướng dẫn trên dễ khiến người dùng đi sai nơi.

Đề xuất thay đổi theo trạng thái:

| Trạng thái | Hướng dẫn |
|---|---|
| Chưa chia đội | Chỉnh sửa danh sách tham gia và khoản thu |
| Đội hình nháp | Quay lại chia đội để điều chỉnh |
| Đã chốt đội | Vào Theo đội để thay hoặc bổ sung cầu thủ |
| Đã có kết quả | Đội hình đã khóa theo kết quả trận |
| Đã hủy | Trận đã hủy, chỉ được xem thông tin |

Nên dùng nút dẫn trực tiếp đến chức năng tương ứng thay vì chỉ hướng dẫn bằng văn bản.

### 3.4. Chia đội

Hiện tại chia đội đã có các bước nghiệp vụ tương đối tốt, nhưng người dùng vẫn phải đọc khá nhiều nội dung để biết mình đang ở đâu.

Tôi đề xuất thêm thanh tiến trình:

```text
  ① Thành viên ─── ② Đánh giá Seed ─── ③ Chia đội ─── ④ Xác nhận
       ✓                   ✓                 ●              ○
```

Trên mobile:

```text
Bước 3/4                         Chia đội
━━━━━━━━━━━━━━━━━━━━━━━───────────────
```

Ngoài ra nên có khung kiểm tra điều kiện tự động:

```text
ĐIỀU KIỆN CHIA ĐỘI

✓ 15 thành viên
✓ 15/15 đã có Seed
✓ 3 GK
✓ Đủ điều kiện chia 3 đội

[ Bốc thăm chia đội ]
```

Nếu thiếu điều kiện:

```text
⚠ 2 thành viên chưa có Seed

  Anh Quốc                     [Đánh giá]
  Tường Nguyễn                 [Đánh giá]
```

Không bắt người dùng bấm Chia đội rồi mới biết thiếu gì.

**Các nội dung nên đổi tên**

| Hiện tại | Đề xuất |
|---|---|
| Random key | Mã lượt bốc thăm |
| Lưu điều chỉnh | Lưu đội hình nháp |
| Xác nhận bản cuối | Chốt đội hình |
| Tạo phiên bản mới | Tạo đội hình mới |
| Xem / chỉnh đội | Quản lý đội hình |

Tôi vẫn giữ các thuật ngữ **Seed, Tier, GK** vì đây là những thuật ngữ đội đã thống nhất sử dụng.

### 3.5. Thành viên

**Vấn đề chữ Hạng**

Cột Hạng hiện tại thực chất được tính bằng vị trí của dòng trong danh sách sau khi sắp xếp.

Ví dụ khi sắp xếp tên A–Z, người đầu tiên vẫn được hiển thị `#1`.

Trong khi đó ứng dụng đã có thứ hạng thi đấu, phong độ và các chỉ số thành tích riêng.

Người xem có thể hiểu `#1` là người đứng đầu về thành tích.

Đề xuất:

| Trường hợp | Hiển thị |
|---|---|
| Sắp xếp mặc định | STT |
| Sắp xếp theo tên | STT |
| Sắp xếp theo công nợ | STT |
| Sắp xếp theo thành tích | Hạng |

**Vấn đề thứ tự thông tin**

Tôi đề xuất ưu tiên thông tin người chơi quan tâm trước.

```text
┌─────────────────────────────────────────┐
│ [Avatar] Võ Thọ                    #10  │
│          Biệt danh · Hậu vệ             │
├─────────────────────────────────────────┤
│  Số trận     Thắng / Thua    Phong độ   │
│     25           15 / 10        65      │
├─────────────────────────────────────────┤
│  Hạng 1→4                  8 / 7 / 6 / 4│
│  Chân thuận                       Phải  │
├─────────────────────────────────────────┤
│  Số dư cuối kỳ             −100.000 ₫   │
└─────────────────────────────────────────┘
```

Số dư chỉ xuất hiện khi đủ quyền.

Nên có chú thích khi nhấn vào `8 / 7 / 6 / 4` để giải thích từng hạng, nhất là trên mobile.

### 3.6. Thu & chi

Đây là màn hình tôi muốn ưu tiên cải thiện sau Báo cáo.

**A. Bộ lọc bị chia thành quá nhiều nhóm**

Hiện tại mobile có:

```text
[ Bộ lọc ]        [ Khoảng ngày ]
[ Bộ lọc thêm ]
[ Sắp xếp ]
```

Người dùng phải đoán Thành viên hoặc Nguồn giao dịch nằm trong Bộ lọc nào.

Đề xuất:

```text
┃ [🔍 Tìm giao dịch...                 ]
┃ [📅 01/12 – 26/12] [☷ Bộ lọc (2)     ]
┃ [Mới nhất       ⌄] [Danh sách / Thẻ]
```

Khi bấm Bộ lọc:

```text
┌─────────────────────────────────────┐
│ Bộ lọc giao dịch                 ×  │
├─────────────────────────────────────┤
│ Thu / Chi                           │
│ [ Tất cả                        ⌄ ] │
│ Loại giao dịch                      │
│ [ Tất cả                        ⌄ ] │
│ Nguồn                               │
│ [ ACB ONE                       ⌄ ] │
│ Thành viên                          │
│ [ Tìm thành viên...               ] │
│ Danh mục                            │
│ [ Tất cả                        ⌄ ] │
├─────────────────────────────────────┤
│ [ Đặt lại ]      [ Xem 12 kết quả ] │
└─────────────────────────────────────┘
```

**B. Bộ lọc thành viên đang lọc theo tên**

Hiện tại danh sách lọc thành viên trong Thu & chi sử dụng tên thay vì ID thành viên.

Nếu có hai thành viên trùng tên thì không phân biệt được.

Nên chuyển sang chọn theo ID với avatar, tên và mã thành viên.

**C. Form nhập liệu cần thay đổi theo loại giao dịch**

| Trường | Nộp tiền | Thu khác | Khoản chi | Điều chỉnh |
|---|---|---|---|---|
| Thành viên | Bắt buộc | Tùy chọn | Tùy chọn | Theo nghiệp vụ |
| Danh mục | Thu | Thu | Chi | Theo chiều |
| Số tiền | Có | Có | Có | Có |
| Gắn với trận | Tùy chọn | Tùy chọn | Tùy chọn | Không cần mặc định |
| Lý do | Tùy chọn | Tùy chọn | Nên có | Bắt buộc |

Không cần hiển thị tất cả các trường giống nhau cho mọi loại giao dịch.

**D. Quyền tạo giao dịch**

Qua mã nguồn, tôi thấy nút Thêm giao dịch đang phụ thuộc quyền quản lý chi, nhưng khi lưu Thành viên nộp tiền lại kiểm tra quyền quản lý khoản nộp riêng.

Với tài khoản tùy chỉnh quyền, có thể xảy ra tình huống không thấy nút dù có quyền thu, hoặc thấy lựa chọn nhưng không thể lưu.

Cần hiển thị từng lựa chọn theo đúng quyền thực tế. Trường hợp này cần kiểm thử thêm bằng tài khoản phân quyền riêng.

### 3.7. Khoản phải thu

Tôi cho rằng tên nút hiện tại cần thay đổi ngay:

| Hiện tại | Đề xuất |
|---|---|
| Thêm khoản thu | Tạo khoản phải thu |
| Nguồn | Nguồn phát sinh |
| Đơn giá riêng | Đơn giá tùy chỉnh |
| Tổng phải thu | Tổng phát sinh theo bộ lọc |

Phải giúp người dùng hiểu rõ:

- **Khoản phải thu:** ghi nhận nghĩa vụ đóng tiền.
- **Thu & chi:** ghi nhận tiền thực tế vào hoặc ra khỏi quỹ.

Hai nghiệp vụ này tuyệt đối không nên sử dụng các nhãn gần giống nhau đến mức người dùng có thể nhầm.

Tôi cũng đề xuất thêm phần xem trước khi tạo:

```text
Thành viên                Anh Quốc
Loại thu                  Trận lẻ
Đơn giá                   50.000 ₫
Số lần                           4
─────────────────────────────────
Tổng phát sinh           200.000 ₫

Khoản này chưa được ghi nhận là tiền đã nộp.

[ Tạo khoản phải thu ]
```

### 3.8. Chờ đối chiếu ACB

Chức năng hiện tại đã có xác nhận, hủy, lưu lý do và lịch sử.

Tuy nhiên tên nút có thể rõ hơn về tác động đến sổ quỹ.

| Hiện tại | Đề xuất |
|---|---|
| Xác nhận | Ghi nhận vào quỹ |
| Hủy đối chiếu | Không thuộc quỹ |
| Xác nhận hủy | Xác nhận loại bỏ |
| Hủy | Quay lại |

Đề xuất giao diện:

```text
┌─────────────────────────────────────────┐
│ ACB ONE · 10:28              +200.000 ₫ │
│ 26/12/2026                              │
├─────────────────────────────────────────┤
│ Nội dung chuyển khoản                   │
│ NGUYEN VAN A DONG QUY THANG 12          │
│                                         │
│ Thành viên nhận ghi nhận                │
│ [🔍 Chọn thành viên...                ] │
├─────────────────────────────────────────┤
│ [ Ghi nhận vào quỹ ] [ Không thuộc quỹ ]│
└─────────────────────────────────────────┘
```

Khi xác nhận nên xuất hiện đầy đủ tên thành viên, số tiền và ngày giao dịch.

### 3.9. Giải đấu

Sau khi dùng SettingsGroup, giao diện đã gọn hơn nhiều.

Tuy nhiên vẫn còn ba điểm đáng quan tâm.

**Thứ nhất: Thiếu hướng dẫn bước tiếp theo.**

Nên có trạng thái rõ ràng:

```text
✓ Khởi tạo giải đấu
✓ Chọn thành viên
✓ Đánh giá Seed
✓ Chốt đội hình
● Xếp lịch thi đấu
○ Ghi nhận kết quả
○ Hoàn thành giải
```

**Thứ hai: Đính chính kết quả chưa có bước xác nhận riêng.**

Trong mã nguồn, nút Hủy kết quả để nhập lại đang sử dụng SubmitButton trực tiếp, không truyền thông báo xác nhận vào form.

Mặc dù máy chủ đã kiểm tra trận đấu phụ thuộc, tôi vẫn đề xuất thêm xác nhận:

```text
Hủy kết quả trận đấu?

Siuu FC  2 – 1  King Club

Các dữ liệu sau sẽ được tính lại:
• Bàn thắng và kiến tạo
• Thẻ phạt và án treo giò
• Tiền phạt trong giải
• Bảng xếp hạng và nhánh đấu liên quan

[ Quay lại ]          [ Hủy kết quả ]
```

**Thứ ba: Tên nút và nội dung giải đấu.**

Nên dùng nhất quán:

- Lịch thi đấu thay cho Lịch đấu nếu đủ diện tích.
- Bảng xếp hạng thay cho BXH trên PC.
- Điều chỉnh đội hình thay cho các mô tả quá dài.
- Chốt danh sách thay cho các từ ngữ kỹ thuật liên quan đến trạng thái lưu.

### 3.10. Hộp thư và thông báo

Hiện tại nhóm thông báo cơ bản đã hợp lý.

Tuy nhiên một thông báo cần trả lời ba câu hỏi:

1. Chuyện gì vừa xảy ra?
2. Liên quan đến tôi như thế nào?
3. Tôi cần làm gì tiếp theo?

Ví dụ:

```text
🔔 Nhắc đóng quỹ tháng 12                  ●

Bạn còn phải đóng 250.000 ₫
tính đến ngày 26/12/2026.

[ Xem công nợ ]       [ QR chuyển khoản ]

Hôm nay · 10:35
```

Khi người dùng đã nộp tiền sau khi nhận thông báo, nên hiển thị thêm trạng thái hiện tại thay vì chỉ dựa trên nội dung lịch sử.

```text
✓ Bạn đã hoàn thành nghĩa vụ kỳ này.
```

Vẫn giữ nội dung gốc trong lịch sử để tra cứu.

## 4. Kích thước nút và vùng thao tác chưa đạt chuẩn

Tôi đã đo trực tiếp trên Chrome ở chiều rộng 390px.

| Vị trí | Kích thước thực tế | Mục tiêu |
|---|---:|---:|
| Nút `⋯` Thu & chi | 30 × 17px | 44 × 44px |
| Nút `⋯` Khoản phải thu | 30 × 17px | 44 × 44px |
| Chuông nhắc nợ | 36 × 36px | 44 × 44px |
| Chuyển tháng báo cáo | 36 × 36px | 44 × 44px |
| Chụp báo cáo | 36 × 44px | 44 × 44px |
| Chụp báo cáo công khai | 34 × 44px | 44 × 44px |
| Bộ lọc Hộp thư | Cao 36px | Cao 44px |
| Một số liên kết Tổng quan | Cao 15px | Vùng chạm 44px |

Đặc biệt nút `⋯` đang rất nhỏ dù là nơi chứa các thao tác quan trọng như chỉnh sửa và xóa.

Không nhất thiết phải làm icon to hơn. Chỉ cần tăng vùng có thể nhấn xung quanh icon.

```text
Hiện tại              Đề xuất

   [ ⋯ ]              ┌────────┐
                      │        │
                      │   ⋯    │
                      │        │
                      └────────┘
```

Đây là điểm chưa đạt so với [quy chuẩn UI 2.0](../22-ui-design-system.md).

## 5. Những chức năng mới tôi đề xuất bổ sung

Ngoài các vấn đề giao diện, tôi đã suy nghĩ thêm dựa trên cách đội mình đang vận hành thực tế.

### 5.1. Trung tâm công nợ cá nhân ⭐

**Mức độ cần thiết: Rất cao.**

Hiện tại báo cáo chủ yếu phục vụ việc xem và quản lý quỹ. Tôi đề xuất một giao diện riêng, đơn giản cho từng thành viên.

```text
┌─────────────────────────────────────────┐
│ QUỸ CỦA TÔI                             │
│                                         │
│ Còn phải đóng                           │
│ 250.000 ₫                               │
│                                         │
│ [         Thanh toán bằng QR          ] │
├─────────────────────────────────────────┤
│ CHI TIẾT THÁNG 12                       │
│                                         │
│ Quỹ tháng 12                 200.000 ₫  │
│ Huân chương tháng 11          60.000 ₫  │
│ Trận lẻ tháng 11              50.000 ₫  │
│ Số dư trước kỳ               −60.000 ₫  │
│ Đã đóng                      120.000 ₫  │
├─────────────────────────────────────────┤
│ LỊCH SỬ ĐÓNG TIỀN                       │
│ 15/12 · ACB ONE             +120.000 ₫  │
└─────────────────────────────────────────┘
```

Sử dụng lại dữ liệu báo cáo và mã QR nhận diện thành viên hiện có.

Không cần tạo thêm công thức tính mới.

### 5.2. Trung tâm việc cần xử lý ⭐

Tổng hợp những việc chưa hoàn thành theo vai trò.

| Công việc | Người nhận |
|---|---|
| Chưa bình chọn trận | Thành viên |
| Chưa đóng quỹ | Thành viên |
| Giao dịch chờ đối chiếu | Thủ quỹ |
| Thành viên chưa có cấu hình khoản thu | Thủ quỹ |
| Thành viên chưa có Seed | Người tổ chức |
| Trận chưa có kết quả | Người tổ chức |
| Giải đấu chưa xếp lịch | Người tổ chức |
| Tài khoản chưa liên kết | Admin |

Mỗi việc có nút dẫn thẳng đến nơi xử lý.

Khác với Hộp thư, đây là danh sách công việc dựa trên trạng thái hiện tại. Khi hoàn thành thì tự biến mất.

### 5.3. Kiểm tra và chốt quỹ cuối tháng ⭐

Đây là chức năng tôi đánh giá rất phù hợp với nghiệp vụ của FCFund.

```text
ĐỐI SOÁT QUỸ THÁNG 12/2026

Số dư đầu tháng                 3.500.000 ₫
Tổng thu                        6.000.000 ₫
Tổng chi                        4.200.000 ₫
──────────────────────────────────────────
Số dư theo hệ thống             5.300.000 ₫

Số dư thực tế              [ 5.300.000 ₫ ]

Chênh lệch                              0 ₫
                          ✓ Khớp số dư

✓ Không còn giao dịch chờ đối chiếu
✓ Các trận đã ghi nhận kết quả
✓ Đã kiểm tra khoản phát sinh

[ Xuất báo cáo ]           [ Chốt tháng ]
```

Lưu ý vì tài khoản ACB của bạn còn có giao dịch cá nhân như tiền lương, **không được mặc định lấy số dư ngân hàng làm số dư quỹ**. Thủ quỹ cần xác nhận số dư thực tế thuộc về đội.

Giai đoạn đầu chỉ nên lưu biên bản đối soát, chưa cần khóa cứng dữ liệu tháng cũ.

### 5.4. Cảnh báo giao dịch có khả năng trùng

Ví dụ Thủ quỹ nhập tay một khoản tiền, sau đó thông báo ACB mới được xử lý.

```text
⚠ Có giao dịch tương tự

Thành viên: Anh Quốc
Số tiền: 200.000 ₫
Ngày: 26/12/2026

Giao dịch đã có:
10:25 · Nhập tay · Thanh Hải

[ Xem giao dịch ]       [ Vẫn ghi nhận ]
```

Không tự động kết luận trùng chỉ vì cùng người và cùng số tiền. Những trường hợp chưa chắc chắn cần được đối chiếu.

### 5.5. Nhật ký hoạt động dành cho Admin

Trong ứng dụng đã có cơ chế ghi nhận hoạt động cho nhiều nghiệp vụ. Nên tận dụng để tạo một màn hình tra cứu tập trung.

```text
NHẬT KÝ HOẠT ĐỘNG

[ Thời gian ] [ Người thao tác ] [ Chức năng ]

10:35  Thanh Hải
       Điều chỉnh khoản phải thu
       150.000 ₫ → 200.000 ₫

10:31  Võ Thọ
       Xác nhận đội hình trận 26/12

10:25  ACB ONE
       Ghi nhận giao dịch tự động
       +200.000 ₫
```

Đặc biệt hữu ích với việc:

- Kiểm tra ai đã thay đổi Seed.
- Kiểm tra ai đã thay người.
- Kiểm tra ai đã sửa hoặc xóa giao dịch.
- Tra cứu lịch sử điều chỉnh kết quả.
- Kiểm tra thay đổi cấu hình khoản thu.

### 5.6. Kiểm tra dữ liệu bất thường

Một màn hình dành cho Admin và Thủ quỹ để rà soát:

- Thành viên tham gia trận nhưng chưa có khoản Trận lẻ dù thuộc diện phải đóng.
- Thành viên đóng Quỹ tháng đồng thời bị tính Trận lẻ không đúng cấu hình.
- Giao dịch chưa liên kết thành viên khi nghiệp vụ bắt buộc.
- Trận đã có kết quả nhưng thiếu khoản phạt theo cấu hình.
- Thành viên có nhiều cấu hình loại thu chồng thời gian.
- Thành viên có tài khoản nhưng chưa liên kết hồ sơ.

Chỉ cảnh báo và dẫn đến nơi kiểm tra, không tự sửa dữ liệu.

### 5.7. Hồ sơ phong độ nâng cao

Tận dụng dữ liệu trận hiện có để cải thiện CV thành viên.

```text
PHONG ĐỘ 10 TRẬN GẦN NHẤT

 W   W   L   W   L   L   W   W   W   L

Tỷ lệ thắng           60%
Chuỗi thắng dài nhất   3
Số lần hạng nhất       6

ĐỒNG ĐỘI ĂN Ý

Võ Thọ          8 trận     75% thắng
Tường Nguyễn    6 trận     67% thắng
```

Có thể bổ sung:

- Đồng đội thường xuyên được ghép chung.
- Tỷ lệ thắng khi cùng đội.
- Đối thủ thường gặp.
- Số trận theo từng tháng.
- Biến động phong độ.
- Thành tích giải đấu riêng biệt.

Đây cũng là cách để kiểm chứng chất lượng thuật toán chia đội mà không thay đổi thuật toán.

### 5.8. Lịch thi đấu dạng Calendar

Hiện tại danh sách trận sẽ ngày càng dài.

Nên bổ sung chế độ lịch tháng:

```text
          ‹   THÁNG 12/2026   ›

 T2   T3   T4   T5   T6   T7   CN
       1         3         5
       ⚽        ⚽        ⚽

  7    8    9   10   11   12   13
       ⚽        ⚽        🏆
```

Nhấn vào ngày để xem:

- Trận đấu.
- Giải đấu.
- Trạng thái bình chọn.
- Đội hình.
- Kết quả.

Đây cũng là tiền đề cho chức năng đồng bộ lịch trên điện thoại sau này.

### 5.9. Quản lý sức chứa và danh sách dự bị

Khi tạo trận:

```text
Số người tối đa                [ 18 ]
Số đội dự kiến                 [  3 ]
Cho phép đăng ký dự bị          [ ✓ ]
```

Khi đã đủ người:

```text
Đã đủ 18/18 thành viên

[ Đăng ký dự bị ]

Danh sách dự bị
1. Anh Quốc
2. Minh Đức
```

Khi có người rút, hệ thống có thể đề xuất đưa người dự bị lên và thông báo cho người tổ chức xác nhận.

## 6. Những chức năng chưa nên làm

Tôi không khuyến khích bổ sung quá nhiều chức năng chỉ để ứng dụng trông đầy đủ hơn.

| Chức năng | Lý do |
|---|---|
| Dark Mode | Chưa giải quyết vấn đề nghiệp vụ quan trọng |
| Chat nội bộ | Đội đã có thể sử dụng Zalo |
| AI dự đoán tỷ số | Chưa mang lại giá trị quản lý rõ ràng |
| Đồng bộ Google Sheets hai chiều | Rủi ro sai lệch dữ liệu và tăng công việc đối soát |
| Hệ thống kế toán phức tạp | Quá mức cần thiết cho quỹ đội bóng |
| Thêm nhiều animation | Chỉ nên tập trung vào bốc thăm và các hoạt động đặc biệt |

## 7. Lộ trình tôi đề xuất — FCFund UI 2.1

Tôi chia thành 5 giai đoạn để bạn có thể tiếp tục nghiệm thu trên UAT như lần trước.

| Giai đoạn | Phạm vi | Ưu tiên |
|---|---|---|
| **1. Chính xác nghiệp vụ** | Đồng bộ số liệu báo cáo, khoản phải thu, chiều giao dịch, lưu trước khi chốt đội | 🔴 Rất cao |
| **2. Chuẩn hóa tương tác** | Nhãn nút, menu thao tác, vùng chạm, xác nhận, hướng dẫn theo trạng thái | 🔴 Cao |
| **3. Tối ưu từng màn hình** | Tổng quan, danh sách trận, bộ lọc, thành viên, giải đấu | 🟠 Cao |
| **4. Tính năng phục vụ vận hành** | Quỹ cá nhân, việc cần xử lý, cảnh báo bất thường, nhật ký | 🟠 Cao |
| **5. Mở rộng trải nghiệm** | Đối soát tháng, thống kê nâng cao, lịch đấu, danh sách dự bị | 🟡 Trung bình |

## 8. Kết luận và đề xuất của tôi

Nếu là người trực tiếp quản lý đội bóng, tôi sẽ ưu tiên 5 việc sau:

1. **Đảm bảo số tiền nhất quán** giữa bảng, thẻ, ảnh báo cáo và các bộ lọc.
2. **Ngăn thao tác sai** khi ghi tiền và xác nhận đội hình.
3. **Đơn giản hóa màn hình Trận đấu**, giảm số nút và bổ sung tìm kiếm.
4. **Xây dựng Quỹ của tôi** để thành viên tự kiểm tra và thanh toán.
5. **Xây dựng Việc cần xử lý** để Admin, Thủ quỹ và Người tổ chức biết mình cần làm gì ngay khi mở ứng dụng.

Quan điểm của tôi là UI 2.0 đã giải quyết khá tốt vấn đề **nhìn đẹp và đồng nhất**. UI 2.1 nên tập trung vào **dễ hiểu, ít thao tác, khó làm sai và đáng tin cậy về số liệu**.

Phạm vi kiểm tra lần này gồm mã nguồn và thử nghiệm không ghi dữ liệu trên UAT. Tôi chưa kiểm thử đầy đủ bằng Safari iPhone thật, tài khoản Thủ quỹ, Người tổ chức và các tổ hợp quyền tùy chỉnh.

**Chưa sửa code, chưa thay đổi UAT hay production.** (Trạng thái tại thời điểm báo cáo.)
