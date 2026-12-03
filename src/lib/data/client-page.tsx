"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RoutePending } from "@/components/route-pending";
import { isApiError } from "@/features/super-admin/api/contract";
import { refreshData, useDataVersion } from "@/lib/data/refresh";

export { refreshData } from "@/lib/data/refresh";

/**
 * Pages load their data in the browser, straight from the Rigg Rental API
 * (so every call shows in the Network tab). A page is written as an async
 * "build" function — fetch, then return JSX — and wrapped with `clientPage`.
 *
 * After any save, `refreshData()` makes every mounted page build again
 * (the browser equivalent of Next's revalidatePath + router.refresh).
 */

/* ---------- page control flow (instead of next/navigation in a build) ---------- */

class PageNotFound extends Error {}
class PageRedirect extends Error {
  constructor(readonly to: string) {
    super(`Redirect to ${to}`);
  }
}

export function pageNotFound(): never {
  throw new PageNotFound("Not found");
}

export function pageRedirect(to: string): never {
  throw new PageRedirect(to);
}

/* ---------- the wrapper ---------- */

type Build<P> = (props: P) => Promise<ReactNode>;

type State =
  | { status: "loading" }
  | { status: "ready"; node: ReactNode; key: string }
  | { status: "not-found" }
  | { status: "error"; message: string };

type Options = {
  /** Shown on the first load instead of the generic placeholder, e.g. a skeleton shaped like the page. */
  fallback?: ReactNode;
};

function ClientPage<P>({ build, props, options }: { build: Build<P>; props: P; options?: Options }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const router = useRouter();
  const dataVersion = useDataVersion();
  const [state, setState] = useState<State>({ status: "loading" });
  const key = `${pathname}?${search}#${dataVersion}`;

  useEffect(() => {
    let cancelled = false;
    build(props).then(
      (node) => {
        if (!cancelled) setState({ status: "ready", node, key });
      },
      (error: unknown) => {
        if (cancelled) return;
        if (error instanceof PageRedirect) {
          // Route handlers (e.g. sign-out) need a full navigation.
          if (error.to.startsWith("/api/")) window.location.assign(error.to);
          else router.replace(error.to);
          return;
        }
        if (error instanceof PageNotFound || isApiError(error, "NOT_FOUND")) {
          setState({ status: "not-found" });
          return;
        }
        console.error("[page] failed to load", error);
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "This page couldn't load.",
        });
      },
    );
    return () => {
      cancelled = true;
    };
    // Rebuild when the URL changes or after a save; `build`/`props` are stable per page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search, dataVersion]);

  if (state.status === "ready") {
    // Filters or a save re-load the page: keep the current content and show a thin bar until the new data lands.
    const refreshing = state.key !== key;
    return (
      <>
        {refreshing ? (
          <div role="status" aria-label="Loading" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden bg-brand/25">
            <div className="h-full w-1/3 animate-[page-progress_1.1s_ease-in-out_infinite] bg-brand" />
          </div>
        ) : null}
        {state.node}
      </>
    );
  }
  if (state.status === "not-found") {
    return (
      <div className="steel-panel rounded-2xl px-4 py-10 text-center">
        <p className="font-display text-xl font-semibold">Not found</p>
        <p className="mt-1 text-sm text-muted-foreground">This record doesn&apos;t exist or was removed.</p>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div role="alert" className="steel-panel rounded-2xl px-4 py-10 text-center">
        <p className="font-display text-xl font-semibold">This page couldn&apos;t load</p>
        <p className="mt-1 text-sm text-muted-foreground">{state.message}</p>
        <button type="button" className="mt-3 text-sm font-medium brand-link" onClick={() => refreshData()}>
          Try again
        </button>
      </div>
    );
  }
  return options?.fallback ?? <RoutePending label="Loading…" />;
}

/** Turns an async build function into a page component that loads in the browser. */
export function clientPage<P>(build: Build<P>, options?: Options) {
  return function ClientPageRoute(props: P) {
    return <ClientPage build={build} props={props} options={options} />;
  };
}
