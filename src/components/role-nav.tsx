"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Boxes,
  CalendarDays,
  CircleUser,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Hammer,
  Home,
  Inbox,
  Package,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  User,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AppRole } from "@/features/rbac/types";
import { can } from "@/features/rbac/access";
import { majorModulesForRole, navItemActive, activeMajorForPath, type NavLink } from "@/features/rbac/portal-nav";

/** Sidebar icon per destination. Unknown links fall back to a plain dot. */
const NAV_ICONS: Record<string, LucideIcon> = {
  "/": Home,
  "/leads": Inbox,
  "/pipeline": ClipboardList,
  "/pipeline?status=draft": FileText,
  "/clients": Users,
  "/availability": CalendarDays,
  "/logistics": Truck,
  "/catalog": Package,
  "/kits": Boxes,
  "/workshop": ClipboardCheck,
  "/workshop/repairs": Wrench,
  "/maintenance": Hammer,
  "/billing": ReceiptText,
  "/users": User,
  "/roles": ShieldCheck,
  "/parameters": SlidersHorizontal,
  "/profile": CircleUser,
};

/** Every signed-in desk user has their own profile page. */
export const PROFILE_LINK: NavLink = { href: "/profile", label: "My profile", title: "Your account" };

function visibleLinks(links: NavLink[], privileges: string[]): NavLink[] {
  return links.filter((link) => !link.accessKey || can(privileges, link.accessKey));
}

function NavBadge({ count, active, variant }: { count: number; active: boolean; variant: "side" | "bottom" }) {
  if (count <= 0) return null;
  const label = count > 99 ? "99+" : String(count);
  return (
    <span
      className={cn(
        "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 font-semibold tabular-nums",
        variant === "side" ? "h-5 text-[11px]" : "mt-0.5 h-4 min-w-4 px-1 text-[9px]",
        active ? "bg-brand-ink text-brand" : variant === "side" ? "bg-brand text-brand-ink" : "bg-brand-ink text-brand",
      )}
    >
      {label}
    </span>
  );
}

function NavItem({
  link,
  active,
  variant,
  badge,
}: {
  link: NavLink;
  active: boolean;
  variant: "side" | "bottom";
  badge?: number;
}) {
  const Icon = NAV_ICONS[link.href];
  if (variant === "bottom") {
    return (
      <Link
        href={link.href}
        prefetch
        title={link.title ?? link.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors",
          active ? "bg-brand text-brand-ink" : "text-zinc-600 hover:bg-zinc-100",
        )}
      >
        {Icon ? <Icon aria-hidden className="size-[18px]" /> : null}
        <span>{link.label}</span>
        <NavBadge count={badge ?? 0} active={active} variant="bottom" />
      </Link>
    );
  }
  return (
    <Link
      href={link.href}
      prefetch
      title={link.title ?? link.label}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] whitespace-nowrap transition-colors",
        active ? "bg-brand font-semibold text-brand-ink" : "font-medium text-zinc-300 hover:bg-white/10 hover:text-white",
      )}
    >
      {Icon ? (
        <Icon aria-hidden className={cn("size-[18px] shrink-0", active ? "text-brand-ink" : "text-zinc-400")} />
      ) : (
        <span aria-hidden className="size-[18px] shrink-0" />
      )}
      <span className="flex-1">{link.label}</span>
      <NavBadge count={badge ?? 0} active={active} variant="side" />
    </Link>
  );
}

export function RoleNav({
  role,
  privileges = [],
  variant = "side",
  badges,
}: {
  role: AppRole;
  privileges?: string[];
  variant?: "side" | "bottom";
  badges?: Record<string, number>;
}) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const majors = majorModulesForRole(role)
    .map((m) => ({ ...m, minors: visibleLinks(m.minors, privileges) }))
    .filter((m) => m.minors.length > 0);
  const activeMajor = activeMajorForPath(majors, pathname);
  const showOpsHome = role === "super_admin" && majors.length > 1;
  const home: NavLink = { href: "/", label: "Home", title: "Command center" };

  if (variant === "bottom") {
    const bottomLinks: NavLink[] = [
      ...(showOpsHome ? [home] : []),
      ...(activeMajor?.minors ?? majors[0]?.minors ?? []),
    ];
    if (bottomLinks.length === 0) return null;
    return (
      <nav aria-label="Screens" className="flex w-full items-stretch gap-0.5">
        {bottomLinks.map((link) => (
          <NavItem
            key={link.href}
            link={link}
            variant="bottom"
            active={link.href === "/" ? pathname === "/" : navItemActive(pathname, link.href, role, search)}
            badge={badges?.[link.href]}
          />
        ))}
      </nav>
    );
  }

  // Every section stays open: the whole menu is visible at a glance, grouped under small labels.
  return (
    <nav aria-label="Modules" className="flex flex-col gap-5">
      {showOpsHome ? (
        <NavItem link={home} variant="side" active={pathname === "/"} badge={badges?.["/"]} />
      ) : null}
      {majors.map((m) => (
        <div key={m.id} className="grid gap-0.5">
          <p className="mb-1 px-3 text-xs font-semibold tracking-[0.08em] text-zinc-500 uppercase">{m.label}</p>
          {m.minors.map((link) => (
            <NavItem
              key={link.href}
              link={link}
              variant="side"
              active={navItemActive(pathname, link.href, role, search)}
              badge={badges?.[link.href]}
            />
          ))}
        </div>
      ))}
      <div className="grid gap-0.5">
        <p className="mb-1 px-3 text-xs font-semibold tracking-[0.08em] text-zinc-500 uppercase">Account</p>
        <NavItem link={PROFILE_LINK} variant="side" active={pathname === PROFILE_LINK.href} />
      </div>
    </nav>
  );
}
