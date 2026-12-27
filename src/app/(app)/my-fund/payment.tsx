"use client";

import { useState, useTransition } from "react";
import { MoneyInput } from "@/components/money-input";
import { Icon } from "@/components/icon";
import { formatMoney } from "@/lib/format";
import { prepareFundQr } from "./actions";

export function FundPayment({ debt, demo }: { debt: number; demo: boolean }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof prepareFundQr>>>();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return <form className="personal-payment" onSubmit={event => {
    event.preventDefault();
    const amount = String(new FormData(event.currentTarget).get("amount") ?? "");
    setFailed(false);
    setResult(undefined);
    start(async () => {
      try { setResult(await prepareFundQr(amount, debt)); }
      catch { setResult({ error: "Không thể tạo QR. Hãy kiểm tra kết nối rồi thử lại." }); }
    });
  }}>
    <fieldset disabled={pending}>
      <label>Số tiền muốn đóng (₫)
        <MoneyInput name="amount" defaultValue={debt} max={debt} onAmountChange={() => setResult(undefined)} />
      </label>
      <button type="submit" className="button primary">{pending ? "Đang kiểm tra…" : demo ? "Mô phỏng QR" : "Tạo mã QR"}</button>
    </fieldset>
    <small>{demo ? "UAT · Chỉ mô phỏng, không chuyển tiền." : "Có thể đóng một phần hoặc toàn bộ. Tạo QR chưa ghi nhận tiền vào quỹ."}</small>
    {result && ("error" in result ? <p className="form-message error" role="alert">{result.error}</p> :
      <div className="personal-transfer" aria-live="polite">
        <strong>{formatMoney(result.amount)}</strong>
        {result.demo ? <p><Icon name="info" /> Thông tin thử nghiệm · Không dùng để chuyển khoản</p> : <>
          {failed ? <p role="alert">Không tải được QR. Hãy kiểm tra thông tin bên dưới trước khi chuyển khoản.</p> :
            /* eslint-disable-next-line @next/next/no-img-element -- VietQR is generated only after the member requests it. */
            <img className="debt-reminder-qr" src={result.url} referrerPolicy="no-referrer" alt="Mã QR chuyển khoản vào quỹ đội" onError={() => setFailed(true)} />}
          <p>{result.bank} · {result.bankAccountNumber}</p><strong>{result.bankAccountHolder}</strong>
        </>}
        <span>Nội dung chuyển khoản</span><code>{result.transferContent}</code>
        <small>Giữ nguyên nội dung để nhận diện đúng thành viên.</small>
      </div>)}
  </form>;
}
