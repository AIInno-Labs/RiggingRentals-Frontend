"use client";

import { clientPage } from "@/lib/data/client-page";
import { DashboardSkeleton } from "@/features/super-admin/components/common/skeletons";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { superAdminApi } from "@/features/super-admin/api";
import { PageHeader, SA_BUTTON } from "@/features/super-admin/components/common/layout-parts";
import { OrganizationsOverview } from "@/features/super-admin/components/dashboard/organizations-overview";
import { StatTile } from "@/features/super-admin/components/dashboard/stat-tile";
import { COPY } from "@/features/super-admin/constants/copy";
import { SA_ROUTES } from "@/features/super-admin/constants/routes";

const T = COPY.dashboard;

async function SuperAdminDashboardPage() {
  const [summary, organizations] = await Promise.all([superAdminApi.getDashboardSummary(), superAdminApi.listOrganizations()]);
  const gaps = summary.missingParameters;
  const links: [string, string][] = [
    [SA_ROUTES.privileges, T.links.privileges],
    [SA_ROUTES.parameters, T.links.parameters],
    [SA_ROUTES.notifications, T.links.emails],
  ];

  return (
    <>
      <PageHeader
        eyebrow={T.eyebrow}
        title={T.title}
        description={T.description}
        actions={links.map(([href, label]) => (
          <Button key={href} asChild variant="outline" className={SA_BUTTON.outline}>
            <Link href={href}>{label}</Link>
          </Button>
        ))}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <StatTile
          label={T.tiles.organizations}
          value={summary.organizations.active}
          hint={T.tiles.organizationsHint(summary.organizations.inactive, summary.organizations.total)}
          href={SA_ROUTES.organizations}
        />
        <StatTile
          label={T.tiles.privileges}
          value={summary.privileges.active}
          hint={T.tiles.privilegesHint(summary.privileges.inactive)}
          href={SA_ROUTES.privileges}
        />
        <StatTile
          label={T.tiles.services}
          value={`${summary.services.enabled.length} / ${summary.services.total}`}
          hint={summary.services.enabled.join(" · ") || T.tiles.servicesNone}
          href={SA_ROUTES.parameters}
        />
        <StatTile
          label={T.tiles.overrides}
          value={summary.parameterOverrides.total}
          hint={T.tiles.overridesHint(summary.parameterOverrides.organizations, gaps)}
          href={SA_ROUTES.parameters}
          tone={gaps ? "alert" : undefined}
        />
        <StatTile
          label={T.tiles.emails}
          value={`${summary.emails.on} / ${summary.emails.total}`}
          hint={T.tiles.emailsHint(summary.emails.customisedOrganizations)}
          href={SA_ROUTES.notifications}
        />
      </div>
      <OrganizationsOverview organizations={organizations} />
    </>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(SuperAdminDashboardPage, { fallback: <DashboardSkeleton /> });
