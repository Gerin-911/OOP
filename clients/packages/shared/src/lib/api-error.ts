import type { ErrorDetail, ErrorResponse } from "../types";

export interface ApiErrorOptions {
  status: number;
  errorCode: string;
  message: string;
  timestamp?: string;
  details?: ErrorDetail[];
  isNetworkError?: boolean;
  cause?: unknown;
}

/**
 * Normalized API error conforming to OpenAPI v1.0.0 ErrorResponse schema.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly errorCode: string;
  readonly timestamp: string;
  readonly details?: ErrorDetail[];
  readonly isNetworkError: boolean;

  constructor(options: ApiErrorOptions) {
    super(
      options.message,
      options.cause !== undefined ? { cause: options.cause } : undefined
    );
    this.name = "ApiError";
    this.status = options.status;
    this.errorCode = options.errorCode;
    this.timestamp = options.timestamp ?? new Date().toISOString();
    this.details = options.details;
    this.isNetworkError = options.isNetworkError ?? false;
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  toErrorResponse(): ErrorResponse {
    return {
      success: false,
      error: {
        errorCode: this.errorCode,
        message: this.message,
        timestamp: this.timestamp,
        ...(this.details !== undefined ? { details: this.details } : {}),
      },
    };
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isErrorResponse(value: unknown): value is ErrorResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const root = value as Record<string, unknown>;
  if (root.success !== false) {
    return false;
  }

  const err = root.error;
  if (typeof err !== "object" || err === null) {
    return false;
  }

  const errObj = err as Record<string, unknown>;
  return (
    typeof errObj.errorCode === "string" &&
    typeof errObj.message === "string" &&
    typeof errObj.timestamp === "string"
  );
}
