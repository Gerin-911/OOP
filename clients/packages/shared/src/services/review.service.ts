import type { LivingDocsApiClient, ServiceRequestOptions } from "../lib";
import type {
  ApiPaginatedResponse,
  ApiSuccessResponse,
  Document,
  ReviewDecisionRequest,
  ReviewQueueItem,
  ReviewQueueQuery,
  ReviewRecord,
} from "../types";

export function createReviewService(client: LivingDocsApiClient) {
  return {
    /** operationId: reviewQueue — GET /workspaces/{wsId}/reviews/queue */
    reviewQueue(
      wsId: string,
      query?: ReviewQueueQuery,
      options?: ServiceRequestOptions
    ): Promise<ApiPaginatedResponse<ReviewQueueItem>> {
      return client.getPaginated<ReviewQueueItem>(
        "/workspaces/{wsId}/reviews/queue",
        {
          pathParams: { wsId },
          query: query
            ? {
                repositoryId: query.repositoryId,
                templateId: query.templateId,
                severity: query.severity,
                submittedFrom: query.submittedFrom,
                submittedTo: query.submittedTo,
                page: query.page,
                size: query.size,
                sort: query.sort,
              }
            : undefined,
          signal: options?.signal,
        }
      );
    },

    /** operationId: staffDecision — POST /workspaces/{wsId}/reviews/{verId}/staff-decision */
    staffDecision(
      wsId: string,
      verId: string,
      payload: ReviewDecisionRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Document>> {
      return client.post<Document>(
        "/workspaces/{wsId}/reviews/{verId}/staff-decision",
        payload,
        {
          pathParams: { wsId, verId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: managerDecision — POST /workspaces/{wsId}/approvals/{verId}/manager-decision */
    managerDecision(
      wsId: string,
      verId: string,
      payload: ReviewDecisionRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Document>> {
      return client.post<Document>(
        "/workspaces/{wsId}/approvals/{verId}/manager-decision",
        payload,
        {
          pathParams: { wsId, verId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: listDocReviews — GET /workspaces/{wsId}/docs/{docId}/reviews */
    listDocReviews(
      wsId: string,
      docId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<ReviewRecord[]>> {
      return client.get<ReviewRecord[]>(
        "/workspaces/{wsId}/docs/{docId}/reviews",
        {
          pathParams: { wsId, docId },
          signal: options?.signal,
        }
      );
    },
  };
}

export type ReviewService = ReturnType<typeof createReviewService>;
