import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { acbEmailImports, acbEmailSettings, members, clubs } from "@/db/schema";
import { directReady } from "@/lib/banking/direct";
import { hasLegacyKey } from "@/lib/banking/keys";
import { bankReader, notificationReady, accountNumber } from "@/lib/banking/registry";
import { BankSettingsForm } from "./bank-settings-form";
import { BankPreview, BankRules } from "./bank-rules";
import { formatMoney } from "@/lib/format";
import { ACB_HISTORY_PATH, acbImportStatusLabel } from "@/lib/acb-import-history";

export async function BankSettings({ clubId }: { clubId: string }) {
  const [settings] = await db.select().from(acbEmailSettings).where(eq(acbEmailSettings.clubId, clubId)).limit(1);
  const imports = await db.select({ id: acbEmailImports.id, source: acbEmailImports.source, bankCode: acbEmailImports.bankCode, status: acbEmailImports.status, reason: acbEmailImports.reason, amount: acbEmailImports.amount, name: members.fullName, createdAt: acbEmailImports.createdAt, receivedAt: acbEmailImports.receivedAt, transactionDate: acbEmailImports.transactionDate })
    .from(acbEmailImports).leftJoin(members, eq(acbEmailImports.memberId, members.id)).where(eq(acbEmailImports.clubId, clubId)).orderBy(desc(acbEmailImports.createdAt)).limit(50);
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
      notificationReady={ready} notificationKey={hasKey} directKey={!!settings?.directKeyHash}
      directReady={directReady(club)} activeChannel={settings?.receiptChannel ?? "NOTIFICATION"}
      bankCode={club.bankCode ?? ""} readerLabel={club.bankCode ? bankReader(club.bankCode, club.bankBin).label : "Chưa chọn ngân hàng"} mode={settings?.mode ?? "OFF"} />
    <small>{settings?.iosActivatedAt && <>Bật chính thức: {stamp(settings.iosActivatedAt)} · </>}Nhận gần nhất: {settings?.lastReceivedAt ? stamp(settings.lastReceivedAt) : "Chưa có"}</small>
    {settings ? <BankRules key={settings.updatedAt.toISOString()} initial={settings.exclusionRules} version={settings.updatedAt.toISOString()} />
      : <small>Quy tắc mặc định: loại HB LUONG THANG. Lưu chế độ để chỉnh sửa.</small>}
    {(settings?.receiptChannel === "DIRECT" ? directReady(club) : ready) && <BankPreview direct={settings?.receiptChannel === "DIRECT"} key={settings?.updatedAt.toISOString()} />}
    <Link href={ACB_HISTORY_PATH} className="button secondary">Xem lịch sử nhận tiền</Link>
    <details><summary>Lịch sử xử lý (50 lượt gần nhất)</summary><div className="settings-list">{imports.map((row) => <div key={row.id}><span><strong>{acbImportStatusLabel(row.status, row.source)} · {row.name ?? "Không xác định thành viên"}</strong><small>{row.source === "BANK_API" ? row.bankCode + " · API trực tiếp" : row.source === "ACB_IOS" ? "ACB · iOS" : "ACB · Email"} · {row.reason}</small><small>Nhận: {stamp(row.receivedAt)} · Xử lý: {stamp(row.createdAt)}{row.transactionDate ? ` · Ngày nộp: ${row.transactionDate}` : ""}</small></span><b>{row.amount ? formatMoney(row.amount) : "—"}</b></div>)}{!imports.length && <p>Chưa có thông báo được xử lý.</p>}</div></details>
  </article>;
}
