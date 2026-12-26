import type { LivingDocsApiClient, ServiceRequestOptions } from "../lib";
import type {
  ApiPaginatedResponse,
  ApiSuccessResponse,
  CreateDocumentRequest,
  Document,
  DocumentDetail,
  GenerateDocRequest,
  JobAccepted,
  ListDocsQuery,
  RollbackRequest,
  SearchDocsQuery,
  UpdateDocumentRequest,
} from "../types";

export function createDocService(client: LivingDocsApiClient) {
  return {
    /** operationId: listDocs — GET /workspaces/{wsId}/docs */
    listDocs(
      wsId: string,
      query?: ListDocsQuery,
      options?: ServiceRequestOptions
    ): Promise<ApiPaginatedResponse<Document>> {
      return client.getPaginated<Document>("/workspaces/{wsId}/docs", {
        pathParams: { wsId },
        query: query
          ? {
              repositoryId: query.repositoryId,
              templateId: query.templateId,
              status: query.status,
              ownerId: query.ownerId,
              keyword: query.keyword,
              submittedFrom: query.submittedFrom,
              submittedTo: query.submittedTo,
              driftStatus: query.driftStatus,
              page: query.page,
              size: query.size,
              sort: query.sort,
            }
          : undefined,
        signal: options?.signal,
      });
    },

    /** operationId: createDoc — POST /workspaces/{wsId}/docs */
    createDoc(
      wsId: string,
      payload: CreateDocumentRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<DocumentDetail>> {
      return client.post<DocumentDetail>("/workspaces/{wsId}/docs", payload, {
        pathParams: { wsId },
        signal: options?.signal,
      });
    },

    /** operationId: generateDocs — POST /workspaces/{wsId}/docs/generate (202 JobAccepted) */
    generateDocs(
      wsId: string,
      payload: GenerateDocRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<JobAccepted>> {
      return client.post<JobAccepted>(
        "/workspaces/{wsId}/docs/generate",
        payload,
        {
          pathParams: { wsId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: getDoc — GET /workspaces/{wsId}/docs/{docId} */
    getDoc(
      wsId: string,
      docId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<DocumentDetail>> {
      return client.get<DocumentDetail>("/workspaces/{wsId}/docs/{docId}", {
        pathParams: { wsId, docId },
        signal: options?.signal,
      });
    },

    /** operationId: updateDoc — PUT /workspaces/{wsId}/docs/{docId} */
    updateDoc(
      wsId: string,
      docId: string,
      payload: UpdateDocumentRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<DocumentDetail>> {
      return client.put<DocumentDetail>(
        "/workspaces/{wsId}/docs/{docId}",
        payload,
        {
          pathParams: { wsId, docId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: deleteDoc — DELETE /workspaces/{wsId}/docs/{docId} (204 void) */
    deleteDoc(
      wsId: string,
      docId: string,
      options?: ServiceRequestOptions
    ): Promise<void> {
      return client.deleteVoid("/workspaces/{wsId}/docs/{docId}", {
        pathParams: { wsId, docId },
        signal: options?.signal,
      });
    },

    /** operationId: submitDoc — POST /workspaces/{wsId}/docs/{docId}/submit */
    submitDoc(
      wsId: string,
      docId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Document>> {
      return client.post<Document>(
        "/workspaces/{wsId}/docs/{docId}/submit",
        undefined,
        {
          pathParams: { wsId, docId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: reviseDoc — POST /workspaces/{wsId}/docs/{docId}/revise */
    reviseDoc(
      wsId: string,
      docId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Document>> {
      return client.post<Document>(
        "/workspaces/{wsId}/docs/{docId}/revise",
        undefined,
        {
          pathParams: { wsId, docId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: rollbackDoc — POST /workspaces/{wsId}/docs/{docId}/rollback */
    rollbackDoc(
      wsId: string,
      docId: string,
      payload: RollbackRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<DocumentDetail>> {
      return client.post<DocumentDetail>(
        "/workspaces/{wsId}/docs/{docId}/rollback",
        payload,
        {
          pathParams: { wsId, docId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: searchDocs — GET /workspaces/{wsId}/search */
    searchDocs(
      wsId: string,
      query?: SearchDocsQuery,
      options?: ServiceRequestOptions
    ): Promise<ApiPaginatedResponse<Document>> {
      return client.getPaginated<Document>("/workspaces/{wsId}/search", {
        pathParams: { wsId },
        query: query
          ? {
              q: query.q,
              repositoryId: query.repositoryId,
              page: query.page,
              size: query.size,
              sort: query.sort,
            }
          : undefined,
        signal: options?.signal,
      });
    },
  };
}

export type DocService = ReturnType<typeof createDocService>;
