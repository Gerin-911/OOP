const DEFAULT_API_BASE_URL = "http://localhost:8080/api/v1";

/**
 * Returns the configured API Base URL from `NEXT_PUBLIC_API_BASE_URL`.
 * Falls back to the OpenAPI v0.2.0 local server URL when unset.
 */
export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_API_BASE_URL;
}

/**
 * Returns true when Mock Mode is explicitly enabled via `NEXT_PUBLIC_USE_MOCK=true`.
 */
export function isMockMode(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCK === "true";
}
