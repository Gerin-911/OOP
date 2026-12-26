import {
  createApiClient,
  createLivingDocsServices,
  type AuthTokenManager,
} from "@livingdocs/shared";
import {
  clearAuthSession,
  getAccessToken,
  getRefreshToken,
  saveAuthTokens,
} from "./auth-storage";
import { env } from "./env";
import { isPublicAuthPath } from "./redirect";

const webTokenManager: AuthTokenManager = {
  getAccessToken: () => getAccessToken(),
  getRefreshToken: () => getRefreshToken(),
  setTokens: (tokens) => {
    saveAuthTokens(tokens);
  },
  clearTokens: () => {
    clearAuthSession();
  },
  onUnauthorized: () => {
    clearAuthSession();

    if (typeof window === "undefined") {
      return;
    }

    const currentPath = window.location.pathname;
    if (isPublicAuthPath(currentPath)) {
      return;
    }

    const fullPath = `${currentPath}${window.location.search}`;
    const loginUrl = `/login?next=${encodeURIComponent(fullPath)}`;
    window.location.replace(loginUrl);
  },
};

export const webApiClient = createApiClient({
  baseUrl: env.apiBaseUrl,
  tokenManager: webTokenManager,
});

export const services = createLivingDocsServices(webApiClient);
