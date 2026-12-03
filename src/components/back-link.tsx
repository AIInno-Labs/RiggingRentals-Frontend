"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/**
 * "← Back": returns to the previous page when there is one (so it goes back to
 * whichever list you came from), otherwise to `fallback` (e.g. a page opened
 * from a bookmark or a new tab).
 */
export function BackLink({ fallback, label = "Back" }: { fallback: string; label?: string }) {
  const router = useRouter();
  return (
    <Link
      href={fallback}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (window.history.length > 1) {
          e.preventDefault();
          router.back();
        }
      }}
      className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 hover:text-brand-ink"
    >
      <ArrowLeft className="size-4" /> {label}
    </Link>
  );
}
