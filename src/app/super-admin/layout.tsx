import type { Metadata } from "next";
import { getServerDisplayName } from "@/features/rbac/server-profile";
import { SuperAdminShell } from "@/features/super-admin/components/shell/super-admin-shell";
import { COPY } from "@/features/super-admin/constants/copy";

export const metadata: Metadata = {
  title: `${COPY.shell.title} · Rigging Rentals`,
  robots: { index: false, follow: false },
};

/**
 * Super Admin area. The middleware only lets in requests carrying a valid
 * session cookie (set by the shared /login page). Pages and sidebar counts
 * load in the browser; if the backend rejects the session, the API client
 * signs out and returns to /login.
 */
export default async function SuperAdminLayout({ children }: LayoutProps<"/super-admin">) {
  const name = await getServerDisplayName();
  return <SuperAdminShell userName={name || COPY.shell.title}>{children}</SuperAdminShell>;
}
