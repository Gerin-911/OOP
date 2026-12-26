import { NextResponse, type NextRequest } from "next/server";

const AUTH_SESSION_COOKIE = "ld_auth_session";
const ACTIVE_WORKSPACE_COOKIE = "ld_workspace_id";

const AUTH_GUEST_ONLY_ROUTES = ["/login", "/register"];
const PROTECTED_ROUTE_PREFIXES = ["/workspaces", "/dashboard", "/w"];

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function getAuthenticatedHomePath(workspaceId: string | undefined): string {
  const cleanId = workspaceId?.trim();
  if (cleanId && cleanId.length > 0 && !cleanId.includes("/")) {
    return `/w/${encodeURIComponent(cleanId)}/dashboard`;
  }
  return "/workspaces";
}

function redirectNoStore(target: URL): NextResponse {
  const response = NextResponse.redirect(target);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.get(AUTH_SESSION_COOKIE)?.value === "1";
  const activeWorkspaceId = request.cookies.get(ACTIVE_WORKSPACE_COOKIE)?.value;

  // Always allow OAuth callback route through without forcing redirects
  if (pathname === "/auth/github/callback") {
    return NextResponse.next();
  }

  if (pathname === "/") {
    const target = hasSession
      ? getAuthenticatedHomePath(activeWorkspaceId)
      : "/login";
    return redirectNoStore(new URL(target, request.url));
  }

  if (matchesPrefix(pathname, PROTECTED_ROUTE_PREFIXES)) {
    if (!hasSession) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return redirectNoStore(loginUrl);
    }
    return NextResponse.next();
  }

  if (matchesPrefix(pathname, AUTH_GUEST_ONLY_ROUTES)) {
    if (hasSession) {
      const target = getAuthenticatedHomePath(activeWorkspaceId);
      return redirectNoStore(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/register",
    "/auth/github/callback",
    "/workspaces/:path*",
    "/dashboard/:path*",
    "/w/:path*",
  ],
};
