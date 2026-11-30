import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { getServerProfile } from "@/features/rbac/server-profile";
import { portalTitleForRole } from "@/features/rbac/portal-nav";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";

/** Rental desk shell. Reads the session cookies only; pages load their data in the browser. */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getServerProfile();
  if (!profile) redirect(SIGN_OUT_HREF);

  return (
    <PortalShell
      title={portalTitleForRole(profile.role)}
      role={profile.role}
      fullName={profile.full_name}
      privileges={profile.privileges}
    >
      {children}
    </PortalShell>
  );
}
