import { cn } from "@/lib/utils";

/**
 * Kit standard price next to the price on this quote (client's M2 feedback:
 * "track baseline kit price alongside the final quoted price").
 *
 * Frontend only for now: the "standard" is the kit's price as it is today
 * (GET /kits), because quote lines don't store the price the kit had when it
 * was quoted. Once the backend keeps that baseline on the line, pass it in
 * here instead and nothing else changes.
 */

export type KitRates = { daily: number; weekly: number; monthly: number };

const AUD = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });

/** Compared on the daily rate, else weekly, else monthly: the first one both sides have. */
export function kitPriceDiff(standard: KitRates, quoted: KitRates) {
  const unit = standard.daily && quoted.daily ? "day" : standard.weekly && quoted.weekly ? "week" : "month";
  const key = unit === "day" ? "daily" : unit === "week" ? "weekly" : "monthly";
  const from = standard[key] ?? 0;
  const to = quoted[key] ?? 0;
  const pct = from > 0 ? ((to - from) / from) * 100 : 0;
  return { unit, from, to, diff: to - from, pct };
}

/** One line: "Kit price $120.00/day · this quote $100.00/day · 16.7% below". */
export function KitPriceChange({
  standard,
  quoted,
  className,
}: {
  standard: KitRates;
  quoted: KitRates;
  className?: string;
}) {
  const { unit, from, to, diff, pct } = kitPriceDiff(standard, quoted);
  if (!from || Math.abs(diff) < 0.005) return null;
  const below = diff < 0;
  return (
    <span className={cn("block text-[13px] text-zinc-600", className)}>
      Kit price <span className="tabular-nums">{AUD.format(from)}</span>/{unit} · this quote{" "}
      <span className="font-semibold text-brand-ink tabular-nums">{AUD.format(to)}</span>/{unit}
      {" · "}
      <span className={cn("font-semibold tabular-nums", below ? "text-[#b54708]" : "text-emerald-700")}>
        {Math.abs(pct).toFixed(1)}% {below ? "below" : "above"}
      </span>
    </span>
  );
}

export function formatKitMoney(value: number) {
  return AUD.format(value);
}
