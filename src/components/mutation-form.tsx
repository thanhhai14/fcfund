"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { confirmAction, showNotice, showToast } from "./ui-feedback";
import { ClientImageError, optimizeAvatarFile } from "@/lib/client-image";

type Result = { ok: boolean; message: string };

export function MutationForm({
  action,
  children,
  className,
  closeDisclosureOnSuccess = false,
  messageMode = "inline",
  optimizeAvatar = false,
  confirmMessage,
  confirmLabel,
}: {
  action: (formData: FormData) => Promise<Result>;
  children: React.ReactNode;
  className?: string;
  closeDisclosureOnSuccess?: boolean;
  messageMode?: "inline" | "alert";
  optimizeAvatar?: boolean;
  confirmMessage?: string | ((data: FormData) => string);
  confirmLabel?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [state, formAction, pending] = useActionState(
    async (_state: Result | null, formData: FormData) => {
      if (optimizeAvatar) {
        const avatar = formData.get("avatar");
        if (avatar instanceof File && avatar.size > 0) {
          try {
            const optimized = await optimizeAvatarFile(avatar);
            formData.set("avatar", optimized);
          } catch (error) {
            return {
              ok: false,
              message: error instanceof ClientImageError
                ? error.message
                : "Không thể tối ưu ảnh trên thiết bị này.",
            };
          }
        }
      }

      return action(formData);
    },
    null,
  );

  useEffect(() => {
    if (!state) return;
    if (state.ok && closeDisclosureOnSuccess) {
      formRef.current?.closest("details")?.removeAttribute("open");
      showToast(state.message);
    } else if (messageMode === "alert") {
      void showNotice(state.message);
    }
  }, [closeDisclosureOnSuccess, messageMode, state]);

  return (
    <form ref={formRef} action={formAction} className={className}
      onSubmit={async event => {
        if (!confirmMessage || confirmed.current) return;
        event.preventDefault();
        const form = event.currentTarget;
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const message = typeof confirmMessage === "function" ? confirmMessage(new FormData(form)) : confirmMessage;
        if (pending || !await confirmAction(message, confirmLabel) || !form.isConnected) return;
        confirmed.current = true;
        try { form.requestSubmit(submitter); }
        finally { confirmed.current = false; }
      }}>
      {children}
      {messageMode === "inline" && (
        <div aria-live="polite">
          {state && <p className={`form-message ${state.ok ? "success" : "error"}`}>{state.message}</p>}
        </div>
      )}
      <input type="hidden" name="_pending" value={pending ? "1" : "0"} />
    </form>
  );
}

export function PendingButton({
  children,
  className = "button primary",
  disabled = false,
  pendingLabel,
  title,
  ariaLabel,
  name,
  value,
}: {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  pendingLabel?: React.ReactNode;
  title?: string;
  ariaLabel?: string;
  name?: string;
  value?: string;
}) {
  const { pending, data } = useFormStatus();
  const busy = pending && (!name || value === undefined || data.get(name) === value);

  return (
    <button
      className={`${className} submit-button`}
      type="submit"
      disabled={disabled || pending}
      aria-busy={busy}
      aria-label={ariaLabel}
      name={name}
      value={value}
      title={title}
    >
      {busy && <span className="button-spinner" aria-hidden="true" />}
      <span>{busy ? (pendingLabel ?? children) : children}</span>
    </button>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  disabled = false,
  pendingLabel,
}: {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  pendingLabel?: React.ReactNode;
}) {
  return (
    <PendingButton
      className={`button ${variant}`}
      disabled={disabled}
      pendingLabel={pendingLabel}
    >
      {children}
    </PendingButton>
  );
}
