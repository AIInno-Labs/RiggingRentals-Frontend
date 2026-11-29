import { loginSchema } from "@/features/auth/schemas";
import { signInBackendUser } from "@/features/super-admin/auth/sign-in";
import { SUPER_ADMIN_BASE } from "@/features/super-admin/constants/routes";
import { clearSession } from "@/lib/api/browser-session";
import { fail, ok, type ActionResult } from "@/lib/actions/result";

/**
 * One login page for everyone, run in the browser against the Rigg Rental API
 * (POST /auth/authenticate):
 *  1. the platform Super Admin lands on /super-admin;
 *  2. an organization user lands on their rental desk home.
 */
export async function login(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid input");
  }

  const backend = await signInBackendUser(parsed.data.email, parsed.data.password);
  if (backend.status === "super-admin") return ok({ redirectTo: SUPER_ADMIN_BASE });
  if (backend.status === "organization") return ok({ redirectTo: backend.redirectTo });
  if (backend.status === "unavailable") {
    return fail("UNAVAILABLE", "Sign-in isn't possible right now. Please try again later.");
  }

  clearSession();
  return fail("AUTH_ERROR", "Incorrect email or password.");
}
