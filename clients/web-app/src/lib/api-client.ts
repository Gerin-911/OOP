import {
  createApiClient,
  createLivingDocsServices,
  type AuthTokenManager,
} from "@livingdocs/shared";
import { env } from "./env";

let activeTokenManager: AuthTokenManager | null = null;

/**
 * Registers a pluggable token manager for Web authentication (wired in LD-114).
 */
export function setWebTokenManager(manager: AuthTokenManager | null): void {
  activeTokenManager = manager;
}

const delegatingTokenManager: AuthTokenManager = {
  getAccessToken: () => activeTokenManager?.getAccessToken() ?? null,
  getRefreshToken: () => activeTokenManager?.getRefreshToken?.() ?? null,
  setTokens: (tokens) => activeTokenManager?.setTokens?.(tokens),
  clearTokens: () => activeTokenManager?.clearTokens?.(),
  onUnauthorized: (error) => activeTokenManager?.onUnauthorized?.(error),
};

export const webApiClient = createApiClient({
  baseUrl: env.apiBaseUrl,
  tokenManager: delegatingTokenManager,
});

export const services = createLivingDocsServices(webApiClient);
