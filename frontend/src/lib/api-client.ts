import type { ApiSuccessResponse } from "@/types";
import { ApiError, isApiErrorResponse } from "./api-error";
import { getApiBaseUrl } from "./env";

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export type QueryParamValue = string | number | boolean | undefined;

export type QueryParams = Record<string, QueryParamValue>;

export type PathParams = Record<string, string | number>;

export type TokenProvider = () =>
  | string
  | null
  | undefined
  | Promise<string | null | undefined>;

export interface RequestOptions {
  pathParams?: PathParams;
  query?: QueryParams;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface ServiceRequestOptions {
  signal?: AbortSignal;
}

let activeTokenProvider: TokenProvider | null = null;

/**
 * Registers a pluggable token provider for Bearer authentication.
 * TODO(TV1): Connect to Team Member 1's Authentication/OIDC token source once contract is finalized.
 */
export function setTokenProvider(provider: TokenProvider | null): void {
  activeTokenProvider = provider;
}

export function getTokenProvider(): TokenProvider | null {
  return activeTokenProvider;
}

export async function resolveAccessToken(): Promise<string | null> {
  if (!activeTokenProvider) {
    return null;
  }

  const token = await activeTokenProvider();
  if (typeof token !== "string") {
    return null;
  }

  const trimmed = token.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Replaces `{param}` placeholders in an endpoint template with encoded values.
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
        code: "INVALID_PATH_PARAM",
        message: `Missing required path parameter: ${key}`,
      });
    }
    return encodeURIComponent(String(value));
  });
}

/**
 * Joins API Base URL and endpoint consistently, avoiding duplicate `/api/v1` prefixes or slashes.
 */
export function buildApiUrl(
  endpoint: string,
  options?: Pick<RequestOptions, "pathParams" | "query">
): string {
  const rawBase = getApiBaseUrl().replace(/\/+$/, "");
  let normalizedEndpoint = interpolatePath(endpoint, options?.pathParams).trim();

  if (!normalizedEndpoint.startsWith("/")) {
    normalizedEndpoint = `/${normalizedEndpoint}`;
  }

  // Prevent duplicated `/api/v1` when both base URL and endpoint contain it.
  if (
    rawBase.endsWith("/api/v1") &&
    (normalizedEndpoint === "/api/v1" || normalizedEndpoint.startsWith("/api/v1/"))
  ) {
    normalizedEndpoint = normalizedEndpoint.slice("/api/v1".length) || "/";
  }

  const fullPath = `${rawBase}${normalizedEndpoint === "/" ? "" : normalizedEndpoint}`;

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

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: unknown }).name === "AbortError"
  );
}

function isValidSuccessEnvelope<T>(value: unknown): value is ApiSuccessResponse<T> {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return obj.success === true && "data" in obj;
}

async function readSafeText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}

function tryParseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  if (text.trim().length === 0) {
    return { ok: false };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

async function performRequest(
  method: HttpMethod,
  endpoint: string,
  body: unknown,
  options?: RequestOptions
): Promise<Response> {
  const url = buildApiUrl(endpoint, options);
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options?.headers ?? {}),
  };

  const hasBody = body !== undefined;
  if (hasBody && !("Content-Type" in headers) && !("content-type" in headers)) {
    headers["Content-Type"] = "application/json";
  }

  const token = await resolveAccessToken();
  if (token && !("Authorization" in headers) && !("authorization" in headers)) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    return await fetch(url, {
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
        : "Khong the ket noi den may chu API";

    throw new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message,
      isNetworkError: true,
      cause: error,
    });
  }
}

async function handleErrorResponse(response: Response): Promise<never> {
  const rawText = await readSafeText(response);
  const parsed = tryParseJson(rawText);

  if (parsed.ok && isApiErrorResponse(parsed.value)) {
    throw new ApiError({
      status: response.status,
      code: parsed.value.error.code,
      message: parsed.value.error.message,
      details: parsed.value.error.details,
    });
  }

  const fallbackMessage =
    rawText.trim().length > 0
      ? rawText.trim().slice(0, 300)
      : response.statusText || `HTTP Error ${response.status}`;

  throw new ApiError({
    status: response.status,
    code: "HTTP_ERROR",
    message: fallbackMessage,
  });
}

async function requestJson<T>(
  method: HttpMethod,
  endpoint: string,
  body?: unknown,
  options?: RequestOptions
): Promise<ApiSuccessResponse<T>> {
  const response = await performRequest(method, endpoint, body, options);

  if (!response.ok) {
    await handleErrorResponse(response);
  }

  if (response.status === 204 || response.status === 205) {
    throw new ApiError({
      status: response.status,
      code: "INVALID_RESPONSE",
      message: "Expected JSON response body but received empty HTTP 204/205 response",
    });
  }

  const rawText = await readSafeText(response);
  const parsed = tryParseJson(rawText);

  if (!parsed.ok || !isValidSuccessEnvelope<T>(parsed.value)) {
    throw new ApiError({
      status: response.status,
      code: "INVALID_RESPONSE",
      message: "Phan hoi tu may chu khong dung dinh dang ApiSuccessResponse",
    });
  }

  return parsed.value;
}

async function requestVoid(
  method: HttpMethod,
  endpoint: string,
  body?: unknown,
  options?: RequestOptions
): Promise<void> {
  const response = await performRequest(method, endpoint, body, options);

  if (!response.ok) {
    await handleErrorResponse(response);
  }

  // Safely return void on HTTP 204 No Content without calling response.json()
  if (response.status === 204 || response.status === 205) {
    return;
  }
}

export const apiClient = {
  get<T>(
    endpoint: string,
    options?: RequestOptions
  ): Promise<ApiSuccessResponse<T>> {
    return requestJson<T>("GET", endpoint, undefined, options);
  },

  post<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiSuccessResponse<T>> {
    return requestJson<T>("POST", endpoint, body, options);
  },

  put<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiSuccessResponse<T>> {
    return requestJson<T>("PUT", endpoint, body, options);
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
