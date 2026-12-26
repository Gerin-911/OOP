import type { AuthTokens, Role, Workspace } from "@livingdocs/shared";

export const AUTH_SESSION_COOKIE = "ld_auth_session";
export const ACTIVE_WORKSPACE_COOKIE = "ld_workspace_id";

const ACCESS_TOKEN_KEY = "ld_access_token";
const REFRESH_TOKEN_KEY = "ld_refresh_token";
const ACTIVE_WORKSPACE_ID_KEY = "ld_active_workspace_id";
const ACTIVE_WORKSPACE_SNAPSHOT_KEY = "ld_active_workspace_snapshot";
const GITHUB_OAUTH_STATE_KEY = "ld_github_oauth_state";
const GITHUB_OAUTH_NEXT_KEY = "ld_github_oauth_next";

export const AUTH_STATE_CHANGED_EVENT = "livingdocs:auth-state-changed";

const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface WorkspaceSnapshot {
  id: string;
  name?: string;
  slug?: string;
  planTier?: Workspace["planTier"];
  role?: Role;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

function setBrowserCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (!isBrowser()) {
    return;
  }
  const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secureFlag}`;
}

function clearBrowserCookie(name: string): void {
  if (!isBrowser()) {
    return;
  }
  document.cookie = `${encodeURIComponent(
    name
  )}=; Path=/; Max-Age=0; SameSite=Lax`;
}

function emitAuthStateChanged(): void {
  if (!isBrowser()) {
    return;
  }
  window.dispatchEvent(new CustomEvent(AUTH_STATE_CHANGED_EVENT));
}

export function getAccessToken(): string | null {
  if (!isBrowser()) {
    return null;
  }
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getRefreshToken(): string | null {
  if (!isBrowser()) {
    return null;
  }
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveAuthTokens(tokens: AuthTokens): void {
  if (!isBrowser()) {
    return;
  }
  try {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
    window.localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
  } catch {
    // Ignore storage quota / privacy mode failures
  }
  setBrowserCookie(AUTH_SESSION_COOKIE, "1", SESSION_COOKIE_MAX_AGE_SECONDS);
  emitAuthStateChanged();
}

export function clearAuthSession(): void {
  if (!isBrowser()) {
    return;
  }
  try {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    window.localStorage.removeItem(ACTIVE_WORKSPACE_ID_KEY);
    window.localStorage.removeItem(ACTIVE_WORKSPACE_SNAPSHOT_KEY);
  } catch {
    // Ignore storage failures
  }
  clearBrowserCookie(AUTH_SESSION_COOKIE);
  clearBrowserCookie(ACTIVE_WORKSPACE_COOKIE);
  emitAuthStateChanged();
}

export function getActiveWorkspaceId(): string | null {
  if (!isBrowser()) {
    return null;
  }
  try {
    const stored = window.localStorage.getItem(ACTIVE_WORKSPACE_ID_KEY);
    if (stored && stored.trim().length > 0) {
      return stored.trim();
    }
  } catch {
    // Ignore storage failures
  }
  return null;
}

export function getActiveWorkspaceSnapshot(): WorkspaceSnapshot | null {
  if (!isBrowser()) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(ACTIVE_WORKSPACE_SNAPSHOT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "id" in parsed &&
      typeof (parsed as { id: unknown }).id === "string"
    ) {
      return parsed as WorkspaceSnapshot;
    }
  } catch {
    // Ignore parse/storage failures
  }
  return null;
}

export function saveActiveWorkspace(workspace: WorkspaceSnapshot): void {
  if (!isBrowser()) {
    return;
  }
  const cleanId = workspace.id.trim();
  if (!cleanId) {
    return;
  }

  const snapshot: WorkspaceSnapshot = {
    id: cleanId,
    name: workspace.name,
    slug: workspace.slug,
    planTier: workspace.planTier,
    role: workspace.role,
  };

  try {
    window.localStorage.setItem(ACTIVE_WORKSPACE_ID_KEY, cleanId);
    window.localStorage.setItem(
      ACTIVE_WORKSPACE_SNAPSHOT_KEY,
      JSON.stringify(snapshot)
    );
  } catch {
    // Ignore storage failures
  }
  setBrowserCookie(
    ACTIVE_WORKSPACE_COOKIE,
    cleanId,
    SESSION_COOKIE_MAX_AGE_SECONDS
  );
  emitAuthStateChanged();
}

export function clearActiveWorkspace(): void {
  if (!isBrowser()) {
    return;
  }
  try {
    window.localStorage.removeItem(ACTIVE_WORKSPACE_ID_KEY);
    window.localStorage.removeItem(ACTIVE_WORKSPACE_SNAPSHOT_KEY);
  } catch {
    // Ignore storage failures
  }
  clearBrowserCookie(ACTIVE_WORKSPACE_COOKIE);
  emitAuthStateChanged();
}

export function saveGithubOAuthContext(state: string, nextPath?: string): void {
  if (!isBrowser()) {
    return;
  }
  try {
    window.sessionStorage.setItem(GITHUB_OAUTH_STATE_KEY, state);
    if (nextPath) {
      window.sessionStorage.setItem(GITHUB_OAUTH_NEXT_KEY, nextPath);
    } else {
      window.sessionStorage.removeItem(GITHUB_OAUTH_NEXT_KEY);
    }
  } catch {
    // Ignore sessionStorage failures
  }
}

export function readGithubOAuthContext(): {
  state: string | null;
  nextPath: string | null;
} {
  if (!isBrowser()) {
    return { state: null, nextPath: null };
  }
  try {
    return {
      state: window.sessionStorage.getItem(GITHUB_OAUTH_STATE_KEY),
      nextPath: window.sessionStorage.getItem(GITHUB_OAUTH_NEXT_KEY),
    };
  } catch {
    return { state: null, nextPath: null };
  }
}

export function clearGithubOAuthContext(): void {
  if (!isBrowser()) {
    return;
  }
  try {
    window.sessionStorage.removeItem(GITHUB_OAUTH_STATE_KEY);
    window.sessionStorage.removeItem(GITHUB_OAUTH_NEXT_KEY);
  } catch {
    // Ignore sessionStorage failures
  }
}

export function subscribeAuthStorage(listener: () => void): () => void {
  if (!isBrowser()) {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === ACCESS_TOKEN_KEY ||
      event.key === REFRESH_TOKEN_KEY ||
      event.key === ACTIVE_WORKSPACE_ID_KEY ||
      event.key === ACTIVE_WORKSPACE_SNAPSHOT_KEY
    ) {
      listener();
    }
  };

  window.addEventListener(AUTH_STATE_CHANGED_EVENT, listener);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(AUTH_STATE_CHANGED_EVENT, listener);
    window.removeEventListener("storage", handleStorage);
  };
}
