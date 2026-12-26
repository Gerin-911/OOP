import type { LivingDocsApiClient, ServiceRequestOptions } from "../lib";
import type {
  ApiPaginatedResponse,
  ApiSuccessResponse,
  DriftActionRequest,
  DriftAlert,
  ListDriftsQuery,
} from "../types";

export function createDriftService(client: LivingDocsApiClient) {
  return {
    /** operationId: listDrifts — GET /workspaces/{wsId}/drifts */
    listDrifts(
      wsId: string,
      query?: ListDriftsQuery,
      options?: ServiceRequestOptions
    ): Promise<ApiPaginatedResponse<DriftAlert>> {
      return client.getPaginated<DriftAlert>("/workspaces/{wsId}/drifts", {
        pathParams: { wsId },
        query: query
          ? {
              severity: query.severity,
              driftType: query.driftType,
              status: query.status,
              repositoryId: query.repositoryId,
              page: query.page,
              size: query.size,
              sort: query.sort,
            }
          : undefined,
        signal: options?.signal,
      });
    },

    /** operationId: getDrift — GET /workspaces/{wsId}/drifts/{driftId} */
    getDrift(
      wsId: string,
      driftId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<DriftAlert>> {
      return client.get<DriftAlert>("/workspaces/{wsId}/drifts/{driftId}", {
        pathParams: { wsId, driftId },
        signal: options?.signal,
      });
    },

    /** operationId: driftAction — POST /workspaces/{wsId}/drifts/{driftId}/action */
    driftAction(
      wsId: string,
      driftId: string,
      payload: DriftActionRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<DriftAlert>> {
      return client.post<DriftAlert>(
        "/workspaces/{wsId}/drifts/{driftId}/action",
        payload,
        {
          pathParams: { wsId, driftId },
          signal: options?.signal,
        }
      );
    },
  };
}

export type DriftService = ReturnType<typeof createDriftService>;
