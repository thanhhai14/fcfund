import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@/components/icon";

export function SettingsSubgroup({ title, description, icon, badge, positive, children, name, onToggle }: {
  title: ReactNode;
  description?: ReactNode;
  icon: ReactNode;
  name?: string;
  onToggle?: ComponentProps<"details">["onToggle"];
  badge?: string;
  positive?: boolean;
  children: ReactNode;
}) {
  return <details className="settings-subgroup settings-subgroup-inset" name={name} onToggle={onToggle}>
    <summary>
      {typeof icon === "string" ? <Icon name={icon} /> : icon}
      <span className="settings-subgroup-copy">
        <strong>{title}</strong>
        {description && <small>{description}</small>}
      </span>
      {badge && <span className={positive ? "subgroup-badge positive" : "subgroup-badge"}>{badge}</span>}
      <span className="settings-group-chevron" aria-hidden="true" />
    </summary>
    <div className="settings-subgroup-content">{children}</div>
  </details>;
}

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
