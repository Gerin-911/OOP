import type { LivingDocsApiClient, ServiceRequestOptions } from "../lib";
import type {
  ApiSuccessResponse,
  AuthTokens,
  GithubCallbackRequest,
  LoginRequest,
  PushTokenRequest,
  RefreshRequest,
  RegisterRequest,
  UpdateProfileRequest,
  UserProfile,
} from "../types";

export function createAuthService(client: LivingDocsApiClient) {
  return {
    /** operationId: registerUser — POST /auth/register (public) */
    registerUser(
      payload: RegisterRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<AuthTokens>> {
      return client.post<AuthTokens>("/auth/register", payload, {
        skipAuth: true,
        signal: options?.signal,
      });
    },

    /** operationId: login — POST /auth/login (public) */
    login(
      payload: LoginRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<AuthTokens>> {
      return client.post<AuthTokens>("/auth/login", payload, {
        skipAuth: true,
        signal: options?.signal,
      });
    },

    /** operationId: githubCallback — POST /auth/github/callback (public) */
    githubCallback(
      payload: GithubCallbackRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<AuthTokens>> {
      return client.post<AuthTokens>("/auth/github/callback", payload, {
        skipAuth: true,
        signal: options?.signal,
      });
    },

    /** operationId: refreshToken — POST /auth/refresh (public) */
    refreshToken(
      payload: RefreshRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<AuthTokens>> {
      return client.post<AuthTokens>("/auth/refresh", payload, {
        skipAuth: true,
        signal: options?.signal,
      });
    },

    /** operationId: getMe — GET /users/me */
    getMe(
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<UserProfile>> {
      return client.get<UserProfile>("/users/me", {
        signal: options?.signal,
      });
    },

    /** operationId: updateMe — PUT /users/me */
    updateMe(
      payload: UpdateProfileRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<UserProfile>> {
      return client.put<UserProfile>("/users/me", payload, {
        signal: options?.signal,
      });
    },

    /** operationId: savePushToken — POST /users/me/push-token (204 void) */
    savePushToken(
      payload: PushTokenRequest,
      options?: ServiceRequestOptions
    ): Promise<void> {
      return client.postVoid("/users/me/push-token", payload, {
        signal: options?.signal,
      });
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
