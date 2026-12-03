"use client";

import { clientPage, pageRedirect } from "@/lib/data/client-page";
import { SettingsPageSkeleton } from "@/features/super-admin/components/common/skeletons";
import { getCurrentProfile } from "@/features/rbac/get-current-profile";
import { listOrgParameters, type OrgParameter } from "@/features/ops/api/org-admin-api";
import { OrgParameters, type OrgParameterView } from "@/features/org-admin/components/org-parameters";
import { PARAMETER_GROUPS, parameterDefinition } from "@/features/super-admin/constants/parameter-catalog";
import { maskValue } from "@/features/super-admin/lib/parameter-values";

const BACKEND_TYPE_TO_VIEW: Record<string, OrgParameterView["type"]> = {
  BOOLEAN: "boolean",
  INTEGER: "number",
  SECRET: "secret",
};

/** Labels and input types come from the Super Admin parameter catalog; secrets never reach the browser. */
function toView(p: OrgParameter): OrgParameterView {
  const def = parameterDefinition(p.name);
  const group = PARAMETER_GROUPS.find((g) => g.items.some((i) => i.key === p.name));
  const type: OrgParameterView["type"] = def
    ? def.type === "url" || def.type === "email"
      ? "text"
      : def.type
    : (BACKEND_TYPE_TO_VIEW[p.type] ?? "text");
  const hasValue = p.value !== "";
  return {
    name: p.name,
    label: def?.label ?? p.name,
    group: group?.name ?? "Other",
    hint: def?.hint ?? p.description,
    type,
    options: def?.options ?? [],
    value: type === "secret" ? (maskValue(p.value) ?? "") : type === "boolean" ? String(p.value.trim().toLowerCase() === "true") : p.value,
    hasValue,
    inherited: p.inherited,
  };
}

async function OrganizationParametersPage() {
  const profile = await getCurrentProfile();
  if (profile?.role !== "super_admin") pageRedirect("/unauthorized");
  const parameters = (await listOrgParameters()).map(toView);
  return <OrgParameters parameters={parameters} />;
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(OrganizationParametersPage, { fallback: <SettingsPageSkeleton /> });
