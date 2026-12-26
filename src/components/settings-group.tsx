import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@/components/icon";

export function SettingsGroup({
  title,
  description,
  icon,
  children,
  open = false,
  onToggle,
}: {
  title: string;
  description: string;
  icon: string;
  children: ReactNode;
  open?: boolean;
  onToggle?: ComponentProps<"details">["onToggle"];
}) {
  return (
    <details className="settings-group" open={open} onToggle={onToggle}>
      <summary className="settings-group-summary">
        <span className="settings-group-icon"><Icon name={icon} /></span>
        <span className="settings-group-copy"><strong>{title}</strong><small>{description}</small></span>
        <span className="settings-group-chevron" aria-hidden="true" />
      </summary>
      <div className="settings-group-content">{children}</div>
    </details>
  );
}
