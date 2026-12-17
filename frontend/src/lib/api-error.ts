import type { ApiErrorDetail, ApiErrorResponse } from "@/types";

export interface ApiErrorOptions {
  status: number;
  code: string;
  message: string;
  details?: ApiErrorDetail[];
  isNetworkError?: boolean;
  cause?: unknown;
}

/**
 * Normalized API error shared across both Real API Mode and Mock Mode.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[];
  readonly isNetworkError: boolean;

  constructor(options: ApiErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    this.isNetworkError = options.isNetworkError ?? false;
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  toResponse(): ApiErrorResponse {
    return {
      success: false,
      error: {
        code: this.code,
        message: this.message,
        ...(this.details !== undefined ? { details: this.details } : {}),
      },
    };
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  if (candidate.success !== false) {
    return false;
  }

  const err = candidate.error;
  if (typeof err !== "object" || err === null) {
    return false;
  }

  const errObj = err as Record<string, unknown>;
  return typeof errObj.code === "string" && typeof errObj.message === "string";
}
