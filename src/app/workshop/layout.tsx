import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { getServerProfile } from "@/features/rbac/server-profile";
import { SIGN_OUT_HREF } from "@/features/super-admin/constants/routes";

/** Workshop shell. Reads the session cookies only; badges and pages load in the browser. */
export default async function WorkshopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getServerProfile();
  if (!profile) redirect(SIGN_OUT_HREF);

  return (
    <PortalShell
      title="Workshop floor"
      role={profile.role}
      fullName={profile.full_name}
      privileges={profile.privileges}
      workshopBadges
    >
      {children}
    </PortalShell>
  );
}
