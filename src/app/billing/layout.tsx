import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { getServerProfile } from "@/features/rbac/server-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";

/** Finance shell. Reads the session cookies only; pages load their data in the browser. */
export default async function BillingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getServerProfile();
  if (!profile) redirect(SIGN_OUT_HREF);

  return (
    <PortalShell
      title="Finance desk"
      role={profile.role}
      fullName={profile.full_name}
      privileges={profile.privileges}
    >
      {children}
    </PortalShell>
  );
}
