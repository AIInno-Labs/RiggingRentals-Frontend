"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActiveBadge, CodeBadge } from "@/features/super-admin/components/common/badges";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { EmptyState, PageHeader, Panel, SA_BUTTON, StackedCell, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { UrlSearchInput, UrlStatusSelect, useUrlParams } from "@/features/super-admin/components/common/url-filters";
import { useOrganizationControls } from "@/features/super-admin/components/organizations/use-organization-controls";
import { COPY } from "@/features/super-admin/constants/copy";
import { STATE_TIME_ZONES } from "@/features/super-admin/constants/domain";
import { QUERY } from "@/features/super-admin/constants/routes";
import type { OrganizationFilters, OrganizationSummary } from "@/features/super-admin/types";
import { cn } from "@/lib/utils";

const T = COPY.organizations;
const SMALL = "h-8 px-3 text-[13px]";

/** Organizations page body: filters, the full-width list, and the side panel / dialogs. */
export function OrganizationsTable({
  organizations,
  total,
  openCreateOnLoad,
}: {
  organizations: OrganizationSummary[];
  total: number;
  /** Set when arriving from the header's "Add organization" button. */
  openCreateOnLoad: boolean;
  /** Current URL filters (the page already applied them). */
  filters?: OrganizationFilters;
}) {
  const controls = useOrganizationControls();
  const { update } = useUrlParams();
  const rows = organizations;

  // Open the create dialog once, then drop ?new=1 so a refresh doesn't reopen it.
  useEffect(() => {
    if (!openCreateOnLoad) return;
    controls.openCreate();
    update({ [QUERY.create]: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateOnLoad]);

  return (
    <>
      <PageHeader
        title={T.title}
        description={T.description}
        actions={
          <Button className={SA_BUTTON.primary} onClick={controls.openCreate}>
            {T.create}
          </Button>
        }
      />
      <Panel>
        <div className="flex flex-wrap items-end gap-3 px-6 pt-6 pb-4">
          <div className="grid min-w-0 flex-[1_1_320px] gap-2">
            <Label htmlFor="org-search" className="text-sm font-medium text-brand-ink">
              {T.search}
            </Label>
            <UrlSearchInput
              id="org-search"
              placeholder={T.searchPlaceholder}
              ariaLabel={T.searchLabel}
              className="h-10 max-w-none flex-none bg-white px-3 text-[15px]"
            />
          </div>
          <div className="grid w-full gap-2 sm:w-[240px]">
            <span className="text-sm font-medium text-brand-ink">{COPY.common.statusLabel}</span>
            <UrlStatusSelect className="h-10 w-full px-3 text-[15px]" />
          </div>
        </div>
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[90px]">{T.columns.code}</TableHead>
                <TableHead>{T.columns.organization}</TableHead>
                <TableHead>{T.columns.address}</TableHead>
                <TableHead>{T.columns.admin}</TableHead>
                <TableHead>{T.columns.status}</TableHead>
                <TableHead>
                  <span className="sr-only">{T.columns.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length ? (
                rows.map((o) => (
                  <ClickableRow
                    key={o.id}
                    onOpen={() => controls.openDetails(o.id)}
                    dimmed={!o.active}
                    label={`${COPY.common.open} ${o.name}`}
                  >
                    <TableCell>
                      <CodeBadge code={o.code} />
                    </TableCell>
                    <TableCell>
                      <StackedCell primary={o.name} secondary={`${o.state} · ${STATE_TIME_ZONES[o.state]}`} />
                    </TableCell>
                    <TableCell className="max-w-[340px]">
                      <StackedCell
                        primary={<span className="font-normal">{o.address || COPY.common.none}</span>}
                        secondary={[o.phone, o.email].filter(Boolean).join(" · ") || undefined}
                      />
                    </TableCell>
                    <TableCell>
                      <StackedCell primary={o.admin.name} secondary={o.admin.email} />
                    </TableCell>
                    <TableCell>
                      <ActiveBadge active={o.active} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex gap-2">
                        <Button variant="outline" className={cn(SA_BUTTON.outline, SMALL)} onClick={() => controls.openEdit(o)}>
                          {COPY.common.edit}
                        </Button>
                        <Button
                          variant="outline"
                          className={cn(o.active ? SA_BUTTON.danger : SA_BUTTON.primary, SMALL)}
                          disabled={controls.pending}
                          onClick={() => controls.toggleActive(o)}
                        >
                          {o.active ? COPY.common.deactivate : COPY.common.activate}
                        </Button>
                      </div>
                    </TableCell>
                  </ClickableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState>{T.empty}</EmptyState>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <p className="mt-4 text-sm text-zinc-500">{T.showing(rows.length, total)}</p>
        </TableFrame>
      </Panel>
      {controls.overlays}
    </>
  );
}
