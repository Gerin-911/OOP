import type {
  ApiPaginatedResponse,
  ApiSuccessResponse,
  AuthTokens,
  PageMeta,
  RefreshRequest,
} from "../types";
import { ApiError, isErrorResponse } from "./api-error";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type QueryParamValue = string | number | boolean | undefined;

export type QueryParams = Record<string, QueryParamValue>;

export type PathParams = Record<string, string | number>;

export interface RequestOptions {
  pathParams?: PathParams;
  query?: QueryParams;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Explicitly skip Authorization header and 401 auto-refresh (public endpoints). */
  skipAuth?: boolean;
}

export interface ServiceRequestOptions {
  signal?: AbortSignal;
}

export interface AuthTokenManager {
  getAccessToken: () =>
    | string
    | null
    | undefined
    | Promise<string | null | undefined>;
  getRefreshToken?: () =>
    | string
    | null
    | undefined
    | Promise<string | null | undefined>;
  setTokens?: (tokens: AuthTokens) => void | Promise<void>;
  clearTokens?: () => void | Promise<void>;
  onUnauthorized?: (error: ApiError) => void | Promise<void>;
}

export interface ApiClientConfig {
  baseUrl: string;
  tokenManager?: AuthTokenManager;
  defaultHeaders?: Record<string, string>;
  fetchFn?: typeof fetch;
}

export interface LivingDocsApiClient {
  readonly baseUrl: string;
  get<T>(
    endpoint: string,
    options?: RequestOptions
  ): Promise<ApiSuccessResponse<T>>;
  getPaginated<T>(
    endpoint: string,
    options?: RequestOptions
  ): Promise<ApiPaginatedResponse<T>>;
  post<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiSuccessResponse<T>>;
  postVoid(
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<void>;
  put<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiSuccessResponse<T>>;
  patch<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiSuccessResponse<T>>;
  delete<T>(
    endpoint: string,
    options?: RequestOptions
  ): Promise<ApiSuccessResponse<T>>;
  deleteVoid(endpoint: string, options?: RequestOptions): Promise<void>;
}

const PUBLIC_AUTH_PATHS = new Set<string>([
  "/auth/login",
  "/auth/register",
  "/auth/github/callback",
  "/auth/refresh",
]);

// Internal Gateway headers that Web and Mobile clients MUST NEVER send.
const FORBIDDEN_INTERNAL_HEADERS = new Set<string>([
  "x-user-id",
  "x-tenant-id",
  "x-user-role",
]);

function normalizeEndpointPath(endpoint: string): string {
  const trimmed = endpoint.trim();
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (withLeadingSlash === "/api/v1") {
    return "/";
  }
  if (withLeadingSlash.startsWith("/api/v1/")) {
    return withLeadingSlash.slice("/api/v1".length);
  }
  return withLeadingSlash;
}

export function isPublicAuthEndpoint(endpoint: string): boolean {
  const normalized = normalizeEndpointPath(endpoint).replace(/\/+$/, "");
  return PUBLIC_AUTH_PATHS.has(normalized);
}

/**
 * Replaces `{param}` placeholders in an endpoint template with URI-encoded values.
 */
export function interpolatePath(
  endpoint: string,
  pathParams?: PathParams
): string {
  if (!pathParams) {
    return endpoint;
  }

  return endpoint.replace(/\{([^}]+)\}/g, (_match, key: string) => {
    const value = pathParams[key];
    if (value === undefined) {
      throw new ApiError({
        status: 0,
        errorCode: "INVALID_PATH_PARAM",
        message: `Missing required path parameter: ${key}`,
      });
    }
    return encodeURIComponent(String(value));
  });
}

/**
 * Joins baseUrl and endpoint cleanly without duplicating `/api/v1` or slashes,
 * and serializes query params while omitting `undefined` entries.
 */
export function buildApiUrl(
  baseUrl: string,
  endpoint: string,
  options?: Pick<RequestOptions, "pathParams" | "query">
): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  let cleanEndpoint = interpolatePath(endpoint, options?.pathParams).trim();

  if (!cleanEndpoint.startsWith("/")) {
    cleanEndpoint = `/${cleanEndpoint}`;
  }

  if (
    cleanBase.endsWith("/api/v1") &&
    (cleanEndpoint === "/api/v1" || cleanEndpoint.startsWith("/api/v1/"))
  ) {
    cleanEndpoint = cleanEndpoint.slice("/api/v1".length) || "/";
  }

  const fullPath = `${cleanBase}${cleanEndpoint === "/" ? "" : cleanEndpoint}`;

  if (!options?.query) {
    return fullPath;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query)) {
    if (value === undefined) {
      continue;
    }
    searchParams.set(key, String(value));
  }

  const queryString = searchParams.toString();
  return queryString.length > 0 ? `${fullPath}?${queryString}` : fullPath;
}

function sanitizeHeaders(
  source?: Record<string, string>
): Record<string, string> {
  const clean: Record<string, string> = {};
  if (!source) {
    return clean;
  }
  for (const [key, value] of Object.entries(source)) {
    if (FORBIDDEN_INTERNAL_HEADERS.has(key.toLowerCase())) {
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const target = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === target);
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: unknown }).name === "AbortError"
  );
}

function tryParseJson(
  text: string
): { ok: true; value: unknown } | { ok: false } {
  if (text.trim().length === 0) {
    return { ok: false };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

async function readSafeText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}

function isSuccessEnvelope<T>(value: unknown): value is ApiSuccessResponse<T> {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return obj.success === true && "data" in obj;
}

function isValidPageMeta(value: unknown): value is PageMeta {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const meta = value as Record<string, unknown>;
  return (
    typeof meta.page === "number" &&
    typeof meta.size === "number" &&
    typeof meta.total === "number" &&
    typeof meta.totalPages === "number"
  );
}

async function normalizeHttpError(response: Response): Promise<ApiError> {
  const rawText = await readSafeText(response);
  const parsed = tryParseJson(rawText);

  if (parsed.ok && isErrorResponse(parsed.value)) {
    return new ApiError({
      status: response.status,
      errorCode: parsed.value.error.errorCode,
      message: parsed.value.error.message,
      timestamp: parsed.value.error.timestamp,
      details: parsed.value.error.details,
    });
  }

  const fallbackMessage =
    rawText.trim().length > 0
      ? rawText.trim().slice(0, 300)
      : response.statusText || `HTTP Error ${response.status}`;

  return new ApiError({
    status: response.status,
    errorCode: "HTTP_ERROR",
    message: fallbackMessage,
  });
}

export function createApiClient(config: ApiClientConfig): LivingDocsApiClient {
  const baseUrl = config.baseUrl.trim();
  const fetchImpl = config.fetchFn ?? globalThis.fetch;
  let activeRefreshPromise: Promise<string | null> | null = null;

  async function resolveToken(
    getter?: () =>
      | string
      | null
      | undefined
      | Promise<string | null | undefined>
  ): Promise<string | null> {
    if (!getter) {
      return null;
    }
    const raw = await getter();
    if (typeof raw !== "string") {
      return null;
    }
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  async function executeFetch(
    method: HttpMethod,
    endpoint: string,
    body: unknown,
    options: RequestOptions | undefined,
    overrideAccessToken?: string | null
  ): Promise<Response> {
    const url = buildApiUrl(baseUrl, endpoint, options);
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...sanitizeHeaders(config.defaultHeaders),
      ...sanitizeHeaders(options?.headers),
    };

    const hasBody = body !== undefined;
    if (hasBody && !hasHeader(headers, "content-type")) {
      headers["Content-Type"] = "application/json";
    }

    const skipAuth = options?.skipAuth === true || isPublicAuthEndpoint(endpoint);
    if (!skipAuth && !hasHeader(headers, "authorization")) {
      const token =
        overrideAccessToken !== undefined
          ? overrideAccessToken
          : await resolveToken(config.tokenManager?.getAccessToken);
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    }

    try {
      return await fetchImpl(url, {
        method,
        headers,
        body: hasBody ? JSON.stringify(body) : undefined,
        signal: options?.signal,
      });
    } catch (error: unknown) {
      if (options?.signal?.aborted || isAbortError(error)) {
        throw error;
      }
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Unable to reach LivingDocs API server";
      throw new ApiError({
        status: 0,
        errorCode: "NETWORK_ERROR",
        message,
        isNetworkError: true,
        cause: error,
      });
    }
  }

  /**
   * Single-flight token refresh: concurrent 401 responses share one POST /auth/refresh call.
   */
  async function refreshAccessTokenSingleFlight(): Promise<string | null> {
    if (activeRefreshPromise) {
      return activeRefreshPromise;
    }

    const tokenManager = config.tokenManager;
    if (!tokenManager?.getRefreshToken) {
      return null;
    }

    activeRefreshPromise = (async () => {
      try {
        const refreshToken = await resolveToken(tokenManager.getRefreshToken);
        if (!refreshToken) {
          return null;
        }

        const payload: RefreshRequest = { refreshToken };
        const refreshResponse = await executeFetch(
          "POST",
          "/auth/refresh",
          payload,
          { skipAuth: true }
        );

        if (!refreshResponse.ok) {
          return null;
        }

        const rawText = await readSafeText(refreshResponse);
        const parsed = tryParseJson(rawText);
        if (!parsed.ok || !isSuccessEnvelope<AuthTokens>(parsed.value)) {
          return null;
        }

        const tokens = parsed.value.data;
        if (
          typeof tokens !== "object" ||
          tokens === null ||
          typeof tokens.accessToken !== "string" ||
          tokens.accessToken.trim().length === 0
        ) {
          return null;
        }

        if (tokenManager.setTokens) {
          await tokenManager.setTokens(tokens);
        }

        return tokens.accessToken.trim();
      } catch {
        return null;
      } finally {
        activeRefreshPromise = null;
      }
    })();

    return activeRefreshPromise;
  }

  async function notifyUnauthorized(error: ApiError): Promise<void> {
    if (config.tokenManager?.clearTokens) {
      await config.tokenManager.clearTokens();
    }
    if (config.tokenManager?.onUnauthorized) {
      await config.tokenManager.onUnauthorized(error);
    }
  }

  async function sendWithAutoRefresh(
    method: HttpMethod,
    endpoint: string,
    body: unknown,
    options?: RequestOptions
  ): Promise<Response> {
    const skipAuth = options?.skipAuth === true || isPublicAuthEndpoint(endpoint);
    const response = await executeFetch(method, endpoint, body, options);

    if (response.status !== 401 || skipAuth) {
      return response;
    }

    const refreshedAccessToken = await refreshAccessTokenSingleFlight();
    if (!refreshedAccessToken) {
      const err = await normalizeHttpError(response);
      await notifyUnauthorized(err);
      throw err;
    }

    const retried = await executeFetch(
      method,
      endpoint,
      body,
      options,
      refreshedAccessToken
    );

    if (retried.status === 401) {
      const err = await normalizeHttpError(retried);
      await notifyUnauthorized(err);
      throw err;
    }

    return retried;
  }

  async function requestJson<T>(
    method: HttpMethod,
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiSuccessResponse<T>> {
    const response = await sendWithAutoRefresh(method, endpoint, body, options);

    if (!response.ok) {
      throw await normalizeHttpError(response);
    }

    if (response.status === 204 || response.status === 205) {
      throw new ApiError({
        status: response.status,
        errorCode: "INVALID_RESPONSE",
        message: "Expected JSON response body but received empty HTTP 204/205",
      });
    }

    const rawText = await readSafeText(response);
    const parsed = tryParseJson(rawText);

    if (!parsed.ok || !isSuccessEnvelope<T>(parsed.value)) {
      throw new ApiError({
        status: response.status,
        errorCode: "INVALID_RESPONSE",
        message: "Server response does not match ApiSuccessResponse contract",
      });
    }

    return parsed.value;
  }

  async function requestPaginated<T>(
    endpoint: string,
    options?: RequestOptions
  ): Promise<ApiPaginatedResponse<T>> {
    const res = await requestJson<T[]>("GET", endpoint, undefined, options);
    if (!Array.isArray(res.data) || !isValidPageMeta(res.meta)) {
      throw new ApiError({
        status: 200,
        errorCode: "INVALID_RESPONSE",
        message: "Server response does not match ApiPaginatedResponse contract",
      });
    }
    return {
      success: true,
      data: res.data,
      meta: res.meta,
    };
  }

  async function requestVoid(
    method: HttpMethod,
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<void> {
    const response = await sendWithAutoRefresh(method, endpoint, body, options);

    if (!response.ok) {
      throw await normalizeHttpError(response);
    }

    // Never call response.json() on HTTP 204/205 No Content
    if (response.status === 204 || response.status === 205) {
      return;
    }
  }

  return {
    baseUrl,

    get<T>(
      endpoint: string,
      options?: RequestOptions
    ): Promise<ApiSuccessResponse<T>> {
      return requestJson<T>("GET", endpoint, undefined, options);
    },

    getPaginated<T>(
      endpoint: string,
      options?: RequestOptions
    ): Promise<ApiPaginatedResponse<T>> {
      return requestPaginated<T>(endpoint, options);
    },

    post<T>(
      endpoint: string,
      body?: unknown,
      options?: RequestOptions
    ): Promise<ApiSuccessResponse<T>> {
      return requestJson<T>("POST", endpoint, body, options);
    },

    postVoid(
      endpoint: string,
      body?: unknown,
      options?: RequestOptions
    ): Promise<void> {
      return requestVoid("POST", endpoint, body, options);
    },

    put<T>(
      endpoint: string,
      body?: unknown,
      options?: RequestOptions
    ): Promise<ApiSuccessResponse<T>> {
      return requestJson<T>("PUT", endpoint, body, options);
    },

    patch<T>(
      endpoint: string,
      body?: unknown,
      options?: RequestOptions
    ): Promise<ApiSuccessResponse<T>> {
      return requestJson<T>("PATCH", endpoint, body, options);
    },

    delete<T>(
      endpoint: string,
      options?: RequestOptions
    ): Promise<ApiSuccessResponse<T>> {
      return requestJson<T>("DELETE", endpoint, undefined, options);
    },

    deleteVoid(endpoint: string, options?: RequestOptions): Promise<void> {
      return requestVoid("DELETE", endpoint, undefined, options);
    },
  };
}
