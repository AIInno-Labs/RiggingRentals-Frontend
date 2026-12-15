"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { COMPANY } from "@/features/documents/company-profile";
import type { OrderLine } from "@/features/workshop/api/workshop-api";
import { groupLinesByKit } from "@/features/workshop/components/parts";
import { cn } from "@/lib/utils";

/**
 * Printable workshop document (picking slip, delivery docket, return
 * receipt) in the Figma layout: logo and company on the left, title and
 * order number on the right, a heavy rule, two grey info boxes, a black
 * table header with yellow text, notes and signature lines.
 */

export type DocCompany = {
  companyName?: string | null;
  companyAddress?: string | null;
  companyPhone?: string | null;
  companyEmail?: string | null;
};

export function DocPage({ backHref, children }: { backHref: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-zinc-100 py-6 print:bg-white print:py-0">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .doc-sheet, .doc-sheet * { visibility: visible !important; }
          .doc-sheet { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; }
          .no-print { display: none !important; }
          @page { margin: 14mm; }
        }
      `}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[860px] items-center justify-between gap-3 px-4">
        <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-brand-ink">
          <ArrowLeft aria-hidden className="size-4" /> Back to job
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-ink px-4 text-sm font-semibold text-brand hover:bg-black"
        >
          <Printer aria-hidden className="size-4" /> Print / Save PDF
        </button>
      </div>
      <article className="doc-sheet mx-auto flex min-h-[1100px] max-w-[860px] flex-col bg-white px-12 py-12 text-[13px] text-brand-ink shadow-[0_8px_30px_rgba(17,17,17,0.08)] print:min-h-0 print:max-w-none print:p-0">
        {children}
      </article>
    </div>
  );
}

export function DocHeader({
  title,
  number,
  meta,
  company,
}: {
  title: string;
  number: string;
  meta: string[];
  company?: DocCompany;
}) {
  const name = company?.companyName?.trim() || COMPANY.legalName;
  const address = company?.companyAddress?.trim() || `${COMPANY.addressLine1}, ${COMPANY.addressLine2}`;
  const contact = [company?.companyPhone?.trim() || COMPANY.phone, company?.companyEmail?.trim() || COMPANY.email]
    .filter(Boolean)
    .join(" · ");
  return (
    <header className="mb-6 flex items-start justify-between gap-6 border-b-[3px] border-brand-ink pb-5">
      <div className="min-w-0">
        <BrandLogo variant="print" priority />
        <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
          {name} · ABN {COMPANY.abn}
          <br />
          {address}
          {contact ? ` · ${contact}` : ""}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <h1 className="font-display text-[30px] leading-none font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 font-mono text-[14px]">{number}</p>
        {meta.map((line) => (
          <p key={line} className="text-[12px] text-zinc-500">
            {line}
          </p>
        ))}
      </div>
    </header>
  );
}

export function DocBanner({ tone = "warn", children }: { tone?: "warn" | "draft"; children: ReactNode }) {
  return (
    <p
      className={cn(
        "mb-5 rounded-lg px-4 py-3 text-[13px] font-semibold",
        tone === "warn" ? "bg-orange-50 text-[#b54708]" : "bg-[#fff7c2] text-brand-ink",
      )}
    >
      {children}
    </p>
  );
}

export function DocBoxes({ children }: { children: ReactNode }) {
  return <div className="mb-6 grid grid-cols-2 gap-4">{children}</div>;
}

export function DocBox({ label, title, lines }: { label: string; title: string; lines: (string | null | undefined)[] }) {
  return (
    <section className="rounded-lg bg-zinc-100 px-4 py-3.5">
      <p className="mb-1 text-[10.5px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">{label}</p>
      <p className="text-[14px] font-semibold">{title || "—"}</p>
      {lines.filter(Boolean).map((line) => (
        <p key={line} className="text-[12px] leading-relaxed text-zinc-600">
          {line}
        </p>
      ))}
    </section>
  );
}

export type DocColumn = { label: string; className?: string };

/** One table row; `section` makes it a full-width heading row (e.g. a kit's name) instead. */
export type DocRow = { key: string; cells: ReactNode[]; muted?: boolean; section?: ReactNode };

/**
 * Table rows for the order's lines with a heading row above each kit's items
 * ("Kit: Crane lifting kit") and "Other items" before the loose ones.
 * Orders without kits get their rows unchanged.
 */
export function rowsByKit(lines: OrderLine[], toRows: (line: OrderLine) => DocRow[]): DocRow[] {
  const groups = groupLinesByKit(lines);
  if (!groups.some((group) => group.kitName !== null)) return lines.flatMap(toRows);
  return groups.flatMap((group) => [
    {
      key: `section-${group.key}`,
      cells: [],
      section: group.kitName === null ? "Other items" : <>Kit: {group.kitName}</>,
    },
    ...group.lines.flatMap(toRows),
  ]);
}

export function DocTable({ columns, rows }: { columns: DocColumn[]; rows: DocRow[] }) {
  return (
    <table className="w-full border-collapse text-[12px]">
      <thead>
        <tr className="bg-brand-ink text-brand print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]">
          {columns.map((c) => (
            <th key={c.label} className={cn("px-2.5 py-2 text-left text-[10.5px] font-semibold tracking-[0.06em] uppercase", c.className)}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={columns.length} className="border-b border-zinc-200 px-2.5 py-3 text-zinc-500">
              Nothing to list.
            </td>
          </tr>
        ) : (
          rows.map((row) =>
            row.section ? (
              <tr key={row.key} className="border-b border-zinc-300 bg-zinc-100 print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]">
                <td colSpan={columns.length} className="px-2.5 py-1.5 text-[11.5px] font-semibold tracking-[0.04em] uppercase">
                  {row.section}
                </td>
              </tr>
            ) : (
            <tr key={row.key} className={cn("border-b border-zinc-200", row.muted && "text-zinc-500")}>
              {row.cells.map((cell, i) => (
                <td key={i} className={cn("px-2.5 py-2 align-top", columns[i]?.className)}>
                  {cell}
                </td>
              ))}
            </tr>
            ),
          )
        )}
      </tbody>
    </table>
  );
}

export function DocNotes({ label = "Notes", text }: { label?: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <section className="mt-6">
      <p className="mb-1 text-[10.5px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">{label}</p>
      <p className="text-[12px] whitespace-pre-wrap text-zinc-700">{text}</p>
    </section>
  );
}

export function DocSignatures({ labels, footnote }: { labels: string[]; footnote?: string }) {
  return (
    <footer className="mt-auto pt-16">
      <div className="grid grid-cols-3 gap-6">
        {labels.map((label) => (
          <div key={label}>
            <div className="h-10 border-b border-brand-ink" />
            <p className="mt-1.5 text-[11px] text-zinc-500">{label}</p>
          </div>
        ))}
      </div>
      {footnote ? <p className="mt-6 text-[10.5px] text-zinc-500">{footnote}</p> : null}
    </footer>
  );
}

export function Tick() {
  return <span className="inline-block size-3.5 rounded-[3px] border border-zinc-500 align-middle" aria-label="Tick box" />;
}
