import { SettingsGroup, SettingsSubgroup } from "@/components/settings-group";

export function SeedRules() {
  return <SettingsGroup icon="info" title="Cách tính Hạt giống" description="Điểm nào được tính? Khi nào Tier thay đổi?">
    <div className="form-stack">
      <SettingsSubgroup icon="star" title="1. Chọn Tier cho từng người">
        <p>Tier 1 là mức mạnh nhất, Tier 7 là mức thấp nhất. Hãy chọn theo khả năng thi đấu thực tế. Nếu chưa đá cùng hoặc chưa biết rõ người đó, chọn “Chưa rõ”.</p>
      </SettingsSubgroup>
      <SettingsSubgroup icon="list" title="2. Những đánh giá không tính điểm">
        <p>Chỉ tính phiếu đã gửi. Tự chấm cho mình, chọn “Chưa rõ” và điểm quá khác số đông không được cộng vào điểm trung bình, cũng không được tính vào mốc 10 đánh giá. Bạn vẫn xem được các lựa chọn này.</p>
      </SettingsSubgroup>
      <SettingsSubgroup icon="info" title="3. Thế nào là điểm quá khác số đông?">
        <p>Ví dụ: 2 người chấm Tier 1, 6 người chấm Tier 2, 2 người chấm Tier 3 và 1 người chấm Tier 7. Có 10 trong 11 người chọn Tier 1–3. Điểm Tier 7 bị loại, nhưng các điểm người đó chấm cho cầu thủ khác vẫn được xét riêng.</p>
        <p>Khi có ít nhất 10 người khác chấm Tier, hệ thống xếp các số từ bé đến lớn, lấy số ở giữa làm mốc. Nếu có hai số ở giữa thì lấy trung bình của hai số đó. Trong ví dụ trên, mốc là 2.</p>
        <p>Nếu ít nhất 80% số điểm cách mốc không quá 1 Tier, những điểm cách mốc từ 3 Tier trở lên sẽ bị loại, cả cao lẫn thấp. Nếu không đạt 80%, không loại điểm nào. Hệ thống chỉ xét một lượt, không loại tiếp sau khi bỏ điểm lệch.</p>
      </SettingsSubgroup>
      <SettingsSubgroup icon="check" title="4. Cần bao nhiêu người đánh giá?">
        <p>Cần ít nhất 10 đánh giá hợp lệ cho mỗi cầu thủ. Nếu chỉ còn 9, Tier dự kiến vẫn hiện để tham khảo nhưng khi tổng kết người đó giữ Tier cũ. Nếu chưa có Tier thì vẫn để trống.</p>
      </SettingsSubgroup>
      <SettingsSubgroup icon="chart" title="5. Tính Tier cuối cùng như thế nào?">
        <p>Cộng các số Tier hợp lệ rồi chia cho số người chấm hợp lệ. Trong ví dụ trên, sau khi bỏ điểm 7, tổng là 20. Chia cho 10 người, kết quả là Tier 2.</p>
        <p>Chỉ tăng lên số kế tiếp nếu phần sau dấu phẩy lớn hơn 0,55. Ví dụ: 2,54 và 2,55 đều là Tier 2; 2,56 là Tier 3. Hệ thống dùng điểm gốc, không làm tròn trước khi so sánh.</p>
      </SettingsSubgroup>
      <SettingsSubgroup icon="users" title="6. Đánh giá thủ môn (GK)">
        <p>Hãy đánh giá khả năng bắt bóng và thi đấu ở vị trí thủ môn. GK được tính điểm như mọi cầu thủ khác. Việc cân đối GK diễn ra khi chia đội.</p>
      </SettingsSubgroup>
      <SettingsSubgroup icon="calendar-check" title="7. Ai xem được phiếu? Khi nào áp dụng?">
        <p>Chỉ bạn thấy bản nháp. Ngay khi gửi, bạn không thể sửa nữa và thành viên đã đăng nhập cùng đội xem được tên bạn cùng từng lựa chọn.</p>
        <p>Tier dự kiến và điểm tạm loại có thể thay đổi khi có thêm phiếu. Chỉ khi tổng kết mới cập nhật Hạt giống mặc định của người còn hoạt động, không đổi Seed riêng đã lưu trong trận hoặc giải đấu.</p>
      </SettingsSubgroup>
    </div>
  </SettingsGroup>;
}
