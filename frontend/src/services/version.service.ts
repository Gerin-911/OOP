import { apiClient, type ServiceRequestOptions } from "@/lib/api-client";
import { isMockMode } from "@/lib/env";
import type {
  ApiSuccessResponse,
  DiffDocumentVersionsParams,
  Document,
  DocumentVersion,
  ListDocumentVersionsParams,
  RollbackRequest,
  VersionDiff,
} from "@/types";

async function loadMockStore() {
  const { mockStore } = await import("@/mocks/mock-store");
  return mockStore;
}

/**
 * operationId: listDocumentVersions — GET /documents/{id}/versions
 */
export async function listDocumentVersions(
  id: string,
  params?: ListDocumentVersionsParams,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<DocumentVersion[]>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.listDocumentVersions(id, params);
  }

  return apiClient.get<DocumentVersion[]>("/documents/{id}/versions", {
    pathParams: { id },
    query: params ? { role: params.role } : undefined,
    signal: options?.signal,
  });
}

/**
 * operationId: diffDocumentVersions — GET /documents/{id}/versions/diff
 */
export async function diffDocumentVersions(
  id: string,
  params: DiffDocumentVersionsParams,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<VersionDiff>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.diffDocumentVersions(id, params);
  }

  return apiClient.get<VersionDiff>("/documents/{id}/versions/diff", {
    pathParams: { id },
    query: {
      from: params.from,
      to: params.to,
    },
    signal: options?.signal,
  });
}

/**
 * operationId: rollbackDocument — POST /documents/{id}/rollback
 */
export async function rollbackDocument(
  id: string,
  payload: RollbackRequest,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Document>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.rollbackDocument(id, payload);
  }

  return apiClient.post<Document>("/documents/{id}/rollback", payload, {
    pathParams: { id },
    signal: options?.signal,
  });
}

export const versionService = {
  listDocumentVersions,
  diffDocumentVersions,
  rollbackDocument,
};
