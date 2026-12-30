# Bình chọn Hạt giống

Đặc tả FCFund · Trong Thành viên → Hạt giống. Không thay đổi thuật toán chia đội.

**Đã chốt:** Tự loại điểm lệch theo mục Cách tính. Tất cả thành viên đang hoạt động, đăng nhập cùng đội và người quản lý đợt được xem từng phiếu ngay khi gửi chính thức. Không cần thuộc danh sách bỏ phiếu để xem. Người ngoài đội hoặc chưa đăng nhập không xem được.

## Quản lý đợt

- Admin và Người tổ chức có quyền Quản lý Seed tạo, chia sẻ, theo dõi, đóng sớm có xác nhận hoặc hủy có lý do trước khi tổng kết. Một CLB chỉ có một đợt chưa kết thúc (kể cả đã lên lịch hoặc chờ tổng kết). Giữ vĩnh viễn lịch sử, không xóa hoặc mở lại đợt đã hủy.
- Nhập tên, hướng dẫn, ngày giờ bắt đầu và kết thúc theo múi giờ CLB. Khoảng nhận phiếu gồm giờ bắt đầu, không gồm giờ kết thúc. Server quyết định thời gian. Lịch đã tạo không tự thay đổi danh sách.
- Chọn sẵn toàn bộ hồ sơ ACTIVE cùng CLB, cho bỏ chọn trước khi tạo. Chốt ID, tên, Tier đã lưu (không lấy gợi ý) và cờ GK từ Vị trí mong muốn có GOALKEEPER. Không bổ sung người mới hoặc người ngoài danh sách được kích hoạt lại. Người chưa có tài khoản vẫn được đánh giá và được bỏ phiếu nếu liên kết sau đó.
- Không cho chỉnh Hạt giống mặc định khi đang bình chọn hoặc chờ xử lý. Không khóa chỉnh riêng trong trận/giải, không ghi ngược kết quả vào trận hay giải cũ. Không thay đổi tài chính.
- Tối thiểu 11 người trong danh sách để có thể đạt 10 phiếu từ người khác. Cảnh báo nếu số tài khoản liên kết hiện tại chưa đủ; không đồng nhất số người có thể gửi với số người được đánh giá.

## Phiếu

- Link chia sẻ riêng từng đợt. Đăng nhập rồi quay lại đúng phiếu. Kiểm tra CLB, tài khoản, trạng thái thành viên và danh sách ngay tại server. Xác định người gửi theo hồ sơ thành viên, không theo thiết bị. Quản lý không có hồ sơ không được bỏ phiếu.
- Tự lưu nháp theo người và đợt. Chọn Tier 1 (mạnh nhất) đến 7 hoặc Chưa rõ cho **từng người**, kể cả chính mình. Chưa rõ khác với bỏ trống. Xác nhận gửi một lần, khóa phiếu đã gửi cả khi mở nhiều tab. Không tính hoặc công khai nháp.
- Nhãn GK: “Đây là GK, hãy bình chọn theo GK, khi đá sẽ được cân đối lại”. Không nhân hệ số GK khi tính bình chọn. Không gợi ý sẵn Seed hiện tại.
- Bình chọn có danh tính: công bố người gửi và từng lựa chọn, kể cả tự đánh giá, kèm cảnh báo trước khi gửi. Không hiển thị điện thoại, thông tin tài khoản hoặc tài chính. Đánh dấu tự đánh giá là chỉ tham khảo.
- Người ngừng hoạt động không gửi mới; giữ phiếu đã gửi hợp lệ. Không cập nhật Seed cho người đang ngừng hoạt động khi tổng kết.

## Cách tính

1. Xét riêng từng người được đánh giá. Chỉ lấy phiếu chính thức. Bỏ Chưa rõ và tự đánh giá khỏi cả tử số, mẫu số và ngưỡng tối thiểu.
2. Tự động loại điểm lệch: khi có từ 10 điểm, lấy trung vị (trung bình hai điểm giữa nếu chẵn). Nếu ít nhất 80% điểm nằm cách trung vị không quá một Tier, loại khỏi phép tính điểm cách trung vị từ ba Tier trở lên. Xét hai chiều, đúng một lượt trên tập ban đầu, không loại dây chuyền. Chỉ xét một ô, không hủy cả phiếu. Lưu và hiển thị lý do. Đây là quy ước nội bộ, không chứng minh người đánh giá thiếu trung thực.
3. Còn dưới 10 điểm hợp lệ: giữ nguyên Tier và nguồn cũ, kể cả chưa có Tier. Không lấy tự đánh giá để bù.
4. Tính tổng số thứ tự Tier S, số điểm n. Kết quả = phần nguyên S/n cộng 1 chỉ khi 100 × (S mod n) > 55 × n. Không dùng trọng số chia đội hay trung bình đã làm tròn. 2,54 → T2; 2,55 → T2; 2,56 → T3. Ví dụ 2,551 hiển thị 2,55 vẫn phải lên T3.
5. Lưu số phiếu, phân bố, trung bình, Tier trước/sau và lý do không áp dụng. Ghi nguồn “Bình chọn” kể cả khi Tier không đổi. Chỉnh tay sau đó trả nguồn về người sửa. Nhật ký liên kết đợt và thay đổi.

## Vận hành

- Tự khóa đúng hạn bất kể tiến trình nền. Tổng kết đúng một lần trong giao dịch, khóa tranh chấp với phiếu gửi, cập nhật tay và đóng/hủy. Xử lý bù nếu máy chủ ngừng. Đảm bảo trận mới lấy Seed đã tổng kết.
- Hộp thư và Push: mở đợt, nhắc trước 24 giờ cho người chưa gửi, công bố kết quả. Không gửi nhắc trùng lúc mở với đợt ngắn hoặc gửi lặp khi chạy lại.
- Theo dõi người đã gửi, đang nháp, chưa gửi. Kết quả chia theo người, xem được ai đánh giá ai, phân biệt Chưa rõ, tự đánh giá và loại lệch. Giữ cả phiếu đã gửi của đợt hủy, không áp dụng.
- Kiểm thử: hai người tạo đồng thời, hai tab gửi, sai CLB, hết giờ, khóa chỉnh tay, thành viên thay đổi trạng thái, tự bầu, thiếu phiếu, 0,55, lệch hai chiều, đóng lặp, không thay trận cũ.

## Lộ trình

1. Cơ sở dữ liệu, quản lý đợt, danh sách cố định, khóa Hạt giống.
2. Link đăng nhập, nhập và lưu phiếu, công khai phiếu.
3. Tổng kết, nguồn và nhật ký.
4. Thống kê, thông báo, lịch chạy tự động.
5. Kiểm thử tích hợp và nghiệm thu UAT trước khi phát hành riêng.

## Ví dụ nghiệm thu điểm lệch

| Điểm từ người khác | Diễn giải |
|---|---|
| 1,1,2,2,2,2,2,2,3,3,7 | Trung vị 2, 10/11 gần trung vị. Đánh dấu 7. Nếu loại, còn 10 phiếu, trung bình 2. |
| 1,1,2,2,2,2,2,3,3,7 | Nếu loại 7 thì chỉ còn 9, giữ nguyên Seed. |
| 5,5,6,6,6,6,6,6,7,7,1 | Áp dụng đối xứng, đánh dấu 1. |
| 1,1,1,1,1,7,7,7,7,7 | Hai nhóm ý kiến, không đạt đồng thuận, không tự loại. |
| 1,1,2,2,2,2,3,3,7,7 | Đúng 80%, đánh dấu hai điểm 7. Nếu loại còn 8 phiếu, không cập nhật. |

Hạn chế: nếu hơn 20% điểm cực đoan, có thể không đạt ngưỡng đồng thuận. Ngược lại, ý kiến thiểu số hợp lý có thể bị đánh dấu. Không dùng quy tắc này để kết luận gian lận hoặc phạt người gửi.

## Vận hành dự kiến

- Chạy `npm run test:seed-polls`. Để diễn tập migration, chèn nội dung SQL 0032 tại dòng `-- MIGRATION` của `scripts/test-seed-poll-migration.sql` và cấp toàn bộ vào psql với ON_ERROR_STOP trên DB giả lập ghi trong script. Kết thúc bằng ROLLBACK, không chạy trên dữ liệu thật.
- Chỉ sau khi xác nhận chính sách và nghiệm thu: đặt lịch gọi nội bộ POST /api/cron/seed-polls mỗi phút với Bearer CRON_SECRET. Không dùng chung lịch thu tháng. UAT chỉ cho phép chạy riêng tác vụ này với SEED_POLL_UAT=1, không cấu hình VAPID và không gửi Push ra ngoài.
