"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icon";
import { APP_NAME } from "@/lib/constants";
import { MemberAvatar } from "./member-identity";
import { NavigationFeedback } from "./navigation-feedback";
import { PendingButton } from "./mutation-form";
import { PushNotificationPrompt } from "./push-notification-prompt";
import { PwaInstallPrompt } from "./pwa-install-prompt";

const navItems = [
  { href: "/dashboard", label: "Tổng quan", icon: "house" },
  { href: "/my-fund", label: "Quỹ của tôi", icon: "wallet" },
  { href: "/matches", label: "Trận đấu", icon: "futbol" },
  { href: "/tournaments", label: "Giải đấu", icon: "trophy" },
  { href: "/reports", label: "Báo cáo", icon: "chart" },
  { href: "/members", label: "Thành viên", icon: "users" },
  { href: "/charges", label: "Khoản phải thu", icon: "coins" },
  { href: "/transactions", label: "Thu & chi", icon: "transactions" },
  { href: "/notifications", label: "Hộp thư", icon: "bell" },
  { href: "/settings", label: "Cài đặt", icon: "settings" },
];

const mobileLabels: Record<string, string> = {
  "/matches": "Trận", "/charges": "Khoản thu",
};

function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  children,
  clubName,
  logoUrl,
  userName,
  userId,
  userMemberId,
  userAvatarVersion,
  roleLabel,
  unreadNotifications,
  pushPublicKey,
  allowedRoutes,
  role,
  logoutAction,
}: {
  children: React.ReactNode;
  clubName: string;
  logoUrl?: string | null;
  userName: string;
  userId: string;
  userMemberId?: string | null;
  userAvatarVersion?: Date | string | number | null;
  roleLabel: string;
  unreadNotifications: number;
  pushPublicKey: string | null;
  allowedRoutes: string[];
  role: string;
  logoutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const items = navItems.filter(item => allowedRoutes.includes(item.href));
  const priority = role === "TREASURER" ? ["/dashboard", "/transactions", "/reports"]
    : role === "ORGANIZER" ? ["/dashboard", "/matches", "/tournaments"]
    : ["/dashboard", "/matches", "/reports"];
  const visibleMobileNavItems = [...priority, "/notifications"].flatMap(href =>
    items.filter(item => item.href === href));

  useEffect(() => {
    if (!open) return;
    const drawer = sidebar.current;
    const opener = more.current;
    const desktop = window.matchMedia("(min-width: 1025px)");
    function close() { setOpen(false); }
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") close();
      if (event.key !== "Tab" || !drawer) return;
      const links = drawer.querySelectorAll<HTMLElement>("a[href],button:not(:disabled)");
      const first = links[0], last = links[links.length - 1];
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    drawer?.querySelector<HTMLElement>(".sidebar-nav a.active, .sidebar-nav a")?.focus();
    document.addEventListener("keydown", keyboard);
    desktop.addEventListener("change", close);
    return () => {
      document.removeEventListener("keydown", keyboard);
      desktop.removeEventListener("change", close);
      if (!desktop.matches) opener?.focus({ preventScroll: true });
    };
  }, [open]);
  const mobilePrimaryActive = visibleMobileNavItems.some((item) => isActivePath(pathname, item.href));

  return (
    <div className={`app-shell${isActivePath(pathname, "/notifications") ? " notifications-screen" : ""}`}>
      <Suspense fallback={null}>
        <NavigationFeedback />
      </Suspense>
      <aside ref={sidebar} id="main-drawer" role={open ? "dialog" : undefined}
        aria-modal={open || undefined} aria-label="Menu chính" className={`sidebar ${open ? "open" : ""}`}>
        <button className="drawer-close" type="button" aria-label="Đóng menu" onClick={() => setOpen(false)}>×</button>
        <Link href={items[0]?.href ?? "/settings"} className="sidebar-brand" onClick={() => setOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl || "/trai-lang-logo.jpg"}
            alt={`Logo ${clubName}`}
            className="club-logo"
          />
          <span><strong>{clubName}</strong><small>Powered by {APP_NAME}</small></span>
        </Link>
        <nav className="sidebar-nav">
          {items.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                href={item.href}
                key={item.href}
                className={active ? "active" : ""}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                <Icon name={item.icon} /><span>{item.label}</span>{item.href === "/notifications" && unreadNotifications > 0 && <b className="notification-badge">{unreadNotifications > 99 ? "99+" : unreadNotifications}</b>}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-user">
          {userMemberId ? <Link href={`/members/${userMemberId}`} className="sidebar-profile-link" onClick={() => setOpen(false)} title="Mở hồ sơ cá nhân">
            <MemberAvatar memberId={userMemberId} userId={userId} name={userName} avatarVersion={userAvatarVersion} className="shell-avatar" />
            <span><strong>{userName}</strong><small>{roleLabel}</small></span>
          </Link> : <>
            <MemberAvatar memberId={null} userId={userId} name={userName} avatarVersion={userAvatarVersion} className="shell-avatar" />
            <span><strong>{userName}</strong><small>{roleLabel}</small></span>
          </>}
          <PwaInstallPrompt key={userId} userId={userId} closeSidebar={() => setOpen(false)} />
          <form action={logoutAction}>
            <PendingButton className="" title="Đăng xuất" ariaLabel="Đăng xuất" pendingLabel="…"><Icon name="logout" /></PendingButton>
          </form>
        </div>
      </aside>
      <button
        className={`sidebar-backdrop ${open ? "show" : ""}`}
        onClick={() => setOpen(false)}
        tabIndex={-1} aria-hidden="true"
      />
      <main className="app-main" inert={open}>
        {children}
      </main>

      <PushNotificationPrompt publicKey={pushPublicKey} />

      <nav inert={open} className="mobile-bottom-nav" aria-label="Điều hướng chính trên điện thoại">
        {visibleMobileNavItems.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <Link
              href={item.href}
              key={item.href}
              className={active && !open ? "active" : ""}
              aria-current={active && !open ? "page" : undefined}
              aria-label={item.href === "/notifications" ? `Hộp thư, ${unreadNotifications} thông báo chưa đọc` : undefined}
              onClick={() => setOpen(false)}
            >
              <Icon name={item.icon} />
              <span>{mobileLabels[item.href] ?? item.label}</span>
              {item.href === "/notifications" && unreadNotifications > 0 && <b className="mobile-notification-badge">{unreadNotifications > 99 ? "99+" : unreadNotifications}</b>}
            </Link>
          );
        })}
        <button
          type="button"
          className={open || !mobilePrimaryActive ? "active" : ""}
          onClick={() => setOpen(true)}
          ref={more} aria-controls="main-drawer"
          aria-label="Mở thêm chức năng"
          aria-expanded={open}
        >
          <Icon name="menu" />
          <span>Thêm</span>
        </button>
      </nav>
    </div>
  );
}
