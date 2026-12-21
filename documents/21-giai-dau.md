# Giải đấu nội bộ

Chạy migration 0026 và 0027 trước khi triển khai. Kiểm thử luật: `npm run test:tournaments`.

## Banner giải đấu

Chọn một ảnh khi tạo giải hoặc vào **Điều lệ → Cấu hình thi đấu** để tải, thay hoặc xóa banner. Hỗ trợ ảnh tĩnh JPG, PNG, WebP tối đa 10 MB, nên dùng ảnh ngang 2:1. Cả tên và ngày giải vẫn hiển thị ngoài ảnh. Nhấn ảnh ở đầu trang để phóng to. Không có banner thì dùng giao diện và ảnh chia sẻ mặc định.

Ảnh dùng chung cho thẻ giải, trang nội bộ, trang công khai và preview 1200 × 630 (thêm nền, không cắt ảnh). Kiểm tra nội dung trước khi bật công khai; ứng dụng mạng xã hội có thể lưu ảnh cũ. Production dùng Vercel Blob riêng tư. Với DB test 127.0.0.1:5433/fcfund_test, ảnh chỉ lưu tạm ở thư mục fcfund-test-banners trong thư mục tạm của hệ điều hành.

## Chia sẻ giải đấu

Ngay từ lúc chuẩn bị giải, Admin hoặc Người tổ chức chọn **Công khai giải đấu** ở đầu trang chi tiết, sau đó **Sao chép link** hoặc **Chia sẻ**. Mỗi giải mặc định chưa công khai. Đường dẫn dạng `/t/A7K` có 3 ký tự gồm chữ và số, không phân biệt hoa thường. Mã ngắn dễ đoán, không phải mật khẩu. Khi tắt hoặc xóa giải, mã cũ hết hiệu lực và không được cấp lại. Tắt chia sẻ không xóa bản sao hay ảnh preview đã được người khác lưu.

Trước khi chốt, khách xem tên, ảnh, Tier đã lưu của giải và GK. Bảng dùng màu của bảng Seed, mặc định Tier 1 → 7 rồi tên A–Z. Kết quả bốc thăm nháp không công khai. Khi chốt, cùng link chuyển sang đội hình chính thức thay cho bảng Tier, sau đó hiện lịch, kết quả, nhánh đấu, BXH theo thể thức và thống kê khi đã có kết quả. Không gửi bản bốc thăm gốc hay dữ liệu tiền phạt từ cấu hình. **Toàn bộ văn bản điều lệ do người tổ chức nhập được công khai**, kể cả thông tin tài chính nếu tự viết vào đó.

Trang kiểm tra phiên bản mỗi 30 giây khi đang xem (2 phút sau khi giải kết thúc), tạm ngưng khi ẩn trang và kiểm tra khi quay lại. Có nút làm mới thủ công. Chưa có lịch vẫn xem được đội hình và điều lệ.

## Điều lệ từ Google Docs

Trong **Điều lệ → Chỉnh sửa nội dung điều lệ**, chọn **Google Docs**, dán đường dẫn gốc Google Docs hoặc Google Drive, chọn **Xem trước** rồi **Lưu nội dung điều lệ**. Không dùng đường dẫn xuất bản `/pub`. Giải cũ mặc định dùng **Nhập trực tiếp**; đổi nguồn không xóa nội dung đã lưu của nguồn kia.

FCFund chỉ lưu ID và nhúng Google Drive Preview khi mở tab, không nhập bản sao. Sau khi sửa trên Google, bấm **Tải lại** nếu bản xem trước chưa cập nhật. Nếu muốn khách xem không cần đăng nhập, cấp quyền **Bất kỳ ai có đường liên kết → Người xem** và kiểm tra bằng cửa sổ ẩn danh. Tài liệu sẽ hiển thị nguyên nội dung kể cả Seed, tiền phạt hoặc thông tin riêng nếu có. Muốn thu hồi quyền xem tài liệu, cần thay đổi quyền trên Google riêng.

## Xử thua 0–3

Trong **Nhập kết quả → Cách ghi nhận kết quả**, chọn **Xử thua 0–3** kèm tên đội bị xử thua, kiểm tra tỉ số rồi xác nhận. Áp dụng cho trận không diễn ra. Không ghi GK, bàn cá nhân, kiến tạo, luân lưu hoặc thẻ. Tỉ số chính thức được tính vào BXH và nhánh đấu; thống kê bàn thắng và trung bình bàn/trận trên sân loại trừ trận xử thua. Không thay đổi cách tính án treo giò: kết quả xử thua vẫn tính là một lượt trận của đội.

Nếu chỉ một đội không đủ quân số sau treo giò, chỉ có thể xử thua đội đó. Nếu cả hai đội đều thiếu, không tự chọn đội thắng. Trận chưa xác định cặp hoặc chưa ghi kết quả trận trước không được xử thua. Admin có thể hủy kết quả theo quy tắc phụ thuộc hiện tại.

## Tổ chức

Khi tải trang, tên, ảnh, số áo và biệt danh lấy từ hồ sơ hiện tại theo ID thành viên cùng CLB. Đội hình nội bộ và công khai hiển thị số áo · GK · biệt danh, bỏ phần trống và biệt danh trùng tên. Rê chuột hoặc nhấn vào biệt danh để xem đầy đủ. Xem lại bốc thăm cũng dùng tên và ảnh hiện tại, kể cả người đã được thay ra. Không thay đổi bản bốc thăm đã lưu, đội, màu áo, GK, Tier hay kết quả. Nếu không tìm thấy thành viên, dùng tên đã lưu trong giải.

Khi nhập kết quả, danh sách chọn người ghi bàn (kể cả phản lưới), kiến tạo và nhận thẻ hiển thị #số áo · tên · biệt danh nếu có. Các ô chọn khác giữ nguyên.

Sau khi chốt đội hình, người quản lý có thể thêm, thay hoặc xóa logo tại Thiết lập đội bóng, kể cả khi đã có kết quả. Chọn JPG, PNG hoặc WebP tối đa 10 MB/ảnh, tổng ảnh gửi tối đa 3 MB/lần lưu. Ảnh tối đa 3 MB được gửi nguyên bản, ảnh lớn hơn được thu nhỏ trên trình duyệt. Máy chủ từ chối logo hoàn toàn trong suốt trước khi ghi ảnh và cập nhật đội, giữ nguyên logo cũ nếu lỗi. Logo giữ tỉ lệ, lưu WebP tối đa 512 px cạnh dài. Trang nội bộ và công khai dùng chung logo trước tên đội, trừ danh sách thả xuống. Khi chưa có logo hoặc không tải được, dùng hình khiên theo màu áo và tên viết tắt. Bốc thăm gốc luôn dùng hình khiên với tên và màu gốc.

Admin và Người tổ chức có quyền mặc định xem và tổ chức; Thủ quỹ và Thành viên chỉ xem giải đã chốt đội. Hai policy riêng: tournaments.view, tournaments.manage. Ban tổ chức chọn thành viên hoạt động cùng CLB, không mở RSVP. Điều lệ được lưu khi tạo; danh sách tham gia có thể đổi đến trước khi xác nhận đội hình.

1. Chọn sân 5/7/11, 2–32 đội, quân số tối thiểu mỗi đội khi thi đấu, phí thẻ và thể thức. Chọn thành viên, chỉnh Tier 1–7 và GK. Giá trị ban đầu lấy từ Seed mặc định và vị trí mong muốn; chỉnh trong giải không ghi ngược.
2. Seed của giải: tìm theo tên không dấu, lọc Tier, sắp xếp theo Tier hoặc tên. **Lưu Tier & GK** lưu toàn bộ danh sách, kể cả các dòng bị lọc, không bốc thăm hay sửa Seed chung. **Làm mới** tải lại bảng đã lưu của giải, hỏi trước khi bỏ chỉnh sửa. Khi Admin sửa Seed sau khi bốc, thay đổi chỉ áp dụng cho lần bốc tiếp theo, không thay đội hình nháp.
   Bốc thăm: đủ số đội × cỡ sân và ít nhất một GK mỗi đội. GK chính có trọng số Seed 80%. Nếu dư ứng viên GK thì số còn lại đá sân. Vẫn ưu tiên phân bổ đều cầu thủ sân Tier 1, sau đó chọn phương án có chênh lệch Seed trung bình toàn đội thấp nhất trong các phương án thử. Không dùng lịch sử đồng đội, phong độ, thế mạnh hay vị trí sân.
3. Bốc lần đầu và bốc lại đều tự trình chiếu kết quả đã lưu. Chọn Bỏ qua để công bố ngay, Xem đội hình để mở bản nháp. Với giải lớn, vòng quay hiển thị tối đa 32 người chưa công bố tại một thời điểm và tự cuộn tới đội nhận cầu thủ. Kiểm tra, đổi người trong bản nháp và xác nhận với tên mặc định. Chỉ Admin được bốc lại bản nháp. Xem lại dùng kết quả gốc, không chia lại đội.
4. Sau khi chốt đội hình, chọn bốc lịch ngẫu nhiên hoặc **Tự chọn cặp đấu**. Với loại trực tiếp, chọn cặp mở màn và đội miễn vòng nếu có; với vòng tròn, chọn cặp vòng 1 và đội nghỉ nếu số đội lẻ; với vòng bảng, chọn cả bảng và cặp vòng 1. Mỗi đội phải xuất hiện đúng một lần. Hệ thống sinh phần lịch còn lại, cố định nhánh và chưa tự phân giờ hoặc sân.
   Trước khi chốt, **Lưu đội hình nháp** lưu đổi đội mà không ghi đè kết quả bốc thăm gốc. Đổi danh sách tham gia sẽ bỏ bản chia cũ và yêu cầu bốc lại. Có thể xóa giải chưa có kết quả từ thẻ giải trong danh sách; thao tác có xác nhận và ghi nhật ký.
5. Nhập sau trận, chọn GK của từng đội. Kết quả và thẻ được kiểm tra lại trên máy chủ. Admin có thể hủy để nhập lại, từ trận phụ thuộc cuối về trước.

Sau khi chốt đội hình, chọn **Thiết lập đội bóng** ở phần Đội hình đã chốt hoặc tab **Đội hình** để đổi tên, màu áo và chọn đội trưởng, kể cả sau khi có kết quả. Màu trùng chỉ hiện cảnh báo. Đội trưởng phải thuộc đội, có thể là GK; nếu bị thay ra thì cần chọn lại. Thiết lập không đổi lịch, kết quả hoặc tên và màu của lần bốc thăm gốc.

Đội hình chính thức xếp đội trưởng (huy hiệu C), GK rồi Tier 1–7, cùng Tier theo tên. Trang công khai không hiện Tier sau khi chốt. Tổng quan hiện đội hình đến khi xếp lịch; tab Đội hình vẫn hiện sau khi xếp lịch.

Sau khi bốc lịch, ban tổ chức có thể bổ sung hoặc thay cầu thủ ngoài danh sách giải ở tab **Đội hình**. Người thay GK nhận vị trí GK của đội. Không đổi cặp đấu hoặc đội hình gốc khi xem lại. Đội đã có kết quả không thể chỉnh danh sách bằng thao tác này.

Seed trung bình dùng chung khi bốc thăm và hiển thị trong Giải đấu, tính cả cầu thủ dự bị: lấy tổng điểm Seed có trọng số chia cho tổng trọng số, với cầu thủ sân tính 100% và GK tính 80%. Cách tính ở Trận đấu thường không đổi.
Tab **Điều lệ** mở được từ lúc chuẩn bị giải. Người có quyền tổ chức có thể lưu văn bản thường hoặc HTML (tiêu đề, in đậm, danh sách, liên kết, bảng), sau đó nội dung hiển thị trong giải như một văn bản. Phần này lưu riêng với cấu hình thi đấu và mức phạt.

Trong tab **Điều lệ**, người có quyền tổ chức có thể lưu lại mức phạt thẻ. Khi tạo giải hoặc cập nhật mức phạt, mỗi ô nhận số nguyên từ 1 đến 1.000.000.000 ₫ và tự thêm dấu phân cách hàng nghìn khi rời ô. Tiền phạt trong giải được tính lại cho cả thẻ đã ghi; không đổi thẻ, án treo giò, Fair Play hay công nợ chung.

## Thể thức

- Loại trực tiếp: miễn vòng đầu nếu cần; có thể chọn tranh hạng ba từ 4 đội. Nếu hòa, nhập tỷ số luân lưu phân định thắng thua, không nhập người đá và không cộng bàn cá nhân.
- Vòng tròn 1 hoặc 2 lượt: thắng 3, hòa 1, thua 0. Bằng điểm xét điểm, hiệu số, bàn thắng đối đầu và xét lại nhóm còn hòa. Sau đó hiệu số, bàn thắng toàn bảng, Fair Play, cuối cùng dùng thứ tự bốc thăm đầu giải. Fair Play: vàng −1, hai vàng −3, đỏ trực tiếp −4, vàng và đỏ trực tiếp −5.
- Kết hợp: tối thiểu 4 đội, 2 bảng, mỗi bảng 2 đội vào bán kết chéo. Chỉ mở bán kết khi mọi trận vòng bảng đã có kết quả.

## Kỷ luật và thống kê

Mỗi bàn có người ghi, kiến tạo tùy chọn và khác người ghi. Phản lưới chọn cầu thủ đối phương, không tính kiến tạo hoặc thành tích ghi bàn. Mỗi cầu thủ chọn một mức thẻ cho từng trận: vàng, hai vàng (chỉ tính tiền một đỏ), đỏ trực tiếp, hoặc vàng rồi đỏ trực tiếp (tính cả hai mức). Không cộng dồn vàng qua trận.

Hai vàng cùng trận hoặc đỏ trực tiếp cấm đúng trận kế tiếp của đội trong giải, kể cả tranh hạng ba. Lượt miễn không tiêu án. Không mượn GK: chọn người đủ điều kiện cùng đội. Được đá thiếu nếu đủ tối thiểu; dưới ngưỡng chặn nhập, chưa có xử thua hành chính. Không chuyển án sang giải khác.

Dữ liệu lưu theo CLB trong tournaments, gồm điều lệ, danh sách, đội gốc, đội chốt, thứ tự bốc, kết quả theo mã trận. Lịch, bảng, thống kê và án phạt được tính lại từ các dữ liệu này. Khóa bản ghi và kiểm tra revision chống ghi đè. Không tạo trận thường, khoản phải thu, giao dịch quỹ hay member_match_stats. Không có đường dẫn công khai trong bản này.
