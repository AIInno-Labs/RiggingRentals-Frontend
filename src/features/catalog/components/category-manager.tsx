"use client";

import { useState, useTransition } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog } from "@/features/super-admin/components/common/overlays";
import { deleteCategoryAction } from "@/features/catalog/fleet-admin-actions";
import { CategoryFormDialog } from "@/features/catalog/components/fleet-modals";

export type CategoryRow = { id: string; name: string; sortOrder: number; modelCount: number };

/** Equipment categories (backend /equipment-categories): rename, reorder, delete. Adding is in the page toolbar. */
export function CategoryManager({ categories }: { categories: CategoryRow[] }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [deleting, setDeleting] = useState<CategoryRow | null>(null);

  function confirmDelete() {
    if (!deleting) return;
    const row = deleting;
    start(async () => {
      const result = await deleteCategoryAction(row.id);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(`Category ${row.name} deleted`);
      setDeleting(null);
    });
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Category</TableHead>
            <TableHead className="w-28">Order</TableHead>
            <TableHead className="w-28">Models</TableHead>
            <TableHead className="w-[1%]" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {categories.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="py-10 text-center text-zinc-500">
                No categories yet. They&apos;re also created automatically when you save a model.
              </TableCell>
            </TableRow>
          ) : (
            categories.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-semibold text-brand-ink">{c.name}</TableCell>
                <TableCell className="tabular-nums text-zinc-600">{c.sortOrder}</TableCell>
                <TableCell>
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-zinc-100 px-2 text-[12px] font-bold text-zinc-600 tabular-nums">
                    {c.modelCount}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <RowButton onClick={() => setEditing(c)}>
                      <Pencil aria-hidden className="size-3.5" />
                      Rename
                    </RowButton>
                    <RowButton
                      danger
                      disabled={c.modelCount > 0}
                      title={c.modelCount > 0 ? "Move or delete its models first" : `Delete ${c.name}`}
                      onClick={() => setDeleting(c)}
                    >
                      <Trash2 aria-hidden className="size-3.5" />
                      Delete
                    </RowButton>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <CategoryFormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        category={editing ?? undefined}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete category?"
        body={
          <>
            <strong>{deleting?.name}</strong> will be removed from the catalog.
          </>
        }
        confirmLabel="Delete"
        destructive
        pending={pending}
        onConfirm={confirmDelete}
      />
    </>
  );
}

/** Small text button for table rows; `danger` is red (delete). */
export function RowButton({
  danger,
  className,
  ...props
}: React.ComponentProps<"button"> & { danger?: boolean }) {
  return (
    <button
      type="button"
      className={[
        "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        danger ? "text-[#b42318] hover:bg-red-50" : "text-brand-ink hover:bg-zinc-100",
        className ?? "",
      ].join(" ")}
      {...props}
    />
  );
}
