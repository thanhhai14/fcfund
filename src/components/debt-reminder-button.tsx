"use client";
import { confirmAction, showNotice } from "@/components/ui-feedback";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { prepareDebtReminder, sendDebtReminder } from "@/app/(app)/notifications/actions";
import { formatMoney } from "@/lib/format";
import { Icon } from "./icon";

export function DebtReminderButton({ memberId, fromMonth, toMonth, enabled, reason }: { memberId: string; fromMonth: string; toMonth: string; enabled: boolean; reason?: string }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <span className="debt-reminder-control"><button type="button" className="debt-reminder-bell" title={reason || "Nhắc đóng quỹ"} aria-label="Nhắc đóng quỹ" disabled={!enabled || pending} onClick={() => startTransition(async () => {
    const prepared = await prepareDebtReminder(memberId, fromMonth, toMonth);
    if (!prepared.ok) { await showNotice(prepared.message); return; }
    if (!await confirmAction(`Nhắc ${prepared.memberName} đóng quỹ?\nSố nợ mới nhất: ${formatMoney(prepared.debt ?? 0)}.\nThông báo sẽ được lưu trong Hộp thư.`)) return;
    const sent = await sendDebtReminder(memberId, fromMonth, toMonth);
    await showNotice(sent.message);
    router.refresh();
  })}><Icon name="bell" /></button></span>;
}
