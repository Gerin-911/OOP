export {
  buildApiUrl,
  createApiClient,
  interpolatePath,
  isPublicAuthEndpoint,
  type ApiClientConfig,
  type AuthTokenManager,
  type HttpMethod,
  type LivingDocsApiClient,
  type PathParams,
  type QueryParams,
  type QueryParamValue,
  type RequestOptions,
  type ServiceRequestOptions,
} from "./api-client";

export {
  ApiError,
  isApiError,
  isErrorResponse,
  type ApiErrorOptions,
} from "./api-error";
