import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Linked summary tile on the Overview page. */
export function StatTile({
  label,
  value,
  hint,
  href,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  href: string;
  tone?: "alert" | "warn";
}) {
  return (
    <Link
      href={href}
      prefetch
      className="group block rounded-2xl border border-zinc-200 bg-white px-5 py-5 shadow-[0_4px_16px_rgba(17,17,17,0.05)] transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-brand/70 hover:shadow-md"
    >
      <p className="text-xs font-semibold tracking-[0.08em] text-zinc-500 uppercase">{label}</p>
      <p
        className={cn(
          "mt-2 font-display text-[40px] leading-none font-semibold tabular-nums text-brand-ink",
          tone === "alert" && "text-[#b54708]",
          tone === "warn" && "text-[#b54708]",
        )}
      >
        {value}
      </p>
      <p className="mt-2 truncate text-sm text-zinc-600 group-hover:text-brand-ink">{hint}</p>
    </Link>
  );
}
