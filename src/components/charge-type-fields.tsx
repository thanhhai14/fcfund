"use client";
import { MoneyInput } from "@/components/money-input";

import { useState } from "react";
import { Icon } from "./icon";
import { ICON_OPTIONS } from "@/lib/constants";

export function ChargeTypeFields({
  calculation = "MONTHLY",
  amount = 0,
  iconName = "wallet",
  color = "#ef7198",
  reportAsIcon = false,
  isLossPenalty = false,
  reportNextMonth = false,
  includeStatus = false,
  isActive = true,
}: {
  calculation?: "MONTHLY" | "OCCURRENCE";
  amount?: number;
  iconName?: string;
  color?: string | null;
  reportAsIcon?: boolean;
  isLossPenalty?: boolean;
  reportNextMonth?: boolean;
  includeStatus?: boolean;
  isActive?: boolean;
}) {
  const [selectedIcon, setSelectedIcon] = useState(iconName);
  const [selectedColor, setSelectedColor] = useState(color || "#ef7198");

  return (
    <>
      <div className="form-row">
        <label>
          Cách tính
          <select name="calculation" defaultValue={calculation}>
            <option value="MONTHLY">Theo tháng</option>
            <option value="OCCURRENCE">Theo số lần</option>
          </select>
        </label>
        <label>
          Đơn giá
          <MoneyInput name="amount" allowZero defaultValue={amount} />
        </label>
      </div>
      <div className="icon-config-grid">
        <label>
          Font Awesome icon
          <select
            name="iconName"
            value={selectedIcon}
            onChange={(event) => setSelectedIcon(event.target.value)}
          >
            {ICON_OPTIONS.map((icon) => (
              <option value={icon.value} key={icon.value}>{icon.label} · {icon.value}</option>
            ))}
          </select>
        </label>
        <label>
          Màu icon
          <span className="color-field">
            <input
              name="color"
              type="color"
              value={selectedColor}
              onChange={(event) => setSelectedColor(event.target.value)}
            />
            <code>{selectedColor.toUpperCase()}</code>
          </span>
        </label>
        <div className="icon-live-preview">
          <span style={{ color: selectedColor, borderColor: selectedColor }}>
            <Icon name={selectedIcon} />
          </span>
          <small>Xem trước</small>
        </div>
      </div>
      <label className="check-field report-mode-field">
        <input name="reportAsIcon" type="checkbox" defaultChecked={reportAsIcon} />
        <span>
          <strong>Hiển thị bằng icon trong báo cáo tháng</strong>
          <small>Số icon tương ứng với số lần phát sinh; nếu tắt sẽ hiển thị số tiền.</small>
        </span>
      </label>
      <label className="check-field penalty-mode-field">
        <input name="isLossPenalty" type="checkbox" defaultChecked={isLossPenalty} />
        <span>
          <strong>Tính là phạt thua khi chia đội</strong>
          <small>Chỉ dùng làm dữ liệu phong độ dự phòng cho trận lịch sử chưa nhập kết quả.</small>
        </span>
      </label>
      <label className="check-field report-next-month-field">
        <input name="reportNextMonth" type="checkbox" defaultChecked={reportNextMonth} />
        <span>
          <strong>Tổng kết vào tháng kế tiếp</strong>
          <small>Dùng cho khoản thu được chốt cuối tháng, nhưng hiển thị trong báo cáo công nợ của tháng sau.</small>
        </span>
      </label>
      {includeStatus && (
        <label className="check-field">
          <input name="isActive" type="checkbox" defaultChecked={isActive} />
          Đang sử dụng loại thu này
        </label>
      )}
    </>
  );
}
