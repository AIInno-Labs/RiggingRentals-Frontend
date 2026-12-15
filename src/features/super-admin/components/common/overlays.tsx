"use client";

import type { FormEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { PendingLabel } from "@/components/spinner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { FormError } from "@/features/super-admin/components/common/form-parts";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { COPY } from "@/features/super-admin/constants/copy";
import { cn } from "@/lib/utils";

/** Roomier inputs and selects inside dialogs and side panels. */
const CONTROLS =
  "[&_[data-slot=input]]:h-10 [&_[data-slot=input]]:bg-white [&_[data-slot=input]]:px-3 [&_[data-slot=input]]:text-[15px] [&_select]:h-10 [&_select]:px-3 [&_select]:text-[15px] [&_textarea]:text-[15px]";

const SOLID_DANGER = "h-10 rounded-lg bg-[#b42318] px-4 text-sm font-semibold text-white hover:bg-[#912018]";

/**
 * Dialog wrapping a form: fixed header and footer, scrolling body.
 * `onSubmit` receives the form's FormData; native validation is turned off so
 * every rule is enforced (and worded) by the Zod schemas.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  error,
  pending,
  submitLabel,
  onSubmit,
  footerStart,
  destructive,
  wide,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: ReactNode;
  error: string | null;
  pending: boolean;
  submitLabel: string;
  onSubmit: (data: FormData) => void;
  /** Extra buttons on the left of the footer. */
  footerStart?: ReactNode;
  /** Red submit button (cancel, undo, reject). */
  destructive?: boolean;
  /** Wider dialog for forms with a table inside (e.g. kit items). */
  wide?: boolean;
  children: ReactNode;
}) {
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit(new FormData(e.currentTarget));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[90vh] flex-col gap-0 overflow-clip rounded-2xl border-zinc-200 p-0 shadow-[0_24px_64px_rgba(17,17,17,0.18)]",
          wide ? "sm:max-w-[880px]" : "sm:max-w-[600px]",
        )}
      >
        <form noValidate onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className="gap-1.5 border-b border-zinc-200 px-7 pt-6 pr-14 pb-5 text-left">
            <span aria-hidden className="mb-1 block h-1 w-10 rounded-full bg-brand" />
            <DialogTitle className="font-display text-[28px] leading-tight font-semibold tracking-tight text-brand-ink">{title}</DialogTitle>
            <DialogDescription className={cn("flex flex-wrap items-center gap-2 text-sm text-zinc-500", !subtitle && "sr-only")}>
              {subtitle ?? title}
            </DialogDescription>
          </DialogHeader>
          <div className={cn("min-h-0 flex-1 overflow-y-auto px-7 py-6", CONTROLS)}>
            <FormError message={error} />
            {children}
          </div>
          <DialogFooter className="m-0 flex-wrap gap-2 rounded-none border-t border-zinc-200 bg-white px-7 py-4 sm:justify-end">
            {footerStart}
            {footerStart ? <span className="hidden flex-1 sm:block" /> : null}
            <Button type="button" variant="outline" className={SA_BUTTON.outline} onClick={() => onOpenChange(false)}>
              {COPY.common.cancel}
            </Button>
            <Button type="submit" className={destructive ? SOLID_DANGER : SA_BUTTON.dark} disabled={pending}>
              <PendingLabel pending={pending}>{submitLabel}</PendingLabel>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Small yes/no confirmation. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  destructive,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="gap-5 rounded-2xl border-zinc-200 p-7 sm:max-w-[460px]">
        <DialogHeader className="gap-2 text-left">
          <DialogTitle className="font-display text-[26px] leading-tight font-semibold text-brand-ink">{title}</DialogTitle>
          <DialogDescription className="text-[15px] text-zinc-600">{body}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button variant="outline" className={SA_BUTTON.outline} onClick={() => onOpenChange(false)}>
            {COPY.common.cancel}
          </Button>
          <Button className={destructive ? SOLID_DANGER : SA_BUTTON.dark} disabled={pending} onClick={onConfirm}>
            <PendingLabel pending={pending}>{confirmLabel}</PendingLabel>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Right-hand detail panel opened by clicking a list row. */
export function SidePanel({
  open,
  onOpenChange,
  title,
  subtitle,
  footer,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 border-zinc-200 bg-white sm:max-w-[500px]">
        <SheetHeader className="gap-2 border-b border-zinc-200 px-7 pt-7 pr-14 pb-5">
          <span aria-hidden className="mb-1 block h-1 w-10 rounded-full bg-brand" />
          <SheetTitle className="font-display text-[30px] leading-tight font-semibold tracking-tight text-brand-ink">{title}</SheetTitle>
          <SheetDescription className={cn("flex flex-wrap items-center gap-2 text-sm text-zinc-500", !subtitle && "sr-only")}>
            {subtitle ?? title}
          </SheetDescription>
        </SheetHeader>
        <div className={cn("min-h-0 flex-1 overflow-y-auto px-7 py-6", CONTROLS)}>{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 bg-white px-7 py-4">{footer}</div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
