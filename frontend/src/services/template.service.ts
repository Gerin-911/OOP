import { apiClient, type ServiceRequestOptions } from "@/lib/api-client";
import { isMockMode } from "@/lib/env";
import type {
  ApiSuccessResponse,
  ListTemplatesParams,
  Template,
} from "@/types";

async function loadMockStore() {
  const { mockStore } = await import("@/mocks/mock-store");
  return mockStore;
}

/**
 * operationId: listTemplates — GET /templates
 */
export async function listTemplates(
  params?: ListTemplatesParams,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Template[]>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.listTemplates(params);
  }

  return apiClient.get<Template[]>("/templates", {
    query: params ? { type: params.type } : undefined,
    signal: options?.signal,
  });
}

/**
 * operationId: getTemplate — GET /templates/{templateId}
 */
export async function getTemplate(
  templateId: string,
  options?: ServiceRequestOptions
): Promise<ApiSuccessResponse<Template>> {
  if (isMockMode()) {
    const store = await loadMockStore();
    return store.getTemplate(templateId);
  }

  return apiClient.get<Template>("/templates/{templateId}", {
    pathParams: { templateId },
    signal: options?.signal,
  });
}

export const templateService = {
  listTemplates,
  getTemplate,
};
