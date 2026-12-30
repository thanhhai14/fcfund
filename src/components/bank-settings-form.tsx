"use client";

import { useActionState, useState } from "react";
import { saveBankSettings } from "@/app/(app)/settings/bank-actions";
import { confirmAction } from "./ui-feedback";
import { SettingsSubgroup } from "./settings-group";
import { Icon } from "./icon";
import { PendingButton } from "./mutation-form";

export function BankSettingsForm({ version, mode, activatedAt, notificationReady, notificationKey, directKey, directReady, activeChannel, bankCode, readerLabel }: {
  activatedAt?: string;
  version: string; mode: string; notificationReady: boolean; notificationKey: boolean;
  directKey: boolean; directReady: boolean; activeChannel: string; bankCode: string; readerLabel: string;
}) {
  const [channel, choose] = useState(activeChannel);
  const direct = channel === "DIRECT";
  const ready = direct ? directReady : notificationReady;
  const hasKey = direct ? directKey : notificationKey;
  const [hidden, hide] = useState(false);
  const [result, submit, pending] = useActionState(async (_: unknown, form: FormData) => {
    const op = form.get("operation");
    const prompt = channel !== activeChannel ? "Chuyển sang kênh đã chọn? Kênh hiện tại sẽ dừng nhận tiền. Thao tác này cũng áp dụng chế độ hoặc thay đổi khóa đã chọn." : op === "rotate" && hasKey ? "Khóa cũ sẽ ngừng hoạt động và API chuyển sang mô phỏng. Tạo khóa mới?"
      : op === "revoke" ? "Thu hồi khóa và tắt API nhận tiền?"
      : op === "save" && form.get("mode") === "LIVE" && mode !== "LIVE" ? "Bắt đầu ghi tiền vào sổ quỹ từ thời điểm này?" : null;
    if (prompt && !await confirmAction(prompt)) return null;
    hide(false);
    return { ...await saveBankSettings(form), operation: op };
  }, null);
  return <form action={submit} className="form-stack">
    <input type="hidden" name="version" value={version} />
    <div className="form-row bank-mode-row" key={version + channel}>
      <label>Kênh tiếp nhận<select disabled={pending} name="channel" value={channel} onChange={e => { choose(e.target.value); hide(true); }}>
        <option value="NOTIFICATION">Thông báo ngân hàng</option>
        <option value="DIRECT">API trực tiếp</option>
      </select></label>
      <label>Chế độ<select name="mode" defaultValue={activeChannel === channel ? mode : hasKey && ready ? "SIMULATE" : "OFF"}>
        <option value="OFF">Tắt</option>
        <option disabled={!ready || !hasKey} value="SIMULATE">Mô phỏng</option>
        <option disabled={!ready || !hasKey} value="LIVE">Chính thức</option>
      </select>
        {mode === "LIVE" && channel === activeChannel && activatedAt && <small>Bật chính thức: {activatedAt}</small>}
      </label>
    </div>
    {channel !== activeChannel && <p className="panel-note">Kênh đang lưu: {activeChannel === "DIRECT" ? "API trực tiếp" : "Thông báo ngân hàng"}. Lưu hoặc tạo khóa sẽ chuyển kênh.</p>}
    {direct ? <SettingsSubgroup icon="code" title="Mẫu JSON · API trực tiếp">
      <p className="panel-note">Đổi số tài khoản, mã thành viên và thời gian trước khi thử. Giữ nguyên eventId khi gửi lại cùng một giao dịch.</p>
      <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify({
        eventId: "demo-001", bankCode, accountNumber: "THAY_SO_TAI_KHOAN", direction: "IN",
        currency: "VND", amount: 200000, occurredAt: "2026-01-01T18:30:00+07:00", description: "FCF ABC234",
      }, null, 2)}</pre>
    </SettingsSubgroup> : <p>Bộ đọc thông báo: {readerLabel}</p>}
    {!ready && <p className="panel-note">Kiểm tra tài khoản tại Đội bóng &amp; quỹ → Thông tin đội bóng. Chỉ ACB ONE hỗ trợ đọc thông báo.</p>}
    <PendingButton name="operation" value="save" pendingLabel="Đang lưu…"><Icon name="save" /> Lưu kênh và chế độ</PendingButton>
    {result?.operation === "save" && <p role="status" className={result.ok ? "form-message success" : "form-message error"}>{result.message}</p>}
    <SettingsSubgroup icon="key" title="Khóa API" badge={hasKey ? "Đã cấu hình" : "Chưa có"} positive={hasKey}>
      <p className="panel-note">Tạo khóa sẽ chuyển sang mô phỏng. Dùng Bearer tại <code>/api/v1/bank/receipts</code>. Mỗi kênh có khóa riêng. Chỉ kênh đang chọn được nhận tiền.</p>
      <div className="form-row">
        <PendingButton disabled={!ready} className="button secondary" name="operation" value="rotate" pendingLabel="Đang tạo…"><Icon name={hasKey ? "refresh" : "key"} /> {hasKey ? "Đổi khóa" : "Tạo khóa"}</PendingButton>
        {hasKey && channel === activeChannel && <PendingButton className="button danger" name="operation" value="revoke" pendingLabel="Đang thu hồi…"><Icon name="ban" /> Thu hồi khóa</PendingButton>}
      </div>
      {result && result.operation !== "save" && !hidden && <p role="status" className={result.ok ? "form-message success" : "form-message error"}>{result.message}</p>}
      {result && "secret" in result && typeof result.secret === "string" && !hidden && <label>Sao chép khóa ngay, chỉ hiển thị lần này
        <input readOnly value={result.secret} onFocus={e => e.target.select()} />
        <button type="button" className="button secondary" onClick={() => hide(true)}><Icon name="check" /> Đã sao chép, ẩn khóa</button>
      </label>}
    </SettingsSubgroup>
  </form>;
}
