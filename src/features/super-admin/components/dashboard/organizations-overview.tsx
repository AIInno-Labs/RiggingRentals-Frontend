"use client";

import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActiveBadge } from "@/features/super-admin/components/common/badges";
import { ClickableRow } from "@/features/super-admin/components/common/clickable-row";
import { EmptyState, Panel, PanelHeader, StackedCell, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { useOrganizationControls } from "@/features/super-admin/components/organizations/use-organization-controls";
import { COPY } from "@/features/super-admin/constants/copy";
import { SA_ROUTES } from "@/features/super-admin/constants/routes";
import type { OrganizationSummary } from "@/features/super-admin/types";

const T = COPY.dashboard.table;

/** Overview table of organizations; a row opens the organization side panel. */
export function OrganizationsOverview({ organizations }: { organizations: OrganizationSummary[] }) {
  const controls = useOrganizationControls();

  return (
    <Panel>
      <PanelHeader
        title={T.title}
        subtitle={T.subtitle}
        actions={
          <Link href={SA_ROUTES.organizations} className="px-2 text-[15px] font-semibold text-brand-ink hover:underline">
            {T.open}
          </Link>
        }
      />
      <TableFrame>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{T.columns.organization}</TableHead>
              <TableHead>{T.columns.state}</TableHead>
              <TableHead>{T.columns.admin}</TableHead>
              <TableHead>{T.columns.overrides}</TableHead>
              <TableHead>{T.columns.customEmails}</TableHead>
              <TableHead>{T.columns.status}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {organizations.length ? (
              organizations.map((o) => (
                <ClickableRow key={o.id} onOpen={() => controls.openDetails(o.id)} dimmed={!o.active} label={`${COPY.common.open} ${o.name}`}>
                  <TableCell>
                    <StackedCell primary={o.name} secondary={o.code} />
                  </TableCell>
                  <TableCell>{o.state}</TableCell>
                  <TableCell>
                    <StackedCell primary={o.admin.name} secondary={o.admin.email} />
                  </TableCell>
                  <TableCell className="tabular-nums">{o.parameterOverrideCount}</TableCell>
                  <TableCell className="tabular-nums">{o.customEmailCount}</TableCell>
                  <TableCell>
                    <ActiveBadge active={o.active} />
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
      </TableFrame>
      {controls.overlays}
    </Panel>
  );
}
