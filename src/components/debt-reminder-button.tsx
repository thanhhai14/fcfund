"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { prepareDebtReminder, prepareDebtSlip, sendDebtReminder } from "@/app/(app)/notifications/actions";
import { formatMoney } from "@/lib/format";
import { renderDebtSlip } from "@/lib/debt-slip-image";
import { confirmAction, showNotice } from "./ui-feedback";
import { MemberIdentity } from "./member-identity";
import { MoneyInput } from "./money-input";
import { Icon } from "./icon";

type Props = {
  projectedDebt?: number;
  memberId: string; name: string; avatar: number | null; balance: number;
  period?: { fromMonth: string; toMonth: string; current: boolean }; cooldown?: string | null;
  demo: boolean; paymentReady: boolean;
};

type Preview = { data: NonNullable<Awaited<ReturnType<typeof prepareDebtSlip>>["slip"]>; file: File; url: string };

function Actions({ projectedDebt, memberId, name, avatar, balance, period, demo, paymentReady, cooldown, close, notify }:
  Props & { close: () => void; notify: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const debt = Math.max(0, -balance);
  const suggested = projectedDebt ?? debt;
  const [editing, setEditing] = useState(!period);
  const [pending, start] = useTransition();
  const shareReady = useRef<{ file: File; until: number } | null>(null);
  const [preview, setPreview] = useState<Preview>();
  const [notice, setNotice] = useState("");
  const router = useRouter();
  useEffect(() => {
    const node = modal.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  function generate(value: string) {
    setNotice("");
    setPreview(undefined);
    start(async () => {
      try {
        const result = await prepareDebtSlip(memberId, value, balance);
        if (!result.slip) {
          setNotice(result.error);
          router.refresh();
          return;
        }
        const file = await renderDebtSlip(result.slip, result.qr, avatar);
        if (modal.current) setPreview({ data: result.slip, file, url: URL.createObjectURL(file) });
      } catch { setNotice("Không tạo được phiếu. Hãy kiểm tra kết nối và thử lại."); }
    });
  }

  const previewDebt = useEffectEvent(() => generate(String(suggested)));
  useEffect(() => {
    if (!editing || !suggested) return;
    const timer = setTimeout(previewDebt, 0);
    return () => clearTimeout(timer);
  }, [editing, suggested]);

  function exportSlip(share: boolean) {
    if (!preview || pending) return;
    setNotice("");
    // Some browsers lose user activation while waiting for the balance check.
    const verified = share && shareReady.current?.file === preview.file && shareReady.current.until > Date.now();
    shareReady.current = null;
    start(async () => {
      try {
        const { file, data } = preview;
        if (!verified) {
          const latest = await prepareDebtSlip(memberId, String(data.amount), balance, true);
          if (!modal.current) return;
          if (!latest.slip || latest.slip.revision !== data.revision || latest.slip.memberName !== data.memberName ||
            latest.slip.transferContent !== data.transferContent || latest.slip.demo !== data.demo) {
            setPreview(undefined);
            setNotice(latest.error ?? "Thông tin nhận tiền đã thay đổi. Hãy tạo lại phiếu.");
            router.refresh();
            return;
          }
        }
        if (share && navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          if (!verified && navigator.userActivation && !navigator.userActivation.isActive) {
            shareReady.current = { file, until: Date.now() + 5000 };
            setNotice("Đã kiểm tra số dư. Nhấn Chia sẻ QR lần nữa để gửi phiếu.");
            return;
          }
          try {
            await navigator.share({ files: [file], title: "Phiếu đóng quỹ · " + name });
          } catch (error) {
            if (!verified && error instanceof DOMException && error.name === "NotAllowedError") {
              shareReady.current = { file, until: Date.now() + 5000 };
              setNotice("Nhấn Chia sẻ QR lần nữa hoặc chọn Tải ảnh.");
              return;
            }
            throw error;
          }
        } else {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(file);
          a.download = file.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          if (share) setNotice("Thiết bị không hỗ trợ chia sẻ tệp. Đã chuyển sang tải ảnh.");
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError"))
          setNotice("Không thể hoàn tất. Kiểm tra kết nối hoặc chọn Tải ảnh.");
      }
    });
  }
  const blocked = !period?.current ? "Chọn kỳ kết thúc trong tháng hiện tại" :
    !debt ? "Thành viên hiện không nợ" :
    !paymentReady ? "Chưa cấu hình ngân hàng nhận tiền" : cooldown ? "Nhắc lại sau " + cooldown : "";
  return <dialog className="fund-actions" ref={modal} aria-label={editing ? "Phiếu đóng quỹ" : "Thao tác đóng quỹ"}
    onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div>
      <header>
        <MemberIdentity name={name} memberId={memberId} avatarVersion={avatar}
          secondary={"Số dư hiện tại: " + (balance > 0 ? "+" : "") + formatMoney(balance)} />
        <button type="button" className="ui-dismiss" aria-label="Đóng" onClick={close}>×</button>
      </header>
      {!editing ? <div className="fund-options">
        <button type="button" disabled={!!blocked} onClick={notify}>
          <Icon name="bell" /><span>Gửi thông báo đóng quỹ<small>{blocked || "Lưu vào Hộp thư và gửi Push nếu đã bật"}</small></span>›
        </button>
        <button type="button" onClick={() => setEditing(true)}>
          <Icon name="qr" /><span>Mã QR chuyển khoản<small>{demo ? "UAT · Mô phỏng phiếu đóng quỹ" : "Tạo phiếu, tải ảnh hoặc chia sẻ"}</small></span>›
        </button>
      </div> : <div className="fund-slip">
        {projectedDebt !== undefined && <p className="balance-estimate-note">Còn thiếu dự kiến theo bộ lọc báo cáo: {formatMoney(projectedDebt)}. Tạo QR không ghi sổ.</p>}
        <form onSubmit={e => { e.preventDefault(); generate(String(new FormData(e.currentTarget).get("amount") ?? "")); }}>
          <fieldset disabled={pending}>
            <label>Số tiền đóng (₫)
              <MoneyInput name="amount" defaultValue={suggested || null} onAmountChange={() => { setPreview(undefined); setNotice(""); }} />
            </label>
            <button className="button secondary" type="submit" disabled={!!preview}>Tạo phiếu</button>
          </fieldset>
        </form>
        {pending && <p role="status">Đang kiểm tra số dư…</p>}
        {notice && <p role="status">{notice}</p>}
        {preview && <>
          {/* eslint-disable-next-line @next/next/no-img-element -- locally rendered PNG */}
          <img src={preview.url} alt={"Phiếu đóng quỹ " + name + " · " + formatMoney(preview.data.amount)} />
          <button type="button" className="fund-copy" disabled={pending || demo} onClick={async () => {
            try { await navigator.clipboard.writeText(preview.data.transferContent); setNotice("Đã sao chép nội dung chuyển khoản."); }
            catch { setNotice("Hãy chọn và sao chép nội dung bên dưới."); }
          }}><Icon name="copy" /> {preview.data.transferContent}</button>
          <footer>
            <button type="button" className="button secondary" disabled={pending} onClick={() => exportSlip(false)}>Tải ảnh</button>
            <button type="button" className="button primary" disabled={pending} onClick={() => exportSlip(true)}><Icon name="share" /> Chia sẻ QR</button>
          </footer>
        </>}
      </div>}
    </div>
  </dialog>;
}

export function DebtReminderButton(props: Props) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { memberId, period, name } = props;
  const blocked = !props.paymentReady && !props.demo ? "Cần cấu hình ngân hàng nhận tiền" : "";
  function notify() {
    if (!period) return;
    const { fromMonth, toMonth } = period;
    setOpen(false);
    start(async () => {
      const prepared = await prepareDebtReminder(memberId, fromMonth, toMonth);
      if (!prepared.ok) { await showNotice(prepared.message); return; }
      if (!await confirmAction(`Nhắc ${prepared.memberName} đóng quỹ?\nSố nợ mới nhất: ${formatMoney(prepared.debt ?? 0)}.\nThông báo sẽ được lưu trong Hộp thư.`)) return;
      const sent = await sendDebtReminder(memberId, fromMonth, toMonth);
      await showNotice(sent.message);
      router.refresh();
    });
  }
  return <>
    {period ? <span className="debt-reminder-control">
      <button type="button" className="fund-more" disabled={!!blocked || pending} title={blocked || "Thao tác đóng quỹ"}
        aria-label={"Thao tác đóng quỹ · " + name} aria-haspopup="dialog" onClick={() => setOpen(true)}>•••</button>
    </span> : <button type="button" className="button primary member-qr" disabled={!!blocked}
      aria-label={"Tạo QR · " + name} title={blocked || "Tạo QR đóng quỹ"} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Icon name="qr" /><span>Tạo QR</span>
    </button>}
    {open && !blocked && createPortal(<Actions {...props} close={() => setOpen(false)} notify={notify} />, document.body)}
  </>;
}
