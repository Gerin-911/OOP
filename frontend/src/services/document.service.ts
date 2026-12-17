import { apiClient, type ServiceRequestOptions } from "@/lib/api-client";
import { isMockMode } from "@/lib/env";
import type {
  ApiSuccessResponse,
  CreateDocumentRequest,
  Document,
  ListDocumentsParams,
  ReviewDecisionRequest,
  UpdateDocumentRequest,
} from "@/types";

async function loadMockStore() {
  const { mockStore } = await import("@/mocks/mock-store");
  return mockStore;
}

/**
 * operationId: listDocuments — GET /documents
 */
export async function listDocuments(
  params?: ListDocumentsParams,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document[]>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.listDocuments(params);
  }

  return apiClient.get<Document[]>("/documents", {
    query: params
      ? {
          repositoryId: params.repositoryId,
          status: params.status,
          type: params.type,
          severity: params.severity,
          keyword: params.keyword,
          page: params.page,
          size: params.size,
          sort: params.sort,
          templateId: params.templateId,
          submittedFrom: params.submittedFrom,
          submittedTo: params.submittedTo,
          driftStatus: params.driftStatus,
        }
      : undefined,
    signal: options?.signal,
  });
}

/**
 * operationId: createDocument — POST /documents
 */
export async function createDocument(
  payload: CreateDocumentRequest,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.createDocument(payload);
  }

  return apiClient.post<Document>("/documents", payload, {
    signal: options?.signal,
  });
}

/**
 * operationId: getDocument — GET /documents/{id}
 */
export async function getDocument(
  id: string,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.getDocument(id);
  }

  return apiClient.get<Document>("/documents/{id}", {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: updateDocument — PUT /documents/{id}
 */
export async function updateDocument(
  id: string,
  payload: UpdateDocumentRequest,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.updateDocument(id, payload);
  }

  return apiClient.put<Document>("/documents/{id}", payload, {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: deleteDocument — DELETE /documents/{id}
 */
export async function deleteDocument(
  id: string,
  options?: ServiceRequestOptions
): Promise<void> {
  if (isMockMode()) {
    const store = await loadMockStore();
    store.deleteDocument(id);
    return;
  }

  return apiClient.deleteVoid("/documents/{id}", {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: dismissDrift — POST /documents/{id}/drift/dismiss
 */
export async function dismissDrift(
  id: string,
  payload?: ReviewDecisionRequest,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.dismissDrift(id, payload);
  }

  return apiClient.post<Document>("/documents/{id}/drift/dismiss", payload, {
    pathParams: { id },
    signal: options?.signal,
  });
}

export const documentService = {
  listDocuments,
  createDocument,
  getDocument,
  updateDocument,
  deleteDocument,
  dismissDrift,
};
