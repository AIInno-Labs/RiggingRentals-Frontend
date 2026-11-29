import { fail, type ActionResult } from "@/lib/actions/result";

/**
 * For rental desk actions whose backend endpoint doesn't exist yet.
 * Gives the user a plain error; each caller is marked `TODO(backend)` with the
 * endpoint it will call. Search for `TODO(backend)` to see what's pending.
 */
export function notAvailable<T = never>(action: string): ActionResult<T> {
  return fail("NOT_AVAILABLE", `${action} isn't possible right now. Please try again later.`);
}
