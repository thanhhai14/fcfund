# Đăng nhập Zalo chuyển nhầm sang 0.0.0.0:3000 trên VM103

**Trạng thái tại thời điểm chẩn đoán:** Đã xác định nguyên nhân, chưa sửa.

**Phạm vi kiểm tra:** FCFund trên VM103, commit `bb76413`, Next.js 16.3.5.

## 1. Kết luận

Sau khi Zalo xác thực, FCFund dùng `request.url` làm địa chỉ gốc để tạo URL chuyển hướng. Trong môi trường Docker hiện tại, địa chỉ này có thể chứa hostname và cổng nội bộ của Next.js. Trình duyệt vì thế nhận đích sai dù người dùng truy cập bằng tên miền công khai.

| Sau khi đăng nhập | URL |
|---|---|
| Người dùng ghi nhận | `https://0.0.0.0:3000/dashboard` |
| Mong đợi trên PRD | `https://www.trailang.io.vn/dashboard` |

Điểm cần sửa là **cách FCFund tạo URL trả về trình duyệt**, không phải địa chỉ lắng nghe của Docker hay URL callback đăng ký với Zalo.

## 2. Bằng chứng và giới hạn kiểm tra

### Cấu hình đã đọc trên VM103

| Biến | Giá trị | Vai trò |
|---|---|---|
| `HOSTNAME` | `0.0.0.0` | Lắng nghe trên các giao diện mạng của container |
| `PORT` | `3000` | Cổng nội bộ |
| `APP_URL` | `https://www.trailang.io.vn` | Địa chỉ công khai của FCFund |
| `ZALO_REDIRECT_URI` | `https://www.trailang.io.vn/api/auth/zalo/callback` | Địa chỉ Zalo trả người dùng về sau xác thực |

Đối chiếu [Dockerfile](../../Dockerfile) và [Compose production](../../compose.production-live-candidate.yaml). Hai URL công khai đã đúng. Tuy nhiên, nhánh chuyển tới Dashboard không dùng chúng.

### Luồng xử lý trong code

Trong [callback Zalo](../../src/app/api/auth/zalo/callback/route.ts), với tài khoản đã liên kết và không qua handoff, ứng dụng gọi `createSession(...)` trước khi thực hiện dòng 245:

```ts
const response = NextResponse.redirect(new URL("/dashboard", request.url));
```

Trong bản Next.js đã kiểm tra, `attachRequestMeta` tại `node_modules/next/dist/server/next-server.js:1280` có thể ghép URL ban đầu từ giao thức chuyển tiếp, hostname và cổng của máy chủ. Điều này giải thích vì sao URL sai vẫn có `https` nhưng lại mang địa chỉ `0.0.0.0:3000`. Không chỉnh trực tiếp thư viện Next.js.

### Tái hiện trên PRD mà không đăng nhập

Một API khác dùng cùng cách ghép URL. Kiểm tra bằng HEAD, không có cookie, dùng ID giả, không theo chuyển hướng:

```bash
curl -sSI --max-time 10 -o /dev/null -w '%{http_code} %{redirect_url}\n' https://www.trailang.io.vn/api/payments/debt-reminder/redirect-check
```

Kết quả trước khi sửa:

```text
302 https://0.0.0.0:3000/login?returnTo=%2Fnotifications%2Fredirect-check
```

Kết quả mong đợi:

```text
302 https://www.trailang.io.vn/login?returnTo=%2Fnotifications%2Fredirect-check
```

Phép thử này xác nhận lỗi tạo URL trên VM103. Nhánh chưa đăng nhập trả về trước khi tra cứu khoản nhắc nợ. Không thực hiện thanh toán. Đích sai `/dashboard` do người dùng báo và khớp với code; chưa chạy lại đăng nhập Zalo thật hoặc xác minh cookie phiên trên thiết bị người dùng.

## 3. Các vị trí cần rà soát

Số dòng tính theo commit `bb76413`. Ngoài trường hợp đã tái hiện, các nhánh còn lại được xác định qua mã nguồn.

| Tệp | Dòng | Đích nội bộ |
|---|---:|---|
| [Zalo callback](../../src/app/api/auth/zalo/callback/route.ts) | 245 | `/dashboard` sau khi tạo phiên |
| Cùng tệp | 84 | `/login` khi hoàn tất handoff trên Android |
| Cùng tệp | 100, 299 | `/zalo/pending`, `/zalo/link` |
| Cùng tệp | 136 | `/login?zaloRetry=14019` |
| [Nhắc đóng quỹ](../../src/app/api/payments/debt-reminder/[id]/route.ts) | 18, 31 | `/notifications/{id}`, `/login?returnTo=…` |
| [Nhắc đóng quỹ mô phỏng](../../src/app/api/payments/debt-reminder-test/[id]/route.ts) | 19, 32 | `/notifications/demo/{id}`, `/login?returnTo=…` |

**Không thay thế hàng loạt** mọi chỗ dùng `request.url`. Đọc tham số truy vấn không gây lỗi này. Giữ nguyên URL ủy quyền của Zalo, URL thanh toán bên ngoài và các đường dẫn tương đối trong JSON của [handoff/status](../../src/app/api/auth/zalo/handoff/status/route.ts) và [pending/status](../../src/app/api/auth/zalo/pending/status/route.ts).

## 4. Hướng sửa đề xuất

1. Tạo một hàm dùng chung cho URL chuyển hướng nội bộ. Chỉ nhận đường dẫn nội bộ và kiểm tra URL sau khi ghép vẫn thuộc địa chỉ gốc đã cho phép.
2. Trên PRD, lấy giao thức và tên miền từ `APP_URL` đã xác thực. Nếu cấu hình thiếu hoặc sai, báo lỗi cấu hình thay vì trả URL nội bộ. Không đổi `HOSTNAME` sang tên miền công khai.
3. Kiểm tra riêng UAT: [Compose rehearsal](../../compose.rehearsal.yaml) mặc định khai báo `http://localhost:31803`, trong khi thiết bị LAN truy cập `https://192.168.10.232:31803`. Xác minh cấu hình thực tế trước khi dùng `APP_URL` ở mọi môi trường. Không cố định tên miền PRD trong code.
4. [getRequestOrigin()](../../src/lib/request-origin.ts) hiện ưu tiên header chuyển tiếp. Nếu dùng lại, chỉ chấp nhận header từ proxy tin cậy và đối chiếu với danh sách địa chỉ cho phép. Không dùng trực tiếp giá trị Host do bên ngoài cung cấp.
5. Giữ nguyên mã HTTP, đường dẫn, tham số `returnTo`, `payment`, `zaloRetry` và thao tác tạo/xóa cookie. Không sao chép query OAuth chứa `code` hay `state` sang URL đích hoặc log.

Không cần migration DB cho phương án này. Chưa có bằng chứng cần thay DNS, Cloudflare Tunnel hoặc cấu hình ứng dụng Zalo.

## 5. Checklist nghiệm thu

- [ ] Kiểm thử hàm ghép URL với địa chỉ nội bộ Docker, URL công khai có cổng và cấu hình không hợp lệ. Đảm bảo không chuyển sang tên miền ngoài danh sách cho phép.
- [ ] Trên UAT, thử hai API nhắc đóng quỹ khi chưa đăng nhập. Kiểm tra đúng giao thức, host, cổng và `returnTo`; không chuyển sang PRD hoặc localhost.
- [ ] Kiểm tra các nhánh Zalo: đã liên kết, chưa liên kết, chờ duyệt, thử lại lỗi 14019, Android handoff và iOS PWA. Nếu UAT tắt Zalo, dùng kiểm thử mô phỏng và ghi rõ phần chưa kiểm chứng trên thiết bị thật.
- [ ] Sau khi được duyệt phát hành, chạy lại lệnh HEAD ở mục 2. Kiểm tra đăng nhập Zalo thật: về đúng Dashboard, phiên còn hiệu lực khi tải lại và không lặp đăng nhập.
- [ ] Kiểm tra đăng nhập thông thường và liên kết thanh toán không bị thay đổi. Không cần chuyển tiền thật để kiểm tra địa chỉ đích.
