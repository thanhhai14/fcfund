"use client";

import { useFormStatus } from "react-dom";

export function InboxSubmit({ className, children, disabled, label }: {
  className: string; children: React.ReactNode; disabled?: boolean; label?: string;
}) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} title={label} aria-label={label}
    disabled={disabled || pending} aria-busy={pending}>
    {children}
    {pending && <span className="inbox-working" role="status"><span className="button-spinner" />
      <span className="sr-only">Đang xử lý…</span></span>}
  </button>;
}
