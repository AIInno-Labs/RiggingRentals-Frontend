"use client";

import type { ReactNode } from "react";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CircleUser, LogOut, Search } from "lucide-react";
import { logoutAction } from "@/features/auth/actions";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RoleNav } from "@/components/role-nav";
import { ROLE_LABELS, type AppRole } from "@/features/rbac/types";
import {
  findHrefForQuery,
  pageTitleForPath,
  roleCanCreateQuote,
} from "@/features/rbac/portal-nav";
import { cn } from "@/lib/utils";
import { useDataVersion } from "@/lib/data/refresh";
import { getWorkshopNavBadges } from "@/features/workshop/get-workshop-nav-badges";
import { request } from "@/features/super-admin/api/http/client";
import {
  quickSearch,
  type ApiSearchResult,
} from "@/features/ops/api/rental-api";
import type { BackendUser } from "@/features/super-admin/api/rigg-rental-shared";
import { getToken, updatePrivileges } from "@/lib/api/browser-session";

type PortalShellProps = {
  title: string;
  role: AppRole;
  fullName: string;
  children: ReactNode;
  /** MENU/ACTION privilege codes for nav-item gating (see rbac/access.ts). Kept fresh by useFreshPrivileges below. */
  privileges?: string[];
  /** Optional counts keyed by nav href (e.g. workshop Jobs / Repairs). */
  navBadges?: Record<string, number>;
  /** Load the workshop Jobs / Repairs counts in the browser. */
  workshopBadges?: boolean;
};

/**
 * The privileges cookie is only set at sign-in, so it goes stale if an admin
 * changes a role's grants mid-session. Re-fetches /auth/me once on mount and
 * again whenever `dataVersion` bumps (any save anywhere in the app calls
 * refreshData(), e.g. a role edit on /roles) - starting from `initial` (the
 * server-rendered cookie value) so there's no flash of an empty/under-
 * privileged nav before the first refresh lands.
 */
function useFreshPrivileges(initial: string[]): string[] {
  const [privileges, setPrivileges] = useState(initial);
  const dataVersion = useDataVersion();

  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;

    async function refresh() {
      try {
        const me = await request<BackendUser>("GET", "/auth/me");
        if (cancelled) return;
        const next = me.rolesPrivileges ?? [];
        setPrivileges(next);
        updatePrivileges(next);
      } catch {
        /* keep the last known privileges */
      }
    }

    refresh();
    return () => {
      cancelled = true;
    };
  }, [dataVersion]);

  return privileges;
}

/** Workshop sidebar counts, loaded from the API in the browser (refreshed after saves). */
function useWorkshopBadges(
  enabled: boolean,
): Record<string, number> | undefined {
  const version = useDataVersion();
  const [badges, setBadges] = useState<Record<string, number>>();
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    getWorkshopNavBadges()
      .then((b) => {
        if (!cancelled) setBadges(b);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [enabled, version]);
  return badges;
}

const SIDEBAR_SCROLL_KEY = "rr.sidebar.scrollTop";

/**
 * Keeps the sidebar menu where the user scrolled it. Moving between sections
 * (desk → workshop → billing) mounts a new shell, which would start the menu
 * at the top again; the position is saved per tab and put back on mount, and
 * again while the menu items finish loading (until the user scrolls).
 */
function useKeptSidebarScroll() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const saved = Number(sessionStorage.getItem(SIDEBAR_SCROLL_KEY) ?? 0) || 0;
    let restoring = saved > 0;
    const restore = () => {
      if (restoring && el.scrollTop !== saved) el.scrollTop = saved;
    };
    restore();
    const watch = new MutationObserver(restore);
    watch.observe(el, { childList: true, subtree: true });
    const stop = () => {
      restoring = false;
      watch.disconnect();
    };
    const timer = window.setTimeout(stop, 1500);
    const save = () => sessionStorage.setItem(SIDEBAR_SCROLL_KEY, String(Math.round(el.scrollTop)));
    el.addEventListener("scroll", save, { passive: true });
    el.addEventListener("wheel", stop, { passive: true });
    el.addEventListener("touchstart", stop, { passive: true });
    return () => {
      window.clearTimeout(timer);
      watch.disconnect();
      el.removeEventListener("scroll", save);
      el.removeEventListener("wheel", stop);
      el.removeEventListener("touchstart", stop);
    };
  }, []);
  return ref;
}

function resultHref(result: ApiSearchResult): string {
  if (result.type === "customer") return `/clients/${result.id}`;
  return `/pipeline?q=${encodeURIComponent(result.title)}`;
}

/**
 * Live dropdown (clients + quotes, from GET /search) as you type, backed by
 * quickSearch(). Enter still falls back to findHrefForQuery's per-role
 * results page, same as before this existed - the dropdown is a shortcut
 * on top, not a replacement.
 */
function HeaderFind({ role }: { role: AppRole }) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ApiSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const placeholder =
    role === "finance"
      ? "Quote or invoice #"
      : role === "workshop"
        ? "Order #, customer, or RRP #"
        : "Customer, quote #, or PO";

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setLoading(true);
      quickSearch(q)
        .then((hits) => {
          if (cancelled) return;
          setResults(hits);
          setOpen(true);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative min-w-0 flex-1 max-md:order-last max-md:basis-full md:max-w-md"
    >
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          setOpen(false);
          router.push(findHrefForQuery(role, query));
        }}
      >
        <label htmlFor="portal_find" className="sr-only">
          Find
        </label>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-500"
        />
        <Input
          id="portal_find"
          name="q"
          value={query}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            if (!next.trim()) {
              setResults([]);
              setOpen(false);
            }
          }}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          placeholder={placeholder}
          className="h-10 rounded-lg border-zinc-200 bg-zinc-100 pl-9 text-[15px] text-brand-ink placeholder:text-zinc-500 focus-visible:bg-white"
          autoComplete="off"
        />
      </form>
      {open && query.trim() ? (
        <div className="absolute top-full right-0 left-0 z-50 mt-1.5 max-h-80 overflow-auto rounded-xl border border-zinc-200 bg-white shadow-[0_12px_32px_rgba(17,17,17,0.12)]">
          {loading ? (
            <p className="px-3.5 py-2.5 text-sm text-zinc-500">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-3.5 py-2.5 text-sm text-zinc-500">No matches</p>
          ) : (
            <ul className="py-1">
              {results.map((result) => (
                <li key={`${result.type}-${result.id}`}>
                  <Link
                    href={resultHref(result)}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium text-brand-ink hover:bg-[#fffbe0]"
                  >
                    <span className="truncate">{result.title}</span>
                    <span className="shrink-0 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
                      {result.type === "customer" ? "Customer" : "Quote"}
                      {result.subtitle ? ` · ${result.subtitle}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** The current page's name (from the sidebar), so staff can see where they are. */
function PageTitle({ role, fallback }: { role: AppRole; fallback: string }) {
  const pathname = usePathname();
  const search = useSearchParams();
  return <>{pageTitleForPath(role, pathname, search.toString()) || fallback}</>;
}

export function PortalShell({
  title,
  role,
  fullName,
  children,
  privileges: initialPrivileges,
  navBadges: navBadgesProp,
  workshopBadges = false,
}: PortalShellProps) {
  const privileges = useFreshPrivileges(initialPrivileges ?? []);
  const loadedBadges = useWorkshopBadges(workshopBadges);
  const navBadges = navBadgesProp ?? loadedBadges;
  const showQuote = roleCanCreateQuote(role);
  const pathname = usePathname();
  const sidebarRef = useKeptSidebarScroll();
  const salesDeskPath =
    pathname.startsWith("/pipeline") ||
    pathname.startsWith("/leads") ||
    pathname.startsWith("/orders/new");
  const demoteHeaderQuote = salesDeskPath;

  return (
    <div className="min-h-screen bg-[#f4f4f5] text-foreground md:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-brand-ink px-3 pt-5 pb-4 text-white md:flex">
        <Link
          href="/"
          prefetch
          className="mb-7 shrink-0 self-start rounded-sm px-2 outline-offset-4 focus-visible:outline-2 focus-visible:outline-brand"
          title="Rigging Rentals home"
        >
          <BrandLogo variant="nav" priority className="h-10! md:h-10!" />
        </Link>
        {/* Menu scrolls on its own; logo and the account block stay in place. */}
        <div ref={sidebarRef} className="sidebar-scroll -mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
          <Suspense fallback={<div className="min-h-32" aria-hidden />}>
            <RoleNav
              role={role}
              privileges={privileges}
              variant="side"
              badges={navBadges}
            />
          </Suspense>
        </div>
        <div className="mt-3 shrink-0 border-t border-white/10 px-1 pt-4">
          <p className="truncate px-2 text-[15px] font-semibold text-white">
            {fullName || "Staff"}
          </p>
          <p className="mb-3 truncate px-2 text-[13px] text-zinc-400">
            {ROLE_LABELS[role]}
          </p>
          <form action={logoutAction}>
            <Button
              type="submit"
              variant="outline"
              className="h-10 w-full rounded-lg border-zinc-700 bg-transparent text-sm font-semibold text-zinc-100 hover:bg-white/10 hover:text-brand"
            >
              <LogOut aria-hidden className="size-4" />
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white text-brand-ink">
          {/* Phones: logo + actions on the first row, search on its own full-width row below. */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-3 md:h-16 md:flex-nowrap md:gap-4 md:px-8 md:py-0">
            <Link
              href="/"
              prefetch
              className="shrink-0 md:hidden"
              title="Rigging Rentals home"
            >
              <BrandLogo variant="nav" priority />
            </Link>
            <h1 className="hidden min-w-0 shrink-0 truncate font-display text-2xl font-semibold tracking-tight sm:block">
              <Suspense fallback={title}>
                <PageTitle role={role} fallback={title} />
              </Suspense>
            </h1>
            <HeaderFind role={role} />
            <span className="hidden flex-1 md:block" />
            {showQuote ? (
              <Button
                asChild
                variant={demoteHeaderQuote ? "outline" : "default"}
                className={cn(
                  "h-10 shrink-0 rounded-lg px-3.5 text-sm font-semibold max-md:ml-auto md:px-4",
                  demoteHeaderQuote
                    ? "border-zinc-300 bg-white text-brand-ink hover:bg-zinc-50"
                    : "bg-brand text-brand-ink hover:bg-[#e6c600]",
                )}
              >
                <Link href="/orders/new" prefetch>
                  New quote
                </Link>
              </Button>
            ) : null}
            <Button
              asChild
              variant="outline"
              size="sm"
              className={cn(
                "h-9 rounded-lg border-zinc-300 bg-white text-brand-ink md:hidden",
                !showQuote && "ml-auto",
              )}
            >
              <Link href="/profile" prefetch aria-label="My profile">
                <CircleUser aria-hidden className="size-4" />
              </Link>
            </Button>
            <form action={logoutAction} className="md:hidden">
              <Button
                type="submit"
                variant="outline"
                size="sm"
                aria-label="Sign out"
                className="h-9 rounded-lg border-zinc-300 bg-white text-brand-ink"
              >
                <LogOut aria-hidden className="size-4" />
              </Button>
            </form>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 overflow-x-clip px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          {children}
        </main>

        <nav
          aria-label="Primary"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white p-1 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] md:hidden"
        >
          <Suspense fallback={null}>
            <RoleNav
              role={role}
              privileges={privileges}
              variant="bottom"
              badges={navBadges}
            />
          </Suspense>
        </nav>
      </div>
    </div>
  );
}
