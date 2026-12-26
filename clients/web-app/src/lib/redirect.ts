const AUTH_ONLY_PATHS = ["/login", "/register", "/auth/github/callback"];

/**
 * Sanitizes a `?next=` redirect parameter to prevent open-redirect vulnerabilities
 * and redirect loops back to auth pages.
 */
export function sanitizeNextPath(
  rawNext: string | null | undefined,
  fallback = "/workspaces"
): string {
  if (!rawNext) {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }

  const pathnameOnly = trimmed.split(/[?#]/)[0] ?? "";
  if (
    AUTH_ONLY_PATHS.some(
      (authPath) =>
        pathnameOnly === authPath || pathnameOnly.startsWith(`${authPath}/`)
    )
  ) {
    return fallback;
  }

  return trimmed;
}

export function isPublicAuthPath(pathname: string): boolean {
  return AUTH_ONLY_PATHS.some(
    (authPath) => pathname === authPath || pathname.startsWith(`${authPath}/`)
  );
}
