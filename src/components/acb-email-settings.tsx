import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { acbEmailImports, acbEmailSettings, members } from "@/db/schema";
import { ACB_SENDER, ACB_SUBJECT } from "@/lib/acb-email-parser";
import { saveAcbSettings } from "@/app/(app)/settings/acb-actions";
import { formatMoney } from "@/lib/format";
import { ACB_HISTORY_PATH, acbImportStatusLabel } from "@/lib/acb-import-history";
import { MutationForm, SubmitButton } from "./mutation-form";

export async function AcbEmailSettings({ clubId }: { clubId: string }) {
  const [settings] = await db.select().from(acbEmailSettings).where(eq(acbEmailSettings.clubId, clubId)).limit(1);
  const imports = await db.select({ id: acbEmailImports.id, source: acbEmailImports.source, status: acbEmailImports.status, reason: acbEmailImports.reason, amount: acbEmailImports.amount, name: members.fullName, createdAt: acbEmailImports.createdAt, receivedAt: acbEmailImports.receivedAt, transactionDate: acbEmailImports.transactionDate })
    .from(acbEmailImports).leftJoin(members, eq(acbEmailImports.memberId, members.id)).where(eq(acbEmailImports.clubId, clubId)).orderBy(desc(acbEmailImports.createdAt)).limit(50);
  const stamp = (date: Date) => date.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  return <article className="panel">
    <div className="panel-heading"><div><span className="eyebrow">Ngân hàng · ACB</span><h2>Ghi nhận tiền nộp qua ngân hàng</h2></div></div>
    <MutationForm action={saveAcbSettings} className="form-stack">
      <label>Chế độ ghi nhận<select name="mode" defaultValue={settings?.mode ?? "OFF"}><option value="OFF">Tắt</option><option value="SIMULATE">Mô phỏng (chưa cộng tiền)</option><option value="LIVE">Tự động ghi nhận</option></select></label>
      <label>Tài khoản nhận ACB<input name="accountPattern" defaultValue={settings?.accountPattern ?? ""} placeholder="Nhập số tài khoản đầy đủ để dùng với iOS" required /></label>
      <p className="panel-note">ACB ONE (iOS): <code>/api/integrations/acb-ios</code><br />{settings?.iosActivatedAt ? `Mốc bật ghi nhận iOS: ${stamp(settings.iosActivatedAt)}.` : "Khi bật ghi nhận thật, iOS chỉ ghi khoản chuyển từ mốc bật trở đi."}</p>
      <label className="check-field"><input type="checkbox" name="emailEnabled" defaultChecked={settings?.emailEnabled ?? false} /> Nhận thêm qua Gmail (tắt khi chỉ dùng iOS)</label>
      <label>Gmail nhận thông báo<input name="mailbox" type="email" defaultValue={settings?.mailbox ?? ""} /></label>
      <label>Người gửi<input name="sender" type="email" defaultValue={settings?.sender ?? ACB_SENDER} required /></label>
      <label>Tiêu đề chính xác<input name="subject" defaultValue={settings?.subject ?? ACB_SUBJECT} required /></label>
      <p className="panel-note">Endpoint: <code>/api/integrations/acb-email</code><br />API key: {settings?.keyHash ? "Đã cấu hình" : "Chưa có"}. {settings?.activatedAt ? `Chỉ ghi nhận email từ ${stamp(settings.activatedAt)}.` : "Mốc bắt đầu sẽ được lưu khi bật ghi nhận thật lần đầu."}</p>
      <label className="check-field"><input type="checkbox" name="rotateKey" /> Tạo / thay API key (key cũ sẽ hết hiệu lực)</label>
      <label className="check-field"><input type="checkbox" name="revokeKey" /> Thu hồi API key Gmail và tắt nhận qua Gmail</label>
      <SubmitButton>Lưu cấu hình</SubmitButton>
    </MutationForm>
    <Link href={ACB_HISTORY_PATH} className="button secondary">Xem lịch sử nhận tiền</Link>
    <details><summary>Lịch sử xử lý (50 lượt gần nhất)</summary><div className="settings-list">{imports.map((row) => <div key={row.id}><span><strong>{acbImportStatusLabel(row.status, row.source)} · {row.name ?? "Không xác định thành viên"}</strong><small>{row.source === "ACB_IOS" ? "ACB · iOS" : "ACB · Email"} · {row.reason}</small><small>Nhận: {stamp(row.receivedAt)} · Xử lý: {stamp(row.createdAt)}{row.transactionDate ? ` · Ngày nộp: ${row.transactionDate}` : ""}</small></span><b>{row.amount ? formatMoney(row.amount) : "—"}</b></div>)}{!imports.length && <p>Chưa có thông báo được xử lý.</p>}</div></details>
  </article>;
}
