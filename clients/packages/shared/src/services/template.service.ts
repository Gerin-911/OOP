import type { LivingDocsApiClient, ServiceRequestOptions } from "../lib";
import type {
  ApiPaginatedResponse,
  ApiSuccessResponse,
  ListTemplatesQuery,
  Template,
  TemplateRequest,
} from "../types";

export function createTemplateService(client: LivingDocsApiClient) {
  return {
    /** operationId: listTemplates — GET /workspaces/{wsId}/templates */
    listTemplates(
      wsId: string,
      query?: ListTemplatesQuery,
      options?: ServiceRequestOptions
    ): Promise<ApiPaginatedResponse<Template>> {
      return client.getPaginated<Template>("/workspaces/{wsId}/templates", {
        pathParams: { wsId },
        query: query
          ? {
              docType: query.docType,
              page: query.page,
              size: query.size,
              sort: query.sort,
            }
          : undefined,
        signal: options?.signal,
      });
    },

    /** operationId: createTemplate — POST /workspaces/{wsId}/templates */
    createTemplate(
      wsId: string,
      payload: TemplateRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Template>> {
      return client.post<Template>("/workspaces/{wsId}/templates", payload, {
        pathParams: { wsId },
        signal: options?.signal,
      });
    },

    /** operationId: getTemplate — GET /workspaces/{wsId}/templates/{templateId} */
    getTemplate(
      wsId: string,
      templateId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Template>> {
      return client.get<Template>("/workspaces/{wsId}/templates/{templateId}", {
        pathParams: { wsId, templateId },
        signal: options?.signal,
      });
    },

    /** operationId: updateTemplate — PUT /workspaces/{wsId}/templates/{templateId} */
    updateTemplate(
      wsId: string,
      templateId: string,
      payload: TemplateRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Template>> {
      return client.put<Template>(
        "/workspaces/{wsId}/templates/{templateId}",
        payload,
        {
          pathParams: { wsId, templateId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: deleteTemplate — DELETE /workspaces/{wsId}/templates/{templateId} (204 void) */
    deleteTemplate(
      wsId: string,
      templateId: string,
      options?: ServiceRequestOptions
    ): Promise<void> {
      return client.deleteVoid("/workspaces/{wsId}/templates/{templateId}", {
        pathParams: { wsId, templateId },
        signal: options?.signal,
      });
    },
  };
}

export type TemplateService = ReturnType<typeof createTemplateService>;
