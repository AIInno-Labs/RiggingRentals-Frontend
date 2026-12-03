import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Button looks used across the Super Admin pages (pass to `<Button className>`). */
export const SA_BUTTON = {
  primary: "h-10 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-ink hover:bg-[#e6c600]",
  dark: "h-10 rounded-lg bg-brand-ink px-4 text-sm font-semibold text-brand hover:bg-black",
  outline: "h-10 rounded-lg border-zinc-300 bg-white px-4 text-sm font-semibold text-brand-ink hover:bg-zinc-50",
  danger: "h-10 rounded-lg border-red-200 bg-white px-4 text-sm font-semibold text-[#b42318] hover:bg-red-50",
} as const;

/** Small uppercase label above a group of fields or a side-panel section. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-xs font-semibold tracking-[0.08em] text-zinc-500 uppercase", className)}>{children}</p>;
}

/** Page title block used at the top of every Super Admin page. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  badge,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  /** Shown right after the title (e.g. a status pill). */
  badge?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0 lg:flex-1">
        {eyebrow ? <Eyebrow className="mb-1">{eyebrow}</Eyebrow> : null}
        <h2 className="flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-[34px] leading-[1.1] font-semibold tracking-tight text-brand-ink">
          {title}
          {badge ? <span className="font-sans text-base font-normal tracking-normal">{badge}</span> : null}
        </h2>
        {description ? <p className="mt-1.5 max-w-[760px] text-[15px] text-zinc-600">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** White rounded card. */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        "anim-rise overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_4px_16px_rgba(17,17,17,0.05)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  subtitle,
  actions,
  children,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-6 pt-6 pb-3">
      {children ?? (
        <div className="min-w-0">
          {title ? (
            <h3 className="flex flex-wrap items-center gap-1.5 font-display text-[22px] leading-tight font-semibold text-brand-ink">{title}</h3>
          ) : null}
          {subtitle ? <p className="mt-0.5 text-[13px] text-zinc-500">{subtitle}</p> : null}
        </div>
      )}
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/**
 * Wraps a shadcn `<Table>` with the Super Admin table look: small uppercase
 * headings, roomy rows and light dividers.
 */
export function TableFrame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "px-6 pb-4",
        "[&_thead_tr]:border-zinc-200 [&_th]:h-10 [&_th]:px-2 [&_th]:text-[11px] [&_th]:font-semibold [&_th]:tracking-[0.08em] [&_th]:text-zinc-500 [&_th]:uppercase",
        "[&_td]:px-2 [&_td]:py-3 [&_td]:text-sm [&_tbody_tr]:border-zinc-200 [&_tbody_tr:last-child]:border-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="p-7 text-center text-zinc-500">{children}</div>;
}

/** Highlighted notice; `tone="muted"` for neutral information. */
export function Note({ tone = "brand", className, children }: { tone?: "brand" | "muted"; className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-2.5 text-[13px]",
        tone === "brand" ? "border-brand/50 bg-brand/[0.08]" : "border-zinc-200 bg-zinc-50",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Heading inside forms and side panels. */
export function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h4 className={cn("mt-5 mb-3 border-b border-zinc-200 pb-1.5 text-lg font-semibold first:mt-0", className)}>{children}</h4>
  );
}

/** Two-column label/value list for side panels. */
export function DetailList({ rows, className }: { rows: [label: string, value: ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-3 text-sm leading-6", className)}>
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-zinc-500">{label}</dt>
          <dd className="font-medium break-words text-brand-ink">{value || <span className="font-normal text-zinc-500">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Two-line cell: bold primary text over muted secondary text. */
export function StackedCell({ primary, secondary }: { primary: ReactNode; secondary?: ReactNode }) {
  return (
    <div className="whitespace-normal">
      <div className="font-medium text-brand-ink">{primary}</div>
      {secondary ? <div className="mt-0.5 text-[13px] text-zinc-500">{secondary}</div> : null}
    </div>
  );
}
