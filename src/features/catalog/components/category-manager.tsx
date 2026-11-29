"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/features/super-admin/components/common/overlays";
import { deleteCategoryAction, saveCategoryAction } from "@/features/catalog/fleet-admin-actions";

export type CategoryRow = { id: string; name: string; sortOrder: number; modelCount: number };

/** Equipment categories (backend /equipment-categories): add, rename, reorder, delete. */
export function CategoryManager({ categories }: { categories: CategoryRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CategoryRow | null>(null);

  function save(input: { id?: string; name: string; sortOrder: number }, done?: () => void) {
    start(async () => {
      const result = await saveCategoryAction(input);
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(input.id ? "Category saved" : "Category added");
      done?.();
      router.refresh();
    });
  }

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
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          save(
            { name: String(fd.get("name") ?? ""), sortOrder: Number(fd.get("sortOrder") ?? 0) || 0 },
            () => form.reset(),
          );
        }}
      >
        <div className="grid min-w-[14rem] flex-1 gap-1">
          <label htmlFor="new-category" className="text-sm font-medium">
            New category
          </label>
          <Input id="new-category" name="name" placeholder="e.g. Hoisting" disabled={pending} />
        </div>
        <div className="grid w-24 gap-1">
          <label htmlFor="new-category-order" className="text-sm font-medium">
            Order
          </label>
          <Input id="new-category-order" name="sortOrder" type="number" min={0} defaultValue={0} disabled={pending} />
        </div>
        <Button type="submit" size="sm" disabled={pending}>
          Add category
        </Button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Category</TableHead>
              <TableHead className="w-24">Order</TableHead>
              <TableHead className="w-24">Models</TableHead>
              <TableHead className="w-[1%]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  No categories yet. They&apos;re also created automatically when you save a model.
                </TableCell>
              </TableRow>
            ) : (
              categories.map((c) =>
                editingId === c.id ? (
                  <TableRow key={c.id}>
                    <TableCell colSpan={4}>
                      <form
                        className="flex flex-wrap items-center gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const fd = new FormData(e.currentTarget);
                          save(
                            {
                              id: c.id,
                              name: String(fd.get("name") ?? ""),
                              sortOrder: Number(fd.get("sortOrder") ?? 0) || 0,
                            },
                            () => setEditingId(null),
                          );
                        }}
                      >
                        <Input
                          name="name"
                          defaultValue={c.name}
                          className="min-w-[12rem] flex-1"
                          aria-label="Category name"
                          disabled={pending}
                        />
                        <Input
                          name="sortOrder"
                          type="number"
                          min={0}
                          defaultValue={c.sortOrder}
                          className="w-24"
                          aria-label="Order"
                          disabled={pending}
                        />
                        <Button type="submit" size="sm" disabled={pending}>
                          Save
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                      </form>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell>{c.sortOrder}</TableCell>
                    <TableCell>{c.modelCount}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1.5">
                        <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(c.id)}>
                          Rename
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={c.modelCount > 0}
                          title={c.modelCount > 0 ? "Move or delete its models first" : undefined}
                          onClick={() => setDeleting(c)}
                        >
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ),
              )
            )}
          </TableBody>
        </Table>
      </div>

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
    </div>
  );
}
