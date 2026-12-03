import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Small spinning icon for buttons and inline waits. Hidden from screen readers; pair it with text. */
export function Spinner({ className }: { className?: string }) {
  return <Loader2 aria-hidden className={cn("size-4 shrink-0 animate-spin", className)} />;
}

/** Button content that swaps in a spinner while `pending`, keeping the label so the width stays put. */
export function PendingLabel({ pending, children }: { pending?: boolean; children: ReactNode }) {
  return (
    <>
      {pending ? <Spinner /> : null}
      {children}
    </>
  );
}
