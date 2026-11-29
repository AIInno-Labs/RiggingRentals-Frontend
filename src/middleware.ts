import { NextResponse, type NextRequest } from "next/server";
import {
  canAccessPath,
  homePathForRole,
  legacyDeskPath,
} from "@/features/rbac/route-access";
import { isAppRole, type AppRole } from "@/features/rbac/types";
import { SA_SESSION_COOKIE, isTokenFresh } from "@/features/super-admin/auth/session-cookie";

const PUBLIC_PATHS = new Set(["/login", "/unauthorized"]);
const ROLE_COOKIE = "rr_role";

function portalRole(request: NextRequest): AppRole | null {
  const token = request.cookies.get(SA_SESSION_COOKIE)?.value;
  const role = request.cookies.get(ROLE_COOKIE)?.value;
  if (!token || !isTokenFresh(token) || !role || !isAppRole(role)) return null;
  return role;
}

/** Next metadata routes are extensionless and must stay public for crawlers/WhatsApp. */
function isPublicAssetPath(pathname: string) {
  return (
    pathname === "/icon" ||
    pathname === "/apple-icon" ||
    pathname === "/opengraph-image" ||
    pathname === "/twitter-image" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/icon?") ||
    pathname.startsWith("/apple-icon?") ||
    pathname.startsWith("/opengraph-image?") ||
    pathname.startsWith("/twitter-image?")
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.includes(".") ||
    isPublicAssetPath(pathname)
  ) {
    return NextResponse.next();
  }

  // Old /admin/... links (bookmarks, emails) moved to the root: /admin/leads → /leads.
  const legacy = legacyDeskPath(pathname);
  if (legacy) {
    const url = request.nextUrl.clone();
    url.pathname = legacy;
    return NextResponse.redirect(url, 308);
  }

  // Organization users share this JWT cookie with Super Admin, and also carry
  // the portal role cookie. Super Admin has the token only.
  if (pathname === "/super-admin" || pathname.startsWith("/super-admin/")) {
    const token = request.cookies.get(SA_SESSION_COOKIE)?.value;
    const ops = portalRole(request);
    if (ops) {
      const url = request.nextUrl.clone();
      url.pathname = homePathForRole(ops);
      url.search = "";
      return NextResponse.redirect(url);
    }
    if (token && isTokenFresh(token)) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", pathname);
    const res = NextResponse.redirect(url);
    if (token) res.cookies.delete(SA_SESSION_COOKIE);
    return res;
  }
  // Its Route Handlers check the session themselves (sign-out must work without one).
  if (pathname.startsWith("/api/super-admin/")) {
    return NextResponse.next();
  }

  const role = portalRole(request);
  const isPublic = PUBLIC_PATHS.has(pathname);

  // Platform Super Admin (token, no portal role) opening / → their own area.
  if (!role && pathname === "/") {
    const token = request.cookies.get(SA_SESSION_COOKIE)?.value;
    if (token && isTokenFresh(token)) {
      const url = request.nextUrl.clone();
      url.pathname = "/super-admin";
      return NextResponse.redirect(url);
    }
  }

  if (!role) {
    // Not signed in (or the backend token expired): only public pages.
    if (isPublic) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname !== "/") url.searchParams.set("next", pathname);
    const res = NextResponse.redirect(url);
    res.cookies.delete(ROLE_COOKIE);
    return res;
  }

  // Signed in: /login goes home; / is the home page for roles that have one
  // (Org Admin, Sales), others go to their section (Workshop, Billing).
  const home = homePathForRole(role);
  if (pathname === "/login" || (pathname === "/" && home !== "/")) {
    const url = request.nextUrl.clone();
    url.pathname = home;
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (!canAccessPath(role, pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/unauthorized";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|icon|apple-icon|opengraph-image|twitter-image|manifest.webmanifest|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
