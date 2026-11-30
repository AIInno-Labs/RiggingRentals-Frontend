"use client";

import type { ReactNode } from "react";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { logoutAction } from "@/features/auth/actions";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RoleNav } from "@/components/role-nav";
import { ROLE_LABELS, type AppRole } from "@/features/rbac/types";
import {
  findHrefForQuery,
  roleCanCreateQuote,
} from "@/features/rbac/portal-nav";
import { cn } from "@/lib/utils";
import { useDataVersion } from "@/lib/data/refresh";
import { getWorkshopNavBadges } from "@/features/workshop/get-workshop-nav-badges";
import { request } from "@/features/super-admin/api/http/client";
import { quickSearch, type ApiSearchResult } from "@/features/ops/api/rental-api";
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
function useWorkshopBadges(enabled: boolean): Record<string, number> | undefined {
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
        ? "Order #, client, or RRP #"
        : "Client, quote #, or PO";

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
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1 md:max-w-xs">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setOpen(false);
          router.push(findHrefForQuery(role, query));
        }}
      >
        <label htmlFor="portal_find" className="sr-only">
          Find
        </label>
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
          className="h-9 border-[#3f3f46] bg-[#1a1a1a] text-[#fafafa] placeholder:text-[#71717a]"
          autoComplete="off"
        />
      </form>
      {open && query.trim() ? (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-80 overflow-auto rounded-lg border border-[#3f3f46] bg-[#1a1a1a] shadow-xl">
          {loading ? (
            <p className="px-3 py-2 text-xs text-[#a1a1aa]">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2 text-xs text-[#a1a1aa]">No matches</p>
          ) : (
            <ul className="py-1">
              {results.map((result) => (
                <li key={`${result.type}-${result.id}`}>
                  <Link
                    href={resultHref(result)}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-sm text-[#fafafa] hover:bg-white/10"
                  >
                    <span className="truncate">{result.title}</span>
                    <span className="shrink-0 text-[10px] uppercase tracking-wide text-[#a1a1aa]">
                      {result.type === "customer" ? "Client" : "Quote"}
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
  const salesDeskPath =
    pathname.startsWith("/pipeline") ||
    pathname.startsWith("/leads") ||
    pathname.startsWith("/orders/new");
  const demoteHeaderQuote = salesDeskPath;

  return (
    <div className="min-h-screen text-foreground md:flex">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-[#27272a] bg-[#111111] px-3 py-4 text-[#fafafa] md:flex">
        <Link
          href="/"
          prefetch
          className="mb-6 shrink-0 rounded-sm px-1 outline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f5d400]"
          title="Rigging Rentals home"
        >
          <BrandLogo variant="nav" priority />
        </Link>
        {/* Menu scrolls on its own; logo and the account block stay in place. */}
        <div className="sidebar-scroll -mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
          <Suspense fallback={<div className="min-h-[8rem]" aria-hidden />}>
            <RoleNav role={role} privileges={privileges} variant="side" badges={navBadges} />
          </Suspense>
        </div>
        <div className="mt-3 shrink-0 border-t border-[#27272a] pt-3">
          <p className="truncate px-2 text-sm font-medium">{fullName || "Staff"}</p>
          <p className="mb-2 truncate px-2 text-xs text-[#a1a1aa]">{ROLE_LABELS[role]}</p>
          <form action={logoutAction}>
            <Button
              type="submit"
              size="sm"
              className="w-full border border-[#3f3f46] bg-transparent text-[#fafafa] hover:bg-[#27272a] hover:text-[#f5d400]"
            >
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-[#27272a] bg-[#111111] text-[#fafafa]">
          <div className="h-1 w-full bg-[#f5d400]" />
          <div className="flex items-center gap-3 px-3 py-2 md:px-6">
            <Link
              href="/"
              prefetch
              className="shrink-0 md:hidden"
              title="Rigging Rentals home"
            >
              <BrandLogo variant="nav" priority />
            </Link>
            <h1 className="font-display hidden min-w-0 truncate text-lg font-semibold tracking-tight sm:block md:text-xl">
              {title}
            </h1>
            <HeaderFind role={role} />
            {showQuote ? (
              <Button
                asChild
                size="sm"
                className={cn(
                  "shrink-0",
                  demoteHeaderQuote
                    ? "border border-[#3f3f46] bg-transparent text-[#fafafa] hover:bg-[#27272a] hover:text-[#f5d400]"
                    : "bg-[#f5d400] text-[#111111] hover:bg-[#e6c600]",
                )}
              >
                <Link href="/orders/new" prefetch>
                  New quote
                </Link>
              </Button>
            ) : null}
            <form action={logoutAction} className="md:hidden">
              <Button
                type="submit"
                size="sm"
                className="border border-[#3f3f46] bg-transparent text-[#fafafa] hover:bg-[#27272a]"
              >
                Out
              </Button>
            </form>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 overflow-x-clip px-4 py-5 pb-24 md:px-6 md:py-6 md:pb-8">
          {children}
        </main>

        <nav
          aria-label="Primary"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white p-1 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] md:hidden"
        >
          <Suspense fallback={null}>
            <RoleNav role={role} privileges={privileges} variant="bottom" badges={navBadges} />
          </Suspense>
        </nav>
      </div>
    </div>
  );
}
