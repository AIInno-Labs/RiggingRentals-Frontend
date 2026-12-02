import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Loading placeholders shaped like each Super Admin page, so the layout
 * doesn't jump when the data arrives.
 */

function Bone({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-zinc-200/80", className)} />;
}

function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_4px_16px_rgba(17,17,17,0.05)]", className)}>
      {children}
    </div>
  );
}

/** Wrapper that announces the wait once to screen readers. */
function Loading({ children }: { children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading…</span>
      {children}
    </div>
  );
}

function HeaderBones({ actions = 0, eyebrow }: { actions?: number; eyebrow?: boolean }) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="grid min-w-0 gap-2.5 lg:flex-1">
        {eyebrow ? <Bone className="h-3 w-20" /> : null}
        <Bone className="h-9 w-56" />
        <Bone className="h-4 w-[min(520px,80vw)]" />
      </div>
      {actions ? (
        <div className="flex shrink-0 gap-2">
          {Array.from({ length: actions }, (_, i) => (
            <Bone key={i} className="h-10 w-28 rounded-lg" />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function FilterBones({ tabs }: { tabs?: boolean }) {
  return (
    <div className="grid gap-4 px-6 pt-6 pb-4">
      {tabs ? <Bone className="h-10 w-[min(420px,100%)] rounded-[10px]" /> : null}
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-0 flex-[1_1_320px] gap-2">
          <Bone className="h-3.5 w-14" />
          <Bone className="h-10 w-full rounded-lg" />
        </div>
        <div className="grid w-full gap-2 sm:w-[240px]">
          <Bone className="h-3.5 w-12" />
          <Bone className="h-10 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

/** Table body: a header line and `rows` two-line rows over `cols` columns. */
function TableBones({ rows = 6, cols = 5, lead }: { rows?: number; cols?: number; lead?: "pill" | "switch" }) {
  const grid = { gridTemplateColumns: `${lead ? "72px " : ""}repeat(${cols}, minmax(0, 1fr))` };
  return (
    <div className="px-6 pb-6">
      <div className="grid gap-4 border-b border-zinc-200 py-3" style={grid}>
        {lead ? <Bone className="h-3 w-10" /> : null}
        {Array.from({ length: cols }, (_, i) => (
          <Bone key={i} className="h-3 w-16" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="grid items-center gap-4 border-b border-zinc-100 py-3.5 last:border-0" style={grid}>
          {lead === "pill" ? <Bone className="h-6 w-14 rounded-full" /> : null}
          {lead === "switch" ? <Bone className="h-[22px] w-10 rounded-full" /> : null}
          {Array.from({ length: cols }, (_, c) => (
            <div key={c} className="grid gap-1.5">
              <Bone className={cn("h-3.5", c === 0 ? "w-4/5" : "w-3/5")} />
              {c < 2 ? <Bone className="h-3 w-2/5 bg-zinc-100" /> : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function PanelTitleBones({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <div className="grid gap-2 px-6 pt-6 pb-3">
      <Bone className="h-6 w-40" />
      {subtitle ? <Bone className="h-3.5 w-56 bg-zinc-100" /> : null}
    </div>
  );
}

function ScopeBones() {
  return (
    <Card className="mb-6 flex flex-wrap items-center gap-5 px-6 py-4">
      <Bone className="h-3 w-12" />
      <Bone className="h-10 w-56 rounded-[10px]" />
      <Bone className="h-4 w-[min(360px,60%)] bg-zinc-100" />
    </Card>
  );
}

/* ---------- per-page skeletons ---------- */

export function DashboardSkeleton() {
  return (
    <Loading>
      <HeaderBones eyebrow actions={3} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Card key={i} className="grid gap-3 p-5">
            <Bone className="h-3 w-24" />
            <Bone className="h-10 w-20" />
            <Bone className="h-3 w-32 bg-zinc-100" />
          </Card>
        ))}
      </div>
      <Card>
        <PanelTitleBones />
        <TableBones rows={5} cols={6} />
      </Card>
    </Loading>
  );
}

export function OrganizationsSkeleton() {
  return (
    <Loading>
      <HeaderBones actions={1} />
      <Card>
        <FilterBones />
        <TableBones rows={6} cols={5} lead="pill" />
      </Card>
    </Loading>
  );
}

export function PrivilegesSkeleton() {
  return (
    <Loading>
      <HeaderBones actions={1} />
      <Card>
        <FilterBones tabs />
        <TableBones rows={8} cols={6} />
      </Card>
    </Loading>
  );
}

/** Parameters and Emails: header, scope bar, then a few grouped tables. */
export function ScopedGroupsSkeleton({ lead }: { lead?: "switch" }) {
  return (
    <Loading>
      <HeaderBones />
      <ScopeBones />
      <div className="grid gap-6">
        {[4, 3].map((rows, i) => (
          <Card key={i}>
            <PanelTitleBones />
            <TableBones rows={rows} cols={5} lead={lead} />
          </Card>
        ))}
      </div>
    </Loading>
  );
}

export function ProfileSkeleton() {
  const formCard = (fields: number) => (
    <Card className="pb-6">
      <PanelTitleBones />
      <div className="grid gap-4 px-6 pt-2">
        {Array.from({ length: fields }, (_, i) => (
          <div key={i} className="grid gap-2">
            <Bone className="h-3.5 w-20" />
            <Bone className="h-11 w-full rounded-lg" />
          </div>
        ))}
        <Bone className="h-10 w-32 justify-self-end rounded-lg" />
      </div>
    </Card>
  );
  return (
    <Loading>
      <HeaderBones />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid gap-6">
          {formCard(2)}
          {formCard(3)}
        </div>
        <Card className="grid gap-4 p-6">
          <Bone className="h-6 w-36" />
          <Bone className="h-16 w-full rounded-xl bg-zinc-100" />
          <Bone className="h-3.5 w-4/5" />
          <Bone className="h-3.5 w-3/5" />
          <Bone className="h-10 w-full rounded-lg" />
        </Card>
      </div>
    </Loading>
  );
}

/** Generic page placeholder (route changes before the page's own skeleton shows). */
export function PageSkeleton() {
  return (
    <Loading>
      <HeaderBones actions={1} />
      <Card>
        <PanelTitleBones />
        <TableBones rows={6} cols={5} />
      </Card>
    </Loading>
  );
}

/** Side-panel body placeholder: a detail list, a card and a row of tiles. */
export function SheetSkeleton() {
  return (
    <Loading>
      <Bone className="mb-4 h-3 w-24" />
      <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="contents">
            <Bone className="h-3.5 w-16 bg-zinc-100" />
            <Bone className={cn("h-3.5", i % 2 ? "w-2/3" : "w-1/2")} />
          </div>
        ))}
      </div>
      <Bone className="mt-8 mb-4 h-3 w-32" />
      <Bone className="h-[72px] w-full rounded-xl bg-zinc-100" />
      <Bone className="mt-8 mb-4 h-3 w-16" />
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-[74px] rounded-xl bg-zinc-100" />
        ))}
      </div>
    </Loading>
  );
}
