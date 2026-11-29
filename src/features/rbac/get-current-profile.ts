import { createClient } from "@/lib/supabase/server";
import { fetchProfileViaRpc } from "@/features/rbac/fetch-profile";
import { usesRentalApi } from "@/features/ops/api/session";
import { request } from "@/features/super-admin/api/http/client";
import type { BackendUser } from "@/features/super-admin/api/rigg-rental-shared";
import { cookies } from "next/headers";
import { isAppRole, type Profile } from "@/features/rbac/types";

export async function getCurrentProfile(): Promise<Profile | null> {
  if (await usesRentalApi()) {
    try {
      const me = await request<BackendUser>("GET", "/auth/me");
      if (!me.organization || me.enabled === false) return null;
      const cached = (await cookies()).get("rr_role")?.value;
      const role = cached && isAppRole(cached) ? cached : "super_admin";
      return {
        id: String(me.id),
        full_name: me.displayName ?? me.email ?? me.username ?? "",
        role,
        is_active: true,
        created_at: "",
        updated_at: "",
      };
    } catch {
      return null;
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;
  return fetchProfileViaRpc(supabase);
}
