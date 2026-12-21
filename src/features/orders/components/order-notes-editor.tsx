"use client";

import { useState, useTransition } from "react";
import { updateOrderNotesAction } from "@/features/orders/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { PendingLabel } from "@/components/spinner";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";

export function OrderNotesEditor({
  orderId,
  quoteNotes,
  notes,
}: {
  orderId: string;
  quoteNotes: string;
  notes: string;
}) {
  const [pending, start] = useTransition();
  const [quote, setQuote] = useState(quoteNotes);
  const [job, setJob] = useState(notes);

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await updateOrderNotesAction({
            order_id: orderId,
            quote_notes: quote,
            notes: job,
          });
          if (!result.success) toast.error(result.error.message);
          else toast.success("Notes saved");
        });
      }}
    >
      <div className="grid gap-1">
        <Label htmlFor="quote_notes" className="font-medium text-brand-ink">Quote notes</Label>
        <p className="text-[13px] text-zinc-500">Shown on the quotation PDF (and picking slip if set).</p>
        <Textarea
          id="quote_notes"
          value={quote}
          onChange={(e) => setQuote(e.target.value)}
          rows={3}
          className="rounded-lg bg-white px-3.5 py-2.5 text-[15px]"
          placeholder="Delivery window, cert requirements, site access…"
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="job_notes" className="font-medium text-brand-ink">Workshop / job notes</Label>
        <p className="text-[13px] text-zinc-500">Internal notes for operations and the picking slip.</p>
        <Textarea
          id="job_notes"
          value={job}
          onChange={(e) => setJob(e.target.value)}
          rows={2}
          className="rounded-lg bg-white px-3.5 py-2.5 text-[15px]"
          placeholder="Pack notes, special handling…"
        />
      </div>
      <Button type="submit" variant="outline" disabled={pending} className={`${SA_BUTTON.outline} w-fit justify-self-end`}>
        <PendingLabel pending={pending}>Save notes</PendingLabel>
      </Button>
    </form>
  );
}
