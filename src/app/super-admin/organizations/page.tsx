"use client";

import { clientPage } from "@/lib/data/client-page";
import { OrganizationsSkeleton } from "@/features/super-admin/components/common/skeletons";
import { superAdminApi } from "@/features/super-admin/api";
import { OrganizationsTable } from "@/features/super-admin/components/organizations/organizations-table";
import { QUERY } from "@/features/super-admin/constants/routes";
import { firstParam, parseStatus } from "@/features/super-admin/lib/search-params";

async function OrganizationsPage({ searchParams }: PageProps<"/super-admin/organizations">) {
  const sp = await searchParams;
  const filters = { q: firstParam(sp, QUERY.search), status: parseStatus(sp) };
  const [organizations, options] = await Promise.all([
    superAdminApi.listOrganizations(filters),
    superAdminApi.listOrganizationOptions(),
  ]);
  return (
    <OrganizationsTable
      organizations={organizations}
      total={options.length}
      openCreateOnLoad={firstParam(sp, QUERY.create) === "1"}
      filters={filters}
    />
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(OrganizationsPage, { fallback: <OrganizationsSkeleton /> });
