const DEFAULT_API_BASE_URL = "http://localhost:8080/api/v1";

export const env = {
  apiBaseUrl:
    process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL,
  githubClientId: process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID?.trim() || "",
  githubRedirectUri: process.env.NEXT_PUBLIC_GITHUB_REDIRECT_URI?.trim() || "",
  githubAppSlug: process.env.NEXT_PUBLIC_GITHUB_APP_SLUG?.trim() || "",
} as const;

/**
 * Resolves the GitHub OAuth redirect URI using NEXT_PUBLIC_GITHUB_REDIRECT_URI
 * or falls back to `${window.location.origin}/auth/github/callback` in the browser.
 */
export function resolveGithubRedirectUri(): string {
  if (env.githubRedirectUri) {
    return env.githubRedirectUri;
  }
  if (typeof window !== "undefined") {
    return `${window.location.origin}/auth/github/callback`;
  }
  return "/auth/github/callback";
}

/**
 * Resolves the GitHub App installation URL if NEXT_PUBLIC_GITHUB_APP_SLUG is configured.
 */
export function resolveGithubAppInstallUrl(): string | null {
  if (!env.githubAppSlug) {
    return null;
  }
  return `https://github.com/apps/${encodeURIComponent(env.githubAppSlug)}/installations/new`;
}
