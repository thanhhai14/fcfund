import { receiptLabel } from "@/lib/banking/source";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { bankReceipts, bankReceiptSettings, members, clubs } from "@/db/schema";
import { directReady } from "@/lib/banking/direct";
import { hasLegacyKey } from "@/lib/banking/keys";
import { bankReader, notificationReady, accountNumber } from "@/lib/banking/registry";
import { BankSettingsForm } from "./bank-settings-form";
import { SettingsSubgroup } from "./settings-group";
import { Icon } from "./icon";
import { BankPreview, BankRules } from "./bank-rules";
import { formatMoney } from "@/lib/format";
import { BANK_HISTORY_PATH, bankImportStatusLabel } from "@/lib/banking/history";

export async function BankSettings({ clubId }: { clubId: string }) {
  const [settings] = await db.select().from(bankReceiptSettings).where(eq(bankReceiptSettings.clubId, clubId)).limit(1);
  const imports = await db.select({ id: bankReceipts.id, source: bankReceipts.source, bankCode: bankReceipts.bankCode, status: bankReceipts.status, reason: bankReceipts.reason, amount: bankReceipts.amount, name: members.fullName, createdAt: bankReceipts.createdAt, receivedAt: bankReceipts.receivedAt, transactionDate: bankReceipts.transactionDate })
    .from(bankReceipts).leftJoin(members, eq(bankReceipts.memberId, members.id)).where(eq(bankReceipts.clubId, clubId)).orderBy(desc(bankReceipts.createdAt)).limit(50);
  const stamp = (date: Date) => date.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const [club] = await db.select().from(clubs).where(eq(clubs.id, clubId));
  if (!club) return null;
  const ready = notificationReady(club);
  const hasKey = !!settings?.notificationKeyHash || (!!settings?.legacyIosEnabled && hasLegacyKey(clubId));
  return <article className="panel form-stack">
    <div><span className="eyebrow">Tài khoản nhận quỹ</span>
      <h2>{club.bankCode && accountNumber(club) ? club.bankName + " · •••• " + accountNumber(club).slice(-4) : "Chưa cấu hình"}</h2>
    </div>
    <BankSettingsForm version={club.updatedAt.toISOString() + "/" + (settings?.updatedAt.toISOString() ?? "")}
      activatedAt={settings?.receiptActivatedAt ? stamp(settings.receiptActivatedAt) : undefined}
      notificationReady={ready} notificationKey={hasKey} directKey={!!settings?.directKeyHash}
      directReady={directReady(club)} activeChannel={settings?.receiptChannel ?? "NOTIFICATION"}
      bankCode={club.bankCode ?? ""} readerLabel={club.bankCode ? bankReader(club.bankCode, club.bankBin).label : "Chưa chọn ngân hàng"} mode={settings?.mode ?? "OFF"} />
    {settings ? <BankRules initial={settings.exclusionRules} version={settings.updatedAt.toISOString()} />
      : <small>Quy tắc mặc định: loại HB LUONG THANG. Lưu chế độ để chỉnh sửa.</small>}
    {(settings?.receiptChannel === "DIRECT" ? directReady(club) : ready) && <BankPreview direct={settings?.receiptChannel === "DIRECT"} key={settings?.updatedAt.toISOString()} />}
    <SettingsSubgroup title="Lịch sử xử lý" icon="clock-rotate-left" badge={String(imports.length)}
      description={"Nhận gần nhất: " + (settings?.lastReceivedAt ? stamp(settings.lastReceivedAt) : "Chưa có")}>
      <p className="panel-note">Hiển thị tối đa 50 lượt gần nhất.</p>
      <div className="settings-list">{imports.map((row) => <div key={row.id}><span><strong>{bankImportStatusLabel(row.status, row.source)} · {row.name ?? "Không xác định thành viên"}</strong><small>{receiptLabel(row.source, row.bankCode)} · {row.reason}</small><small>Nhận: {stamp(row.receivedAt)} · Xử lý: {stamp(row.createdAt)}{row.transactionDate ? ` · Ngày nộp: ${row.transactionDate}` : ""}</small></span><b>{row.amount ? formatMoney(row.amount) : "—"}</b></div>)}{!imports.length && <p>Chưa có thông báo được xử lý.</p>}</div>
      <Link href={BANK_HISTORY_PATH} className="button secondary"><Icon name="clock-rotate-left" /> Xem toàn bộ lịch sử</Link>
    </SettingsSubgroup>
  </article>;
}
