import { apiClient, type ServiceRequestOptions } from "@/lib/api-client";
import { isMockMode } from "@/lib/env";
import type {
  ApiSuccessResponse,
  Document,
  RejectRequest,
  ReviewDecisionRequest,
  ReviewRecord,
} from "@/types";

async function loadMockStore() {
  const { mockStore } = await import("@/mocks/mock-store");
  return mockStore;
}

/**
 * operationId: submitDocument — POST /documents/{id}/submit
 */
export async function submitDocument(
  id: string,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.submitDocument(id);
  }

  return apiClient.post<Document>("/documents/{id}/submit", undefined, {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: reviseDocument — POST /documents/{id}/revise
 */
export async function reviseDocument(
  id: string,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.reviseDocument(id);
  }

  return apiClient.post<Document>("/documents/{id}/revise", undefined, {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: staffApproveDocument — POST /documents/{id}/review/approve
 */
export async function staffApproveDocument(
  id: string,
  payload?: ReviewDecisionRequest,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.staffApproveDocument(id, payload);
  }

  return apiClient.post<Document>("/documents/{id}/review/approve", payload, {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: staffRejectDocument — POST /documents/{id}/review/reject
 */
export async function staffRejectDocument(
  id: string,
  payload: RejectRequest,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.staffRejectDocument(id, payload);
  }

  return apiClient.post<Document>("/documents/{id}/review/reject", payload, {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: managerApproveDocument — POST /documents/{id}/approve
 */
export async function managerApproveDocument(
  id: string,
  payload?: ReviewDecisionRequest,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.managerApproveDocument(id, payload);
  }

  return apiClient.post<Document>("/documents/{id}/approve", payload, {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: managerRejectDocument — POST /documents/{id}/reject
 */
export async function managerRejectDocument(
  id: string,
  payload: RejectRequest,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.managerRejectDocument(id, payload);
  }

  return apiClient.post<Document>("/documents/{id}/reject", payload, {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: publishDocument — POST /documents/{id}/publish
 */
export async function publishDocument(
  id: string,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.publishDocument(id);
  }

  return apiClient.post<Document>("/documents/{id}/publish", undefined, {
    pathParams: { id },
    signal: options?.signal,
  });
}

/**
 * operationId: listDocumentReviews — GET /documents/{id}/reviews
 */
export async function listDocumentReviews(
  id: string,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<ReviewRecord[]>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.listDocumentReviews(id);
  }

  return apiClient.get<ReviewRecord[]>("/documents/{id}/reviews", {
    pathParams: { id },
    signal: options?.signal,
  });
}

export const workflowService = {
  submitDocument,
  reviseDocument,
  staffApproveDocument,
  staffRejectDocument,
  managerApproveDocument,
  managerRejectDocument,
  publishDocument,
  listDocumentReviews,
};
