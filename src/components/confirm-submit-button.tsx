"use client";

import { useFormStatus } from "react-dom";
import { confirmAction } from "./ui-feedback";

export function ConfirmSubmitButton({
  children,
  message,
  confirmLabel,
  className = "button danger small",
  pendingLabel = "Đang xử lý…",
  ariaLabel,
}: {
  children: React.ReactNode;
  message: string;
  confirmLabel?: string;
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
      onClick={async event => {
        event.preventDefault();
        const button = event.currentTarget;
        if (!button.form?.reportValidity()) return;
        if (await confirmAction(message, confirmLabel) && button.isConnected && !button.disabled)
          button.form?.requestSubmit(button);
      }}
    >
      {pending && <span className="button-spinner" aria-hidden="true" />}
      <span>{pending ? pendingLabel : children}</span>
    </button>
  );
}
