# Xuất Thu & chi từ FCFund sang Google Sheets

Google Sheets chỉ đọc sổ quỹ FCFund. API không trả khoản phải thu chưa nộp, giao dịch đã xóa, đối chiếu chưa xác nhận, thông báo ACB hay dữ liệu mô phỏng. Không xuất ghi chú ngân hàng, số tài khoản hay số điện thoại.

## 1. Cấu hình trên Vercel

1. Tạo khóa riêng bằng `openssl rand -hex 32`. Giữ khóa này riêng, không dùng lại khóa ACB.
2. Mở project FCFund → **Settings → Environment Variables**, thêm hai biến dưới đây cho môi trường **Production**. Xem [hướng dẫn Environment Variables của Vercel](https://vercel.com/docs/environment-variables/managing-environment-variables).

   | Biến | Giá trị |
   |---|---|
   | `TRANSACTIONS_EXPORT_API_KEY` | Khóa 64 ký tự hex vừa tạo |
   | `TRANSACTIONS_EXPORT_CLUB_ID` | UUID của đội trong bảng `clubs` |

   Để tra UUID, chạy truy vấn chỉ đọc `SELECT id, name FROM clubs ORDER BY name;` trong công cụ quản lý DB. Nếu `ACB_IOS_CLUB_ID` đang trỏ đúng đội thì có thể dùng cùng UUID; **không** dùng cùng khóa.
3. Deploy bản có API sau khi thêm cấu hình. Thay khóa hoặc thu hồi quyền bằng cách đổi hoặc xóa biến khóa rồi deploy lại. Không cần migration.

## 2. Cấu hình trong Google Sheets

1. Mở Google Sheet cần đồng bộ → **Tiện ích mở rộng → Apps Script**. Dán toàn bộ [mã Apps Script](../scripts/fcfund-transactions-sheets.gs) vào dự án gắn với Sheet và lưu. Nếu dự án đã có `onOpen()`, gộp phần thêm menu vào hàm đang có thay vì tạo hai hàm trùng tên. Xem [cách tạo menu tùy chỉnh](https://developers.google.com/apps-script/guides/menus).
2. Vào **Project Settings → Script Properties** và thêm:

   | Thuộc tính | Giá trị |
   |---|---|
   | `FCFUND_EXPORT_URL` | `https://www.trailang.io.vn/api/v1/transactions` (hoặc domain chính không chuyển hướng) |
   | `FCFUND_EXPORT_KEY` | Cùng khóa với `TRANSACTIONS_EXPORT_API_KEY` |
   | `FCFUND_DATE_FROM` | Tùy chọn; ví dụ `2026-11-01` |
   | `FCFUND_DATE_TO` | Tùy chọn; ví dụ `2026-11-30` |

   Hai thuộc tính ngày là mặc định dự phòng và có thể đặt độc lập. Không dán khóa vào ô Sheet hoặc chia sẻ quyền chỉnh sửa script cho người không được phép đọc sổ quỹ. Xem [cách lưu Script Properties](https://developers.google.com/apps-script/guides/properties#manage_script_properties_manually).
3. Tải lại Sheet và bấm **FCFund → Cập nhật Thu & chi**. Chấp nhận quyền Sheets và kết nối bên ngoài nếu Google hỏi khi chạy lần đầu.

Script tự tạo tab `FCFund_Data`. Mỗi lượt thay lại dữ liệu của khoảng đã chọn, không cộng dồn: giao dịch đã sửa sẽ cập nhật, giao dịch đã xóa không còn trong tab. Đặt công thức, báo cáo và nội dung nhập tay ở tab khác. API lỗi hoặc phản hồi không hợp lệ thì script giữ nguyên dữ liệu lần trước.

Chọn khoảng ngày trực tiếp trong tab `FCFund_Data`:

- `A1` ghi **Từ ngày**, `B1` là ô nhập; nếu trống, dùng `FCFUND_DATE_FROM`, rồi đến ngày đầu tháng hiện tại.
- `A2` ghi **Đến ngày**, `B2` là ô nhập; nếu trống, dùng `FCFUND_DATE_TO`, rồi đến hôm nay theo giờ Việt Nam.
- Hai ô ngày dùng định dạng `dd/MM/yyyy` và không bị ghi đè khi cập nhật. Xóa ô để dùng lại giá trị dự phòng. Nếu ngày không hợp lệ hoặc Từ ngày lớn hơn Đến ngày, script báo lỗi và giữ nguyên dữ liệu.

Header ở `A3:G3` (in đậm, căn giữa): **ID, Ngày giao dịch, Thu/Chi, Thành viên, Số tiền, Danh mục, Nguồn**. Hàng 4 in đậm, có **Tổng cộng** ở `A4` và công thức `=SUM(E5:E)` ở `E4`. Giao dịch bắt đầu từ hàng 5. Cột E dùng định dạng VND: Thu dương, Chi âm. Khi tự tính tổng ở tab khác, lấy từ `E5` trở xuống để không cộng lặp ô `E4`.

Nếu tab cũ có header ở hàng 1, lượt cập nhật thành công đầu tiên tự chuyển sang bố cục mới và để trống hai ô ngày. Kiểm tra công thức ở tab khác nếu chúng tham chiếu vị trí hàng hoặc cột cũ.

## 3. Gọi API trực tiếp

`GET /api/v1/transactions?from=2026-11-01&to=2026-11-30`, với header `Authorization: Bearer <khóa>`. Hai ngày bao gồm cả ngày đầu và cuối; tối đa 366 ngày và 5.000 giao dịch. Nếu vượt 5.000 giao dịch, chia khoảng ngắn hơn; API không trả dữ liệu cắt bớt.

Kết quả là JSON gồm `from`, `to`, `timezone`, `currency`, `count` và `data`. Mỗi giao dịch có `id`, `transactionDate`, `direction` (`IN`/`OUT`), `kind`, `amount` (số VND, luôn dương), `categoryName`, `memberName` và `source`. Để tính chênh lệch, cộng tiền Thu và trừ tiền Chi. Hai tên có thể là `null`.

- `401`: khóa thiếu/sai hoặc Vercel chưa cấu hình khóa và UUID hợp lệ.
- `400`: ngày không hợp lệ hoặc khoảng quá dài.
- `422`: quá 5.000 giao dịch.
- `503`: chưa đọc được dữ liệu; thử lại hoặc kiểm tra cấu hình DB.
- Nếu Sheet báo `301` hoặc `308`, dùng URL chính thức không chuyển hướng; script không gửi khóa qua redirect.

Kiểm thử cục bộ: `npm run test:transactions-export` (mô phỏng nguồn DB và Google Sheets, không ghi dữ liệu thật).
