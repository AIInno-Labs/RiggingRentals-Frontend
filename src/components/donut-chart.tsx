"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

export type DonutSlice = {
  key: string;
  label: string;
  count: number;
  color: string;
  href?: string;
};

const DEFAULT_COLORS = ["#f5d400", "#111111", "#71717a", "#2f6f4e", "#b42318"];

/**
 * Donut with a clickable legend. Renders content only; place it inside a card.
 */
export function DonutChart({
  slices,
  colors = DEFAULT_COLORS,
  hrefByKey,
  totalLabel = "total",
}: {
  slices: { key: string; label: string; count: number; href?: string }[];
  colors?: string[];
  hrefByKey?: Record<string, string>;
  totalLabel?: string;
}) {
  const router = useRouter();
  const totalCount = slices.reduce((s, x) => s + x.count, 0);
  const total = totalCount || 1;
  const enriched: DonutSlice[] = slices.map((s, i) => ({
    ...s,
    color: colors[i % colors.length]!,
    href: s.href ?? hrefByKey?.[s.key],
  }));

  // Each arc starts where the previous one ended (computed without mutating during render).
  const visible = enriched.filter((s) => s.count > 0);
  const starts = visible.reduce<number[]>((acc, s, i) => {
    acc.push(i === 0 ? -90 : acc[i - 1]! + (visible[i - 1]!.count / total) * 360);
    return acc;
  }, []);
  const paths = visible.map((s, i) => {
    const sweep = (s.count / total) * 360;
    const start = starts[i]!;
    return {
      ...s,
      d: describeArc(80, 80, 56, start, start + Math.max(sweep, 0.01)),
      tip: `${s.label}: ${s.count}`,
    };
  });

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 160 160" className="size-full" aria-hidden>
          <circle cx="80" cy="80" r="56" fill="none" stroke="#f4f4f5" strokeWidth="20" />
          {paths.map((p) => (
            <path
              key={p.key}
              d={p.d}
              fill="none"
              stroke={p.color}
              strokeWidth="20"
              className={p.href ? "cursor-pointer transition-opacity hover:opacity-80" : undefined}
              onClick={() => {
                if (p.href) router.push(p.href);
              }}
            >
              <title>{p.tip}</title>
            </path>
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="font-display text-[34px] leading-none font-semibold text-brand-ink tabular-nums">{totalCount}</span>
          <span className="mt-1 text-xs text-zinc-500">{totalLabel}</span>
        </div>
      </div>
      <ul className="grid w-full min-w-0 flex-1 gap-1">
        {enriched.map((s) => {
          const pct = totalCount ? Math.round((s.count / totalCount) * 100) : 0;
          const row = (
            <>
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="truncate">{s.label}</span>
              </span>
              <span className="shrink-0 tabular-nums">
                <span className="font-semibold text-brand-ink">{s.count}</span>
                <span className="ml-2 inline-block w-9 text-right text-zinc-500">{pct}%</span>
              </span>
            </>
          );
          const cls = "flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm text-zinc-700";
          return (
            <li key={s.key}>
              {s.href ? (
                <Link href={s.href} prefetch className={`${cls} transition-colors hover:bg-zinc-50`}>
                  {row}
                </Link>
              ) : (
                <div className={cls}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polar(cx, cy, r, endDeg);
  const end = polar(cx, cy, r, startDeg);
  const large = endDeg - startDeg <= 180 ? "0" : "1";
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${large} 0 ${end.x} ${end.y}`;
}
