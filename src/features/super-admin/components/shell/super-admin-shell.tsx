"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  CircleUser,
  KeyRound,
  LayoutGrid,
  LogOut,
  Mail,
  Search,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { CountBubble } from "@/features/super-admin/components/common/badges";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { COPY } from "@/features/super-admin/constants/copy";
import { NAV_ITEMS, QUERY, SA_ROUTES, SIGN_OUT_HREF, type NavItem } from "@/features/super-admin/constants/routes";
import { cn } from "@/lib/utils";
import { superAdminApi } from "@/features/super-admin/api";
import { useDataVersion } from "@/lib/data/refresh";

export type NavBadges = Partial<Record<NonNullable<NavItem["badgeKey"]>, number>>;

const NAV_ICONS: Record<string, LucideIcon> = {
  [SA_ROUTES.dashboard]: LayoutGrid,
  [SA_ROUTES.organizations]: Building2,
  [SA_ROUTES.privileges]: KeyRound,
  [SA_ROUTES.parameters]: SlidersHorizontal,
  [SA_ROUTES.notifications]: Mail,
  [SA_ROUTES.profile]: CircleUser,
};

const NAV_GROUPS = (["platform", "account"] as const).map((group) => ({
  group,
  label: COPY.shell.groups[group],
  items: NAV_ITEMS.filter((i) => i.group === group),
}));

const isActive = (pathname: string, href: string) =>
  href === SA_ROUTES.dashboard ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

function HeaderFind() {
  const router = useRouter();
  return (
    <form
      role="search"
      className="relative min-w-0 flex-1 md:max-w-[380px]"
      onSubmit={(e) => {
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        router.push(q ? `${SA_ROUTES.organizations}?${QUERY.search}=${encodeURIComponent(q)}` : SA_ROUTES.organizations);
      }}
    >
      <label htmlFor="sa_find" className="sr-only">
        {COPY.shell.findLabel}
      </label>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500" />
      <input
        id="sa_find"
        name="q"
        type="search"
        autoComplete="off"
        placeholder={COPY.shell.findPlaceholder}
        className="h-10 w-full rounded-lg border border-zinc-200 bg-zinc-100 pr-3 pl-9 text-sm text-brand-ink outline-none placeholder:text-zinc-500 focus-visible:border-zinc-400 focus-visible:bg-white"
      />
    </form>
  );
}

/** Sidebar counts (e.g. missing parameters), loaded from the API in the browser and refreshed after saves. */
function useNavBadges(): NavBadges {
  const version = useDataVersion();
  const [badges, setBadges] = useState<NavBadges>({});
  useEffect(() => {
    let cancelled = false;
    superAdminApi
      .getNavBadges()
      .then((b) => {
        if (!cancelled) setBadges(b);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [version]);
  return badges;
}

export function SuperAdminShell({ userName, children }: { userName: string; children: ReactNode }) {
  const pathname = usePathname();
  const badges = useNavBadges();
  const badge = (item: NavItem) => (item.badgeKey ? (badges[item.badgeKey] ?? 0) : 0);

  return (
    <div className="min-h-screen bg-[#f4f4f5] text-foreground md:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-brand-ink px-3.5 pt-5 pb-4 text-zinc-50 md:flex">
        <Link href={SA_ROUTES.dashboard} prefetch className="mb-7 shrink-0 px-1" title={COPY.shell.homeTitle}>
          <BrandLogo variant="nav" priority className="h-10! w-auto" />
        </Link>
        <nav aria-label={COPY.shell.modulesNav} className="sidebar-scroll flex min-h-0 flex-col gap-5 overflow-y-auto">
          {NAV_GROUPS.map(({ group, label, items }) => (
            <div key={group}>
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-[0.1em] text-zinc-500 uppercase">{label}</p>
              <div className="flex flex-col gap-0.5">
                {items.map((item) => {
                  const active = isActive(pathname, item.href);
                  const Icon = NAV_ICONS[item.href] ?? LayoutGrid;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-10 items-center gap-3 rounded-lg px-2.5 text-[15px] whitespace-nowrap transition-colors",
                        active ? "bg-brand font-semibold text-brand-ink" : "font-medium text-zinc-300 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                      <span className="flex-1">{item.label}</span>
                      <CountBubble count={badge(item)} inverted={active} />
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="mt-auto border-t border-zinc-800 px-1 pt-4">
          <p className="truncate px-1.5 text-[15px] font-semibold">{userName}</p>
          <p className="mb-3 truncate px-1.5 text-[13px] text-zinc-400">{COPY.shell.roleLine}</p>
          <Button
            asChild
            className="h-10 w-full gap-2 rounded-lg border border-zinc-700 bg-transparent text-sm font-semibold text-zinc-50 hover:bg-zinc-800 hover:text-brand"
          >
            {/* Plain <a>: sign-out is a Route Handler, not a page. */}
            <a href={SIGN_OUT_HREF}>
              <LogOut aria-hidden className="size-4" />
              {COPY.shell.signOut}
            </a>
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white">
          <div className="flex h-16 items-center gap-4 px-4 md:px-6">
            <Link href={SA_ROUTES.dashboard} prefetch className="shrink-0 md:hidden" title={COPY.shell.homeTitle}>
              <BrandLogo variant="nav" priority />
            </Link>
            <h1 className="hidden shrink-0 font-display text-2xl font-semibold text-brand-ink sm:block">{COPY.shell.headerTitle}</h1>
            <HeaderFind />
            <span className="hidden flex-1 md:block" />
            <Button asChild className={cn(SA_BUTTON.primary, "hidden md:inline-flex")}>
              <Link href={`${SA_ROUTES.organizations}?${QUERY.create}=1`}>{COPY.shell.addOrganization}</Link>
            </Button>
            <Button asChild variant="outline" className="h-9 gap-1.5 md:hidden">
              <a href={SIGN_OUT_HREF}>
                <LogOut aria-hidden className="size-4" />
                {COPY.shell.signOutShort}
              </a>
            </Button>
          </div>
        </header>

        <main className="w-full max-w-[1600px] min-w-0 flex-1 overflow-x-clip px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">{children}</main>

        <nav
          aria-label={COPY.shell.primaryNav}
          className="fixed inset-x-0 bottom-0 z-40 flex gap-0.5 overflow-x-auto bg-brand-ink p-1 md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = NAV_ICONS[item.href] ?? LayoutGrid;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-w-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-medium whitespace-nowrap",
                  active ? "bg-brand text-brand-ink" : "text-zinc-300 hover:bg-white/10",
                )}
              >
                <Icon aria-hidden className="size-4" />
                {item.shortLabel}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
