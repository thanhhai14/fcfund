# FCFund — Kế hoạch triển khai API nhận tiền đa ngân hàng

**V2 · Đã chốt nghiệp vụ, chưa triển khai.** Cập nhật theo mã nguồn tại `492bd40`, thay thế [kế hoạch ban đầu](ke-hoach-tich-hop-da-ngan-hang.md). Không phải biên bản kiểm tra VM103. Tên bảng mới, đường dẫn API mới và mã phản hồi bên dưới là đặc tả đề xuất cho triển khai.

**Kết quả cần đạt:** một tài khoản dùng chung cho QR và nhận tiền, hai kênh API nhưng tối đa một kênh ghi thật. ACB ONE qua Phím tắt iOS là trường hợp đầu tiên. Mọi ngân hàng khác có sẵn mục khai báo **Chưa hỗ trợ** cho bộ đọc thông báo. Không có trình soạn mẫu, Regex do Admin nhập hoặc AI quyết định số tiền.

## 1. Quyết định chính

Đa ngân hàng ở đây nghĩa là **CLB có thể đổi ngân hàng mà không phải xây lại chức năng thu tiền**. Không phải mở nhiều tài khoản thu song song.

| Nội dung | Phạm vi đã chốt |
|---|---|
| Tài khoản | Một tài khoản nhận quỹ duy nhất cho mỗi CLB. Không có danh sách quỹ phụ, tài khoản dự phòng hoặc chọn ngân hàng khi đóng tiền. |
| QR | Dùng chính tài khoản này cho VietQR, phiếu đóng quỹ và nhắc nợ. Tắt tự động vẫn tạo được QR nếu thông tin hợp lệ. |
| Tiếp nhận | Một API với nhiều kênh. Tối đa một kênh được ghi thật. Kênh khác chỉ được mô phỏng khi được cho phép. |
| Hai kênh | **Thông báo ngân hàng** (văn bản gốc) và **API trực tiếp** (JSON đã có cấu trúc). iOS/Android là thông tin nguồn thiết bị, không phải lựa chọn kênh. |
| Gmail | Ngừng tiếp nhận và ẩn cấu hình. Giữ mã nguồn, Apps Script và lịch sử cũ. |
| Chưa làm | Webhook ngân hàng, tích hợp nhà cung cấp cụ thể, đọc mẫu thông báo của ngân hàng thứ hai khi chưa có mẫu. |
| Thu & chi | Bộ lọc nguồn chỉ có **Nhập tay**, **Tự động**, **Đã đối chiếu**. |
| Đối chiếu | Giữ xác nhận và hủy có lý do; thêm liên kết khoản đã nhập tay. Không xây hệ thống so trùng xuyên kênh. |
| Công cụ Admin | Quy tắc loại trừ tùy chỉnh và kiểm tra mẫu không ghi quỹ. |
| Phát hành | Năm giai đoạn. Mỗi giai đoạn có bản UAT riêng, chờ Hải nghiệm thu trước khi tiếp tục. |

## 2. Điều gì thay đổi so với mã nguồn hiện tại?

| Hiện tại | Việc cần làm |
|---|---|
| [Cấu hình CLB và ACB](../../src/db/schema.ts) lưu riêng tài khoản QR và tài khoản nhận ACB. | Dùng thông tin ngân hàng của CLB làm nguồn duy nhất. Không tự chọn khi hai giá trị cũ khác nhau. |
| [API iOS](../../src/app/api/integrations/acb-ios/route.ts) dùng khóa và CLB trong biến môi trường, tạo mã ngẫu nhiên cho từng lượt nhận. | Đưa quyền quản lý khóa về Admin; giữ đường dẫn cũ cho Phím tắt. Mã lượt nhận không phải mã giao dịch ngân hàng. |
| [Cài đặt](../../src/app/(app)/settings/acb-actions.ts) dùng chung chế độ cho ACB, có tùy chọn nhận thêm Gmail. | Tách việc tắt Gmail khỏi tắt API. Không để endpoint Gmail cũ tiếp tục nhận chỉ vì còn khóa. |
| [Bộ đọc iOS](../../src/lib/acb-notification-parser.ts) nhận diện ACB và loại lương theo chuỗi cố định. | Tách đọc thông báo khỏi xét quy tắc riêng tư, mã thành viên và ghi quỹ. |
| [Đối chiếu](../../src/lib/acb-ios-payment.ts) chỉ chọn nguồn ACB_IOS; [sửa/hủy giao dịch](../../src/app/(app)/mutations.ts) nhận biết hai nguồn ACB. | Xét cách tạo khoản thu và liên kết lịch sử thay vì so sánh tên ngân hàng. |
| [Thu & chi](../../src/components/transactions-collection.tsx) và [Quỹ cá nhân](../../src/app/(app)/my-fund/page.tsx) gắn nhãn theo mã ACB. | Dùng chung ba nhãn, không mặc định nguồn mới là nhập tay. |

### 2.1. Phạm vi hỗ trợ ngân hàng

[Danh mục VietQR](../../src/lib/vietqr.ts) được lấy động, gồm mã ngân hàng, BIN và các thuộc tính chuyển khoản/tra cứu. Không dùng các thuộc tính này để suy ra FCFund đọc được thông báo. [Màn hình Cài đặt](../../src/app/(app)/settings/page.tsx) còn giữ lựa chọn hiện tại khi danh mục không trả về ngân hàng đó.

| Tình huống | Thông báo ngân hàng | API trực tiếp | QR |
|---|---|---|---|
| ACB, thông báo ACB ONE iOS đã xác minh | Hỗ trợ sau khi qua kiểm thử | Dùng được với JSON hợp lệ | Theo thông tin CLB |
| MB Bank, VPBank, Vietcombank, BIDV, Techcombank và các ngân hàng còn lại | Chưa hỗ trợ | Không cần bộ đọc văn bản, vẫn phải khớp tài khoản | Theo khả năng VietQR |
| Mã mới trong danh mục | Tự có mục Chưa hỗ trợ | Như trên nếu đã cấu hình hợp lệ | Độc lập với bộ đọc |
| Chưa cấu hình hoặc thiếu thông tin nhận tiền | Chặn ghi | Chặn ghi | Báo thiếu cấu hình nếu không đủ tạo QR |

**Viết sẵn phần khung, không đoán định dạng.** Mỗi ngân hàng có mã, BIN, tên, trạng thái, lý do chưa hỗ trợ và điểm gắn bộ đọc riêng. Khởi tạo toàn bộ danh mục bằng bộ xử lý mặc định trả `UNSUPPORTED_BANK`, sau đó gắn bộ đọc đã xác minh theo mã/BIN. Chuẩn bị sẵn mô-đun chưa hỗ trợ cho các ngân hàng nêu tên ở trên; dùng chung hàm từ chối thay vì sao chép logic. Ngân hàng chưa biết không được rơi về ACB. Không cần gọi VietQR mỗi lần có tiền: dùng cấu hình đã xác thực và bộ đọc cục bộ.

Trên UI ghi **“Bộ đọc thông báo: Chưa hỗ trợ”**, không gắn nhãn ngân hàng không dùng được. Vô hiệu hóa bật chính thức cho kênh văn bản; máy chủ cũng phải từ chối nếu gọi trực tiếp. Không tạo khoản chờ từ văn bản chưa đọc được. Có thể nhập tay hoặc dùng API trực tiếp nếu có nguồn JSON đáng tin cậy.

[NotificationListener.kt của TinhTinh](https://github.com/kenhtaymay/tinhtinh/blob/1316d2f28bb8eea983cde22e7df9a855869048ae/app/src/main/java/com/hs2t/tinhtinh/NotificationListener.kt#L20-L52) chỉ là tham khảo MB Bank trên Android: lấy số tiền, thời gian và nội dung, chưa trích tài khoản nhận. Không dùng làm bằng chứng tương thích iOS hoặc đủ điều kiện ghi quỹ.

### 2.2. Ranh giới xử lý dự kiến trong `src/lib/banking/`

| Thành phần | Trách nhiệm |
|---|---|
| `types.ts`, `parser-registry.ts` | Kiểu dữ liệu chuẩn, ngân hàng được hỗ trợ, lý do từ chối và phiên bản bộ đọc trong code. |
| `parsers/acb.ts`, các mô-đun ngân hàng khác | Chỉ trích tài khoản, chiều, tiền, ngày giờ, nội dung và mã giao dịch nếu có. Không truy cập sổ quỹ. |
| `channels/notification.ts`, `channels/direct-api.ts` | Xác minh kiểu đầu vào theo khóa; JSON đi thẳng đến bước chuẩn hóa, không qua Regex ngân hàng. |
| `exclusion-rules.ts`, `member-reference.ts` | Loại nội dung riêng tư trước, sau đó tìm mã thành viên. |
| `payment-processor.ts`, `reconciliation.ts` | Kiểm tra chế độ, thời gian, quyền, ghi sổ, liên kết và xử lý lịch sử dùng chung. |

**Bổ sung ngân hàng mới sau này:** thu mẫu đã ẩn thông tin của tiền vào, tiền ra, sai tài khoản, chuyển nội bộ/liên ngân hàng, thiếu nội dung trên đúng thiết bị. Viết bộ đọc và test riêng; kiểm tra số tiền không lẫn số dư, mã FCF sau dấu chấm, xuống dòng, dấu tiếng Việt và tài khoản đích. Sau kiểm thử UAT và đối soát mới chuyển trạng thái hỗ trợ, phát hành code rồi cho Admin bật ghi thật. Không đổi công thức tài chính. Với định dạng mới chưa xác minh, dừng ở lỗi nhận diện.
## 3. Cài đặt dành cho Admin

Giữ thông tin ngân hàng tại **Thông tin đội bóng**. Nhóm **API nhận tiền** chỉ hiển thị tóm tắt tài khoản và đường dẫn chỉnh sửa, không có ô nhập số tài khoản thứ hai.

~~~text
API nhận tiền                                  ⌄
  ACB · •••• 3811                Sửa thông tin ›
  Dùng cho QR và ghi nhận tiền nộp

  Chế độ          [ Tắt | Mô phỏng | Chính thức ]
  Kênh nhận       [ Thông báo ngân hàng       ▾ ]
                   • Thông báo ngân hàng
                   • API trực tiếp
  Bộ đọc          ACB ONE · Hỗ trợ
  Nhận gần nhất   18:32 · 26/12/2026  (minh họa)

  Địa chỉ API và khóa truy cập                 ›
  Quy tắc loại trừ                             ›
  Kiểm tra mẫu                                 ›
  Lịch sử tiếp nhận                            ›
~~~

Dùng lại nhóm cài đặt, icon và nút hiện có. Chỉ hiện dòng bộ đọc khi chọn **Thông báo ngân hàng**. Với **API trực tiếp**, hiển thị ví dụ JSON và hướng dẫn giữ nguyên mã sự kiện khi gửi lại. Không hiển thị khóa đầy đủ ngoài lần cấp. Thời điểm nhận gần nhất không đồng nghĩa thiết bị đang trực tuyến.

- **Tắt:** không nhận yêu cầu ghi tiền, không tác động QR hoặc khoản đang chờ.
- **Mô phỏng:** có thể lưu kết quả thử đã che dữ liệu trong lịch sử mô phỏng; không tạo khoản chờ thật, giao dịch, công nợ hay thông báo.
- **Chính thức:** chỉ kênh được chọn có quyền ghi. Kênh khác mặc định tắt; nếu thử song song, máy chủ bắt buộc dùng chế độ mô phỏng cho khóa thử. Không cho bên gửi tự chọn chế độ.
- **Kiểm tra mẫu:** khác với mô phỏng. Admin dán văn bản hoặc JSON, xem ngay tài khoản có khớp, số tiền, mã thành viên, lý do loại trừ và kết quả dự kiến. Không lưu mẫu, lịch sử hay thông tin quỹ. Nội dung bị loại chỉ báo đã loại, không hiện lại số tiền.

**Đổi tài khoản:** đề xuất Admin xác nhận rõ việc đổi cả nơi nhận QR và nơi ghi tự động. Ngừng ghi theo cấu hình cũ, vô hiệu hóa khóa cũ, chuyển cấu hình mới sang mô phỏng. Sau khi thử thành công, Admin bật chính thức với mốc thời gian mới. Không đổi tên ngân hàng trên lịch sử cũ. Phiếu QR đã tải về vẫn chứa tài khoản cũ; cần phát hành lại và kiểm tra thủ công các khoản chuyển nhầm tài khoản cũ.

**Đổi kênh, giữ tài khoản:** chuyển quyền ghi trong một lần lưu, không để hai kênh cùng ghi, không phát lại dữ liệu mô phỏng. Yêu cầu đến muộn từ kênh cũ không được ghi. Kiểm tra lại quyền ghi ngay trong giao dịch DB, kể cả khi có yêu cầu đang xử lý lúc Admin chuyển kênh.

## 4. Một API, hai dạng đầu vào

Đề xuất một địa chỉ ghi riêng: `POST /api/v1/bank/receipts`. Không dùng lại khóa API đọc Thu & chi dành cho Google Sheets. Khóa xác định CLB, kênh và quyền; máy chủ lấy ngân hàng, tài khoản và chế độ từ cấu hình. Không tin các trường tự khai để thay đổi quyền.

### Kênh 1 — Thông báo ngân hàng

Phím tắt giữ cách gửi văn bản gốc. Bộ đọc đầu tiên là ACB ONE. Đường dẫn cũ `/api/integrations/acb-ios` gọi cùng nghiệp vụ và cùng kiểm tra trạng thái; không phải một kênh ghi riêng.

~~~json
{
  "notification": "ACB: TK 12345678(VND) + 200,000 luc 18:32 26/12/2026. So du 500,000. GD: FCF ABC234"
}
~~~

### Kênh 2 — API trực tiếp

Phần mềm hoặc dịch vụ trung gian đã đọc được giao dịch có thể gửi JSON, không cần giả lập văn bản ACB. Đây là API nhận tiền vào, **không phải API tùy ý thêm, sửa, xóa Thu & chi**. Ví dụ giả lập:

~~~json
{
  "eventId": "demo-20261226-001",
  "bankCode": "ACB",
  "accountNumber": "12345678",
  "direction": "IN",
  "currency": "VND",
  "amount": 200000,
  "occurredAt": "2026-12-26T18:32:15+07:00",
  "description": "FCF ABC234"
}
~~~

Bắt buộc các trường trong ví dụ. Đối chiếu mã ngân hàng và tài khoản với cấu hình. Tài khoản là chuỗi để giữ số 0 đầu. Chỉ nhận tiền vào VND nguyên dương trong giới hạn sổ quỹ; ngày nộp lấy theo giờ Việt Nam từ thời điểm có múi giờ. Chỉ tìm mã thành viên trong `description`, không cho truyền riêng `memberCode`, `memberId`, CLB, chế độ hay trạng thái. Từ chối yêu cầu trộn hai dạng đầu vào.

Khóa chỉ xác định bên gửi được cấp quyền, không chứng minh tiền đã về ngân hàng. Chỉ cấp quyền ghi cho nguồn tin cậy; cho phép thu hồi, đổi khóa, giới hạn lượt gọi và không lưu khóa hoặc toàn văn nhạy cảm trong log. Chưa chọn nhà cung cấp dịch vụ trung gian.

### Phản hồi dự kiến và thứ tự kiểm tra

| HTTP | Trạng thái hoặc lý do | Hành động bên gọi |
|---|---|---|
| 200 | `SIMULATED`, `RECORDED`, `REVIEW_REQUIRED`, `IGNORED` | Đã xử lý; không tự gửi lại. Chỉ RECORDED là đã ghi sổ. |
| 400 / 413 | Sai cấu trúc hoặc quá kích thước | Sửa dữ liệu, không lặp tự động. |
| 401 / 403 | Khóa sai, bị thu hồi, kênh bị tắt hoặc không có quyền | Kiểm tra cấu hình. |
| 409 | Thiếu cấu hình, `UNSUPPORTED_BANK` hoặc `EVENT_CONFLICT` | Admin kiểm tra, không tự đổi mã để gửi lại. |
| 429 / 5xx / mất phản hồi | Giới hạn lượt gọi hoặc lỗi tạm thời | JSON thử lại có giới hạn với cùng eventId. Văn bản không có mã ổn định: kiểm tra lịch sử trước. |

Giữ cách xác thực Bearer và hợp đồng trả kết quả của Phím tắt cũ cho ACB. Đường dẫn cũ không được chuyển thành đường nhận văn bản ngân hàng khác. Không cho khóa cũ vượt qua trạng thái tắt/thu hồi. Đường mới không trả toàn văn thông báo, số dư hoặc thông tin tài khoản đầy đủ.

Kiểm tra quyền và cấu hình trước khi phân tích. Với yêu cầu trực tiếp đã xử lý, sau kiểm tra riêng tư và trước khi xét ghi mới, tra lại mã sự kiện trong đúng phạm vi. Kiểm tra lại trạng thái và phiên bản cấu hình ngay trước khi ghi. Chặn giao dịch mới trước mốc kích hoạt hoặc vượt quá 5 phút trong tương lai. Không lấy giờ server thay ngày giao dịch khi thiếu dữ liệu.

## 5. Khi nào tiền được cộng vào quỹ?

~~~mermaid
flowchart TD
    A[API nhận tiền] --> B{Đúng khóa, kênh, tài khoản và tiền vào?}
    B -->|Không| X[Không ghi quỹ]
    B -->|Có| C{Nội dung thuộc diện loại trừ?}
    C -->|Có| Y[Bỏ qua, không lưu chi tiết]
    C -->|Không| K{Sự kiện JSON đã xử lý?}
    K -->|Có| L[Trả trạng thái hoặc báo xung đột]
    K -->|Không hoặc văn bản| D{Được ghi thật và đúng mốc?}
    D -->|Không| X
    D -->|Có| E{Một mã hợp lệ, thành viên hoạt động?}
    E -->|Không| F[Chờ đối chiếu]
    E -->|Có| G{Có khoản nhập tay cần kiểm tra?}
    G -->|Có| F
    G -->|Không| H[Tạo một khoản thu]
    F -->|Xác nhận khoản mới| H
    F -->|Liên kết khoản đã có| I[Không cộng thêm]
    F -->|Hủy có lý do| I
    H --> J[Thông báo sau khi ghi thành công]
~~~

### Quy tắc loại trừ

Chuyển quy tắc ban đầu thành **Bắt đầu bằng → HB LUONG THANG**, xét trên nội dung sau `GD:` của ACB hoặc trường nội dung của kênh trực tiếp. Chuẩn hóa khoảng trắng và không phân biệt hoa thường. Cho phép bật/tắt, thêm, sửa, thử quy tắc: bắt đầu bằng, kết thúc bằng, chứa, khớp chính xác. Khớp bất kỳ quy tắc nào thì dừng trước khi lưu tiền, nội dung hoặc đưa vào đối chiếu, kể cả có mã FCF.

**Có nội dung nhưng thiếu mã:** chuyển Chờ đối chiếu nếu hợp lệ và đang ghi thật. **Mất toàn bộ nội dung hoặc bị cắt khiến không thể kiểm tra riêng tư:** chỉ cảnh báo Admin, không lưu số tiền, số dư, nội dung, không tạo khoản chờ. Phân biệt với thông báo có đủ nội dung giao dịch nhưng bị rút gọn phần thông tin người gửi phía sau. Cảnh báo chỉ chứa mã lỗi, kênh và thời điểm, có giới hạn tần suất. Không báo lỗi cho giao dịch trừ tiền hoặc quảng cáo.

Chỉ tự ghi khi có đúng một dấu hiệu FCF và một mã hợp lệ khớp thành viên đang hoạt động trong CLB. Nhiều mã, mã hỏng hoặc thành viên không hoạt động phải chờ đối chiếu. Dùng đúng số thực nhận, không thay bằng tổng nợ. Không suy ra thành viên từ tên người chuyển.

### Hai vấn đề khác nhau: gửi lại và nhập tay

- **Không so trùng xuyên kênh:** bỏ mô hình ghép nhiều lượt nhận từ iOS/email. Không gộp hai lần nộp vì cùng người, ngày và số tiền.
- **Gửi lại cùng yêu cầu API trực tiếp:** bắt buộc bên gọi giữ nguyên `eventId` khi thử lại. Cùng CLB, tài khoản, kênh và mã sự kiện thì trả kết quả trước đó, không ghi thêm hoặc gửi thông báo lại. Cùng mã nhưng khác số tiền hoặc nội dung thì báo xung đột, không ghi đè. Dùng ràng buộc duy nhất trong DB, tách mô phỏng khỏi dữ liệu thật. Đây không phải một cài đặt mới trên giao diện.
- **iOS cũ:** nếu chỉ có văn bản và không có định danh ổn định, không thể bảo đảm nhận ra mọi lần gửi lại. Không dùng số tiền, thời gian hoặc mã thành viên để tự loại. Không bắt đổi Phím tắt chỉ để thêm mã ngẫu nhiên.
- **Đã nhập tay:** nếu có khoản nộp thủ công cùng CLB, thành viên, ngày và số tiền chưa liên kết, đề xuất chuyển sang Chờ đối chiếu và hiển thị ứng viên. Đây là gợi ý, không kết luận trùng. Với khoản thiếu mã, tìm ứng viên sau khi Thủ quỹ chọn thành viên.

### Thao tác của Thủ quỹ hoặc Admin

| Thao tác | Kết quả | Thay đổi số dư |
|---|---|---:|
| Xác nhận khoản mới | Chọn thành viên hoạt động, tạo khoản nộp, lưu người xác nhận và gửi thông báo sau khi ghi thành công | + Số thực nhận |
| Liên kết khoản đã có | Chọn khoản nhập tay hợp lệ, ghi liên kết và người thao tác; không thông báo nộp tiền lần hai | 0 |
| Hủy đối chiếu | Bắt buộc có lý do, lưu người và thời điểm; không xóa lịch sử | 0 |

Chỉ cho liên kết khoản nộp cùng CLB, cùng thành viên và số tiền, chưa hủy, chưa liên kết. Không ghi đè người nhập, ngày hay số tiền. Nếu hai người cùng xử lý thì chỉ thao tác đầu tiên thành công. Hủy khoản đã vào sổ là nghiệp vụ riêng: giữ lịch sử, lý do và không tự tạo lại khi nhận yêu cầu cũ.

**Ví dụ:** Thủ quỹ nhập tay 200.000 ₫ lúc 18:30. API báo cùng khoản lúc 18:35. Liên kết giữ tổng 200.000 ₫. Nếu sao kê xác nhận đây là hai khoản khác nhau, chọn “Xác nhận khoản mới” để tổng là 400.000 ₫.

## 6. Giao diện, lịch sử và dữ liệu

| Nguồn trên Thu & chi | Cách phân loại |
|---|---|
| Nhập tay | Giao dịch do người dùng tạo. Nếu liên kết với dữ liệu ngân hàng sau đó, giữ nguồn gốc này và ghi trạng thái liên kết trong lịch sử. |
| Tự động | Hệ thống tạo khoản thu mà không cần người duyệt. |
| Đã đối chiếu | Người có quyền xác nhận một khoản chờ, từ đó tạo khoản thu mới. |

Không thêm tên ngân hàng hoặc tên kênh vào bộ lọc nguồn. Bỏ lọc để xem toàn bộ. Trong lịch sử tiếp nhận vẫn giữ ngân hàng, tài khoản che bớt, kênh, trạng thái và người thao tác để tra cứu. Chỉ Admin quản lý cấu hình và khóa; xử lý đối chiếu kiểm tra quyền quản lý tiền nộp của CLB. Thành viên chỉ xem khoản của mình ở Quỹ cá nhân.

**Dữ liệu tối thiểu:** tái sử dụng tài khoản CLB, một cấu hình API cho CLB, thông tin khóa theo kênh, bộ quy tắc loại trừ và lịch sử tiếp nhận gắn với giao dịch quỹ. Không cần danh sách nhiều tài khoản hoặc bảng ghép giao dịch xuyên kênh. Lưu dấu vết ngân hàng tại thời điểm nhận để khi đổi tài khoản không đổi lịch sử. Báo cáo và công nợ chỉ tính từ sổ quỹ hiện hữu.

**Tương thích:** giữ mã nguồn cũ trong dữ liệu lịch sử, phân loại dựa trên nguồn và bằng chứng xác nhận, không suy đoán theo tên ngân hàng hiện tại. Giữ hợp đồng [API đọc](../../src/app/api/v1/transactions/route.ts) và thứ tự cột [Google Sheets](../../scripts/fcfund-transactions-sheets.gs). Không cấp quyền ghi cho khóa đọc.

### Phân quyền và thay đổi dữ liệu

- Admin quản lý tài khoản đích, kênh, khóa, chế độ, quy tắc và kiểm tra mẫu. [Cập nhật CLB](../../src/app/(app)/mutations.ts) hiện kiểm tra SETTINGS_MANAGE, trong khi cấu hình ACB kiểm tra vai trò ADMIN. Khi dùng chung tài khoản, phải kiểm tra quyền tại máy chủ cho chính các trường liên quan ngân hàng, kể cả khi gửi form CLB; không thay quyền với trường không liên quan.
- [Thao tác đối chiếu](../../src/app/(app)/transactions/reconciliation/actions.ts) tiếp tục kiểm tra PAYMENTS_MANAGE và CLB của người thao tác. Không cấp quyền cấu hình khóa cho Thủ quỹ. Kiểm tra quyền sửa/hủy sổ hiện có riêng với quyền hủy khoản chờ.
- Cấu hình một dòng mỗi CLB: kênh đang chọn, chế độ, mốc bật, phiên bản cấu hình. Khóa chỉ lưu giá trị kiểm chứng, gắn kênh, phạm vi thử/ghi và trạng thái thu hồi. Một thiết bị được cấp quyền ghi văn bản tại một thời điểm; tên thiết bị tự khai không chứng minh nguồn.
- Mở rộng lịch sử hoặc ánh xạ dữ liệu cũ có thể truy vết: kênh, mã ngân hàng, tài khoản đã che, mốc nhận, trạng thái, lý do, thành viên, người thao tác, ID khoản thu và kiểu liên kết. Phân biệt tạo mới với liên kết nhập tay. Không dùng phần đuôi tài khoản làm khóa duy nhất.
- Đặt ràng buộc cho mã sự kiện JSON theo định danh tài khoản ổn định, CLB, kênh và môi trường thử/thật, không đổi khi xoay khóa. So sánh dấu vết dữ liệu chuẩn hóa khi nhận lại. Bảo toàn trạng thái đã hủy. Khóa dòng khoản chờ và khoản nhập tay khi xác nhận/liên kết; bảo đảm một khoản nhập tay không bị liên kết hai lần.
- Ghi lịch sử, giao dịch và nhật ký thao tác trong cùng transaction. Chỉ làm mới báo cáo và gửi thông báo sau khi ghi thành công. Nếu gửi thông báo lỗi, không tạo thêm khoản thu. Khi sửa/hủy khoản đã liên kết, giữ dấu vết và đánh dấu sai lệch hoặc đã hủy trong lịch sử, không tự tạo khoản thay thế.

## 7. Lộ trình năm giai đoạn và tiêu chí nghiệm thu

| Giai đoạn | Phạm vi | Hải kiểm tra trên UAT |
|---|---|---|
| 1. Cấu hình | Một tài khoản, hai lựa chọn kênh, danh mục hỗ trợ, tắt Gmail, giữ đường dẫn iOS. Khóa chức năng chưa hoàn thiện. | QR đúng đích, ACB cũ tương thích; thử đổi tài khoản, ngân hàng chưa hỗ trợ và quyền Admin. |
| 2. Xử lý chung | Tách bộ đọc ACB, khung ngân hàng khác, xác thực, mốc kích hoạt, loại trừ, cảnh báo và công cụ kiểm tra. | Thử tiền vào/ra, sai tài khoản, mã thiếu/nhiều, lương, mẫu cắt. Không ghi thật khi thử. |
| 3. Đối chiếu | Ba nguồn, lịch sử, xác nhận, hủy, liên kết nhập tay | Kiểm tra tổng tiền, thao tác đồng thời, truy vết người xử lý, quyền và thông báo |
| 4. API trực tiếp | JSON mẫu, khóa riêng, thử lại, chuyển kênh | Thử cùng mã hai lần, hai mã khác nhau cùng số tiền, sai quyền, kênh cũ gửi muộn; chưa cần ngân hàng thứ hai |
| 5. Đối soát | Diễn tập chuyển đổi và quay lại, kiểm tra QR, báo cáo, Sheets, lịch sử cũ | So sánh số dòng, tổng thu/chi, số dư, công nợ từng người, các khoản chờ và đã hủy; không phát lại thông báo |

Mỗi giai đoạn build UAT local qua LAN, báo kết quả và dừng chờ duyệt. Không dùng khóa ghi thật hay gửi thông báo tới thành viên thật khi thử. Chỉ bổ sung bộ đọc văn bản ngân hàng thứ hai sau khi có mẫu ẩn thông tin. JSON mẫu chứng minh API hoạt động, không chứng minh đã đọc được thông báo của ngân hàng khác.

**Điều kiện dừng chuyển đổi:** nếu tài khoản QR và cấu hình nhận tiền cũ khác nhau, thiếu thông tin để so sánh hoặc số liệu không khớp, dừng và yêu cầu Admin xác nhận. Không tự đổi QR hoặc tự bật ghi thật. Không chuyển lịch sử Gmail thành khoản chờ mới. Đối chiếu các khoản sát mốc chuyển đổi vì thông báo iOS có thể chỉ chính xác đến phút.

**Khi có sự cố:** tắt ghi tự động, giữ QR nếu đúng tài khoản, tiếp tục nhập tay và đối soát các khoản trong khoảng gián đoạn. Giữ lịch sử và các khoản đã ghi; không phát lại cả lô hoặc khôi phục đè sổ quỹ. Triển khai production cần phê duyệt riêng.

## 8. Kịch bản nghiệm thu và bàn giao

| Tình huống | Kết quả bắt buộc |
|---|---|
| ACB +50.000 ₫, số dư 1.500.000 ₫, mã đúng trong chuỗi có dấu chấm | Ghi 50.000 ₫ đúng một thành viên, một lần thông báo cho lần ghi này. |
| Cùng người chuyển hai lần cùng số tiền, hai eventId khác nhau, không có khoản nhập tay nghi trùng | Hai khoản thu, không gộp. |
| Hai yêu cầu JSON đồng thời cùng mã; gửi lại sau đổi khóa | Một lần xử lý tài chính; không thêm lịch sử chờ hoặc thông báo trùng. |
| Cùng mã nhưng khác tiền hoặc nội dung | Báo xung đột, giữ nguyên bản gốc. |
| Mô phỏng rồi bật thật; yêu cầu cũ đến trễ; chuyển kênh khi đang xử lý | Không phát lại, không ghi trước mốc, không có hai kênh cùng ghi. |
| Thiếu mã, hai mã hoặc mã ngừng hoạt động | Chờ đối chiếu; số dư chưa đổi. |
| Tiền lương có mã FCF; thông báo mất phần GD | Lương bị loại, mẫu mất nội dung chỉ cảnh báo Admin. Không lộ số tiền trong log, lịch sử hay Hộp thư. |
| Sai tài khoản, tiền ra, số âm/thập phân, ngày sai hoặc giờ tương lai ngoài ngưỡng | Không sinh khoản thu hoặc khoản chờ. |
| MB Bank hoặc mã mới không có bộ đọc; gọi cả endpoint cũ | Không chạy bộ đọc ACB thay thế. QR và JSON hợp lệ vẫn độc lập. |
| Đã nhập 200.000 ₫, sau đó liên kết | Tổng vẫn 200.000 ₫, nguồn Nhập tay. Thử xác nhận/hủy đồng thời: chỉ một kết quả hợp lệ. |
| Khóa Sheets gọi API ghi, người không có quyền đổi tài khoản, truy cập khác CLB | Từ chối, không thay dữ liệu. |
| Gmail cũ gửi lại; xem khoản email đã hủy | Không tiếp nhận mới, lịch sử cũ vẫn đọc được. |

### Trình tự chuyển đổi và bằng chứng cần lưu

1. **Trước migration:** đối chiếu ngân hàng, BIN, số tài khoản QR, tài khoản ACB, mốc bật và chế độ. Kiểm tra riêng QR tải lên thủ công nếu còn sử dụng. Nếu hai đích không khớp, không tự động chuyển sang ghi thật. Sao lưu và kiểm tra khả năng khôi phục trước thay đổi dữ liệu.
2. **Diễn tập trên UAT:** thay khóa, cô lập Push và tác vụ bên ngoài. Bổ sung cấu trúc mới, giữ bảng cũ trong giai đoạn chuyển tiếp. Ánh xạ ID và lịch sử, không tạo lại khoản thu. Giữ các khoản đang chờ có thể xử lý và các khoản đã hủy vẫn đóng. Không xóa code Gmail, không tự bật lại Gmail khi quay lui.
3. **Kiểm thử:** chạy lại [test ACB hiện có](../../scripts/test-acb-email.ts), điều chỉnh kỳ vọng mẫu bị cắt ở đúng lớp xử lý; bổ sung test cho từng bộ đọc, API, DB đồng thời và phân quyền. Chạy `npm run test:acb`, `npm run test:transactions-export` và `npm run build`. Kiểm tra thủ công trên mobile/PC và Phím tắt với dữ liệu thử. Không coi test bộ đọc là bằng chứng đã ghi sổ đúng.
4. **Đối soát:** so sánh trước/sau trên cùng mốc: số giao dịch, tổng thu và chi, số dư, công nợ từng thành viên, ID liên kết, trạng thái chờ/hủy, lịch sử và số thông báo. Sai lệch chưa giải thích được thì dừng. Không đưa dữ liệu cá nhân vào báo cáo nghiệm thu.
5. **Bàn giao từng giai đoạn:** ghi phiên bản, URL UAT, kịch bản đã chạy, kết quả, phần chưa kiểm tra, hướng dẫn Hải thử và phương án quay lại. Chờ xác nhận trước giai đoạn sau. VM103 chỉ phát hành khi có yêu cầu riêng; khi đó kiểm tra migration, dry-run và chuẩn bị bản quay lại tương thích dữ liệu.

### Tài liệu cần đồng bộ khi triển khai

- [Hướng dẫn ACB ONE iOS](../19-ket-noi-acb-one-ios.md): đường dẫn tương thích, kiểm tra mẫu, đổi kênh và lỗi riêng tư.
- [Nghiệp vụ Gmail](../17-tu-dong-ghi-nhan-tien-nop-qua-email-acb.md) và [cài đặt Gmail](../18-cai-dat-gmail-acb.md): ghi rõ đã ngừng tiếp nhận, giữ làm tài liệu dự phòng; tắt trigger cũ do chủ tài khoản Gmail quản lý khi chuyển đổi.
- Bổ sung hướng dẫn API trực tiếp gồm trường bắt buộc, mã lỗi, cách thử lại, thu hồi khóa và ví dụ không chứa dữ liệu thật.
