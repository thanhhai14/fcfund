"use client";

import { useFormStatus } from "react-dom";

export function ConfirmSubmitButton({
  children,
  message,
  className = "button danger small",
  pendingLabel = "Đang xử lý…",
  ariaLabel,
}: {
  children: React.ReactNode;
  message: string;
  className?: string;
  pendingLabel?: React.ReactNode;
  ariaLabel?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`${className} submit-button`}
      disabled={pending}
      aria-busy={pending}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {pending && <span className="button-spinner" aria-hidden="true" />}
      <span>{pending ? pendingLabel : children}</span>
    </button>
  );
}
