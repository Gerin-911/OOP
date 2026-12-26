import type { LivingDocsApiClient, ServiceRequestOptions } from "../lib";
import type {
  ApiPaginatedResponse,
  ApiSuccessResponse,
  ChainVerification,
  DiffVersionsQuery,
  DocumentVersion,
  DocumentVersionDetail,
  ListVersionsQuery,
  VersionDiff,
} from "../types";

export function createVersionService(client: LivingDocsApiClient) {
  return {
    /** operationId: listVersions — GET /workspaces/{wsId}/docs/{docId}/versions */
    listVersions(
      wsId: string,
      docId: string,
      query?: ListVersionsQuery,
      options?: ServiceRequestOptions
    ): Promise<ApiPaginatedResponse<DocumentVersion>> {
      return client.getPaginated<DocumentVersion>(
        "/workspaces/{wsId}/docs/{docId}/versions",
        {
          pathParams: { wsId, docId },
          query: query
            ? {
                role: query.role,
                page: query.page,
                size: query.size,
                sort: query.sort,
              }
            : undefined,
          signal: options?.signal,
        }
      );
    },

    /** operationId: diffVersions — GET /workspaces/{wsId}/docs/{docId}/versions/diff */
    diffVersions(
      wsId: string,
      docId: string,
      query?: DiffVersionsQuery,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<VersionDiff>> {
      return client.get<VersionDiff>(
        "/workspaces/{wsId}/docs/{docId}/versions/diff",
        {
          pathParams: { wsId, docId },
          query: query
            ? {
                from: query.from,
                to: query.to,
              }
            : undefined,
          signal: options?.signal,
        }
      );
    },

    /** operationId: verifyChain — GET /workspaces/{wsId}/docs/{docId}/versions/verify-chain */
    verifyChain(
      wsId: string,
      docId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<ChainVerification>> {
      return client.get<ChainVerification>(
        "/workspaces/{wsId}/docs/{docId}/versions/verify-chain",
        {
          pathParams: { wsId, docId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: getVersion — GET /workspaces/{wsId}/docs/{docId}/versions/{verId} */
    getVersion(
      wsId: string,
      docId: string,
      verId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<DocumentVersionDetail>> {
      return client.get<DocumentVersionDetail>(
        "/workspaces/{wsId}/docs/{docId}/versions/{verId}",
        {
          pathParams: { wsId, docId, verId },
          signal: options?.signal,
        }
      );
    },
  };
}

export type VersionService = ReturnType<typeof createVersionService>;
