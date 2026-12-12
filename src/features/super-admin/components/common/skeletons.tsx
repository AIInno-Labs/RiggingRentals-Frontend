import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Loading placeholders shaped like each Super Admin page, so the layout
 * doesn't jump when the data arrives.
 */

function Bone({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div style={style} className={cn("animate-pulse rounded-md bg-zinc-200/80", className)} />;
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

/** Org Admin list pages (Users, Roles): eyebrow header with one action, then a table card. */
export function ListPageSkeleton({ cols = 5, rows = 5 }: { cols?: number; rows?: number }) {
  return (
    <Loading>
      <HeaderBones eyebrow actions={1} />
      <Card className="pt-3">
        <TableBones rows={rows} cols={cols} />
      </Card>
    </Loading>
  );
}

/** Org Admin Parameters: eyebrow header, then setting cards with label + control rows. */
export function SettingsPageSkeleton() {
  return (
    <Loading>
      <HeaderBones eyebrow />
      <div className="grid gap-6">
        {[2, 3].map((rows, i) => (
          <Card key={i} className="px-7 pt-6 pb-2">
            <Bone className="mb-4 h-6 w-24" />
            {Array.from({ length: rows }, (_, r) => (
              <div key={r} className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-200 py-5">
                <div className="grid gap-2">
                  <Bone className="h-4 w-44" />
                  <Bone className="h-3 w-28 bg-zinc-100" />
                </div>
                <Bone className="h-11 w-[min(440px,100%)] rounded-lg" />
              </div>
            ))}
          </Card>
        ))}
      </div>
    </Loading>
  );
}

/** Desk command center: header with quick links, 5 KPI tiles, then a 2-column grid of cards. */
export function CommandCenterSkeleton() {
  const listCard = (rows: number) => (
    <Card>
      <PanelTitleBones />
      <div className="grid gap-0 px-6 pb-4">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-4 border-t border-zinc-100 py-4">
            <Bone className="h-6 w-14 rounded-full" />
            <div className="grid flex-1 gap-1.5">
              <Bone className="h-4 w-3/5" />
              <Bone className="h-3 w-2/5 bg-zinc-100" />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
  return (
    <Loading>
      <HeaderBones eyebrow actions={4} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Card key={i} className="grid gap-3 p-6">
            <Bone className="h-3 w-28" />
            <Bone className="h-11 w-20" />
            <Bone className="h-3.5 w-36 bg-zinc-100" />
          </Card>
        ))}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        {listCard(5)}
        <Card>
          <PanelTitleBones />
          <TableBones rows={4} cols={4} />
        </Card>
        <Card>
          <PanelTitleBones />
          <div className="flex h-56 items-end gap-6 px-6 pb-6">
            {[45, 65, 35, 80, 55, 95].map((h, i) => (
              <Bone key={i} className="flex-1 rounded-t-lg rounded-b-none" style={{ height: `${h}%` }} />
            ))}
          </div>
        </Card>
        <Card>
          <PanelTitleBones />
          <TableBones rows={4} cols={4} />
        </Card>
      </div>
    </Loading>
  );
}

/** Command center "People" card: stat tiles + role bars on the left, a list of users on the right. */
export function TeamCardSkeleton() {
  return (
    <Loading>
      <Card>
        <div className="flex items-start justify-between gap-4 pr-6">
          <PanelTitleBones />
          <Bone className="mt-6 h-4 w-24" />
        </div>
        <div className="grid gap-6 px-6 pt-2 pb-6 xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <div className="grid content-start gap-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="grid gap-2 rounded-xl border border-zinc-100 p-3.5">
                  <Bone className="h-3 w-14 bg-zinc-100" />
                  <Bone className="h-7 w-10" />
                </div>
              ))}
            </div>
            <div className="grid gap-3">
              <Bone className="h-3 w-28" />
              {[80, 55, 35, 20].map((w, i) => (
                <div key={i} className="grid gap-1.5">
                  <div className="flex justify-between">
                    <Bone className="h-3.5 w-24" />
                    <Bone className="h-3.5 w-6" />
                  </div>
                  <Bone className="h-2 rounded-full bg-zinc-100" style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
          </div>
          <div>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 border-b border-zinc-100 py-3 last:border-0">
                <Bone className="size-9 shrink-0 rounded-full" />
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <Bone className="h-3.5 w-2/5" />
                  <Bone className="h-3 w-3/5 bg-zinc-100" />
                </div>
                <Bone className="hidden h-6 w-20 rounded-full sm:block" />
                <Bone className="h-6 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </Card>
    </Loading>
  );
}

/* ---------- sales pages ---------- */

/** Enquiries: intake form card on the left, open-enquiry rows on the right. */
export function EnquiriesSkeleton() {
  return (
    <Loading>
      <HeaderBones actions={2} />
      <div className="grid items-start gap-6 min-[1440px]:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
        <Card className="hidden gap-5 p-7 min-[1440px]:grid">
          <div className="grid gap-2">
            <Bone className="h-7 w-44" />
            <Bone className="h-3.5 w-56 bg-zinc-100" />
          </div>
          <Bone className="h-10 w-[min(340px,100%)] rounded-[10px]" />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="grid gap-2">
              <Bone className="h-3.5 w-24" />
              <Bone className="h-11 w-full rounded-lg" />
            </div>
          ))}
          <Bone className="h-12 w-full rounded-lg" />
        </Card>
        <Card>
          <div className="flex items-start justify-between gap-4 px-7 pt-7">
            <div className="grid gap-2">
              <Bone className="h-7 w-48" />
              <Bone className="h-3.5 w-72 bg-zinc-100" />
            </div>
            <Bone className="h-10 w-48 rounded-full" />
          </div>
          <div className="flex flex-wrap justify-between gap-3 px-7 py-5">
            <Bone className="h-10 w-[min(420px,100%)] rounded-[10px]" />
            <Bone className="h-10 w-64 rounded-lg" />
          </div>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 border-t border-zinc-100 px-7 py-5">
              <Bone className="size-12 shrink-0 rounded-full" />
              <div className="grid flex-1 gap-2">
                <Bone className="h-4 w-40" />
                <Bone className="h-3 w-32 bg-zinc-100" />
                <Bone className="h-3 w-48 bg-zinc-100" />
              </div>
              <div className="hidden gap-2 md:grid">
                <Bone className="h-1.5 w-36 rounded-full" />
                <Bone className="h-3 w-28 bg-zinc-100" />
              </div>
              <Bone className="hidden h-7 w-20 md:block" />
              <Bone className="h-10 w-[170px] rounded-lg" />
              <Bone className="size-10 rounded-lg" />
            </div>
          ))}
        </Card>
      </div>
    </Loading>
  );
}

/** Orders: header with two buttons, then tabs + search and a table with paging. */
export function OrdersSkeleton() {
  return (
    <Loading>
      <HeaderBones actions={2} />
      <Card>
        <div className="flex flex-wrap items-end gap-4 px-7 pt-7 pb-5">
          <div className="grid min-w-0 flex-[1_1_320px] gap-2">
            <Bone className="h-3.5 w-14" />
            <Bone className="h-11 w-full rounded-lg" />
          </div>
          <div className="grid w-full gap-2 sm:w-[240px]">
            <Bone className="h-3.5 w-14" />
            <Bone className="h-11 w-full rounded-lg" />
          </div>
        </div>
        <TableBones rows={6} cols={7} />
        <div className="flex justify-between px-7 pb-7">
          <Bone className="h-4 w-28 bg-zinc-100" />
          <div className="flex gap-2">
            <Bone className="h-10 w-24 rounded-lg" />
            <Bone className="h-10 w-20 rounded-lg" />
          </div>
        </div>
      </Card>
    </Loading>
  );
}

/** Customers: three stat tiles, filters and a table. */
export function CustomersSkeleton() {
  return (
    <Loading>
      <HeaderBones actions={1} />
      <div className="mb-6 grid gap-6 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="grid gap-3 px-7 py-6">
            <Bone className="h-3 w-20" />
            <Bone className="h-11 w-24" />
            <Bone className="h-4 w-40 bg-zinc-100" />
          </Card>
        ))}
      </div>
      <Card>
        <FilterBones />
        <TableBones rows={6} cols={6} />
      </Card>
    </Loading>
  );
}

/** Order / quote / customer record: main cards on the left, a side column of cards on the right. */
export function TwoColumnSkeleton({ form }: { form?: boolean }) {
  const card = (rows: number, key: number) => (
    <Card key={key}>
      <PanelTitleBones />
      {form ? (
        <div className="grid gap-4 px-6 pb-6 sm:grid-cols-2">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="grid gap-2">
              <Bone className="h-3.5 w-24" />
              <Bone className="h-11 w-full rounded-lg" />
            </div>
          ))}
        </div>
      ) : (
        <TableBones rows={rows} cols={4} />
      )}
    </Card>
  );
  return (
    <Loading>
      <HeaderBones eyebrow={!form} actions={form ? 2 : 3} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-6">
          {card(4, 0)}
          {card(3, 1)}
          {form ? card(2, 2) : null}
        </div>
        <div className="grid content-start gap-6">
          {(form ? [6] : [6, 3]).map((rows, i) => (
            <Card key={i} className="grid gap-4 p-7">
              <Bone className="h-6 w-36" />
              {Array.from({ length: rows }, (_, r) => (
                <div key={r} className="grid grid-cols-[100px_1fr] gap-3">
                  <Bone className="h-3.5 w-16 bg-zinc-100" />
                  <Bone className="h-3.5 w-3/4" />
                </div>
              ))}
            </Card>
          ))}
        </div>
      </div>
    </Loading>
  );
}

/** Fleet availability: header with switch + dates, a day grid, then two list cards. */
export function AvailabilitySkeleton() {
  return (
    <Loading>
      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="grid gap-2.5">
          <Bone className="h-9 w-64" />
          <Bone className="h-4 w-80" />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Bone className="h-12 w-[200px] rounded-lg" />
          <Bone className="h-12 w-[200px] rounded-lg" />
          <Bone className="h-12 w-40 rounded-full" />
        </div>
      </div>
      <Card className="mb-6 p-7">
        <Bone className="mb-2 h-6 w-48" />
        <Bone className="mb-6 h-3.5 w-80 bg-zinc-100" />
        {Array.from({ length: 6 }, (_, r) => (
          <div key={r} className="flex items-center gap-2 py-1">
            <div className="grid w-56 shrink-0 gap-1.5">
              <Bone className="h-4 w-40" />
              <Bone className="h-3 w-16 bg-zinc-100" />
            </div>
            {Array.from({ length: 14 }, (_, c) => (
              <Bone key={c} className="h-11 min-w-0 flex-1 rounded-lg bg-zinc-100" />
            ))}
          </div>
        ))}
      </Card>
      <div className="grid gap-6 xl:grid-cols-2">
        {[0, 1].map((i) => (
          <Card key={i}>
            <PanelTitleBones />
            <TableBones rows={3} cols={3} />
          </Card>
        ))}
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
