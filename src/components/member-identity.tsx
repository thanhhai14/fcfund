import { initials } from "@/lib/format";
import { AvatarPreview } from "./avatar-preview";

export function memberAvatarSrc(memberId: string, version?: string | number | Date | null) {
  const value = version instanceof Date ? version.getTime() : version;
  return `/api/member-assets/${memberId}/avatar${value ? `?v=${encodeURIComponent(String(value))}` : ""}`;
}

export function userAvatarSrc(userId: string, version?: string | number | Date | null) {
  const value = version instanceof Date ? version.getTime() : version;
  return `/api/user-assets/${userId}/avatar${value ? `?v=${encodeURIComponent(String(value))}` : ""}`;
}

export function MemberAvatar({ size = 96, eager = false, memberId, userId, name, avatarVersion, avatarUrl, className = "", preview = false }: { size?: 96 | 256; eager?: boolean; memberId?: string | null; userId?: string | null; name: string; avatarVersion?: string | number | Date | null; avatarUrl?: string | null; className?: string; preview?: boolean }) {
  const avatarSrc = avatarUrl ?? (userId ? userAvatarSrc(userId, avatarVersion) : memberId ? memberAvatarSrc(memberId, avatarVersion) : null);
  const thumb = avatarSrc?.startsWith("/api/") ? avatarSrc + (avatarSrc.includes("?") ? "&" : "?") + "size=" + size : avatarSrc;
  // eslint-disable-next-line @next/next/no-img-element
  const avatar = avatarSrc && (avatarUrl || avatarVersion) ? <img src={thumb ?? undefined} loading={eager ? "eager" : "lazy"} decoding="async" alt={`Avatar ${name}`} width="96" height="96" /> : null;
  return <span className={`member-identity-avatar ${className}`}>
    {preview && avatar && avatarSrc ? <AvatarPreview src={avatarSrc} name={name}>{avatar}</AvatarPreview> : avatar ?? initials(name)}
  </span>;
}

export function MemberIdentity({ memberId, userId, name, avatarVersion, avatarUrl, secondary, nameBadge, preview, compact = false }: { memberId?: string | null; userId?: string | null; name: string; avatarVersion?: string | number | Date | null; avatarUrl?: string | null; secondary?: React.ReactNode; nameBadge?: React.ReactNode; preview?: boolean; compact?: boolean }) {
  return <span className={`member-identity ${compact ? "compact" : ""}`}>
    <MemberAvatar preview={preview} memberId={memberId} userId={userId} name={name} avatarVersion={avatarVersion} avatarUrl={avatarUrl} />
    <span>{nameBadge ? <span className="member-name-badged"><strong title={name}>{name}</strong>{nameBadge}</span> : <strong>{name}</strong>}{secondary && <small>{secondary}</small>}</span>
  </span>;
}
