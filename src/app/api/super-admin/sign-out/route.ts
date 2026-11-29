import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIES } from "@/lib/api/browser-session";

/**
 * Ends the session (Super Admin or organization user) by clearing the session
 * cookies, then goes to the login page. No backend call. Used by sign-out
 * links and when a session is no longer valid.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const res = NextResponse.redirect(url);
  for (const name of SESSION_COOKIES) res.cookies.delete(name);
  return res;
}
