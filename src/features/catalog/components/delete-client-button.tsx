"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/features/super-admin/components/common/overlays";
import { SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { deleteClientAction } from "@/features/catalog/fleet-admin-actions";

/** Removes a client (backend soft delete: the record is kept but hidden). */
export function DeleteClientButton({ clientId, companyName }: { clientId: string; companyName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function confirm() {
    start(async () => {
      const result = await deleteClientAction(clientId);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`${companyName} deleted`);
      setOpen(false);
      router.push("/clients");
      router.refresh();
    });
  }

  return (
    <>
      <Button variant="outline" className={SA_BUTTON.danger} onClick={() => setOpen(true)}>
        Delete customer
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete customer?"
        body={
          <>
            <strong>{companyName}</strong> will be removed from Customers and can&apos;t be picked for new quotes.
            Their past records are kept.
          </>
        }
        confirmLabel="Delete"
        destructive
        pending={pending}
        onConfirm={confirm}
      />
    </>
  );
}
