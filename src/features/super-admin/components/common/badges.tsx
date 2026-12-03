import type { ReactNode } from "react";
import { COPY } from "@/features/super-admin/constants/copy";
import { PRIVILEGE_TYPES } from "@/features/super-admin/constants/domain";
import type { PrivilegeType } from "@/features/super-admin/types";
import { cn } from "@/lib/utils";

const TONES = {
  ok: "bg-emerald-50 text-emerald-700",
  off: "bg-zinc-100 text-zinc-800",
  warn: "bg-orange-50 text-[#b54708]",
  bad: "bg-red-50 text-[#b42318]",
  brand: "bg-[#fff7c2] text-brand-ink",
  dark: "bg-brand-ink text-brand",
  neutral: "bg-zinc-100 text-brand-ink",
} as const;

export type Tone = keyof typeof TONES;

const PILL = "inline-flex h-6 items-center rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap";

export function ToneBadge({ tone, className, children, title }: { tone: Tone; className?: string; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={cn(PILL, "my-0.5 mr-1", TONES[tone], className)}>
      {children}
    </span>
  );
}

/** Organization code: black pill with yellow monospace letters. */
export function CodeBadge({ code, className }: { code: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full bg-brand-ink px-2.5 font-mono text-[12px] font-semibold tracking-[0.06em] whitespace-nowrap text-brand uppercase",
        className,
      )}
    >
      {code}
    </span>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <ToneBadge tone={active ? "ok" : "off"}>{active ? COPY.common.active : COPY.common.inactive}</ToneBadge>;
}

export function OnOffBadge({ on }: { on: boolean }) {
  return <ToneBadge tone={on ? "ok" : "off"}>{on ? COPY.common.on : COPY.common.off}</ToneBadge>;
}

export function PrivilegeTypeBadge({ type }: { type: PrivilegeType }) {
  return <span className={cn(PILL, PRIVILEGE_TYPES[type].className)}>{PRIVILEGE_TYPES[type].label}</span>;
}

/** Small yellow count bubble used in the navigation. */
export function CountBubble({ count, inverted }: { count: number; inverted?: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold tabular-nums",
        inverted ? "bg-brand-ink text-brand" : "bg-brand text-brand-ink",
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
