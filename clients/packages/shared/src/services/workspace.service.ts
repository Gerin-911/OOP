import type { LivingDocsApiClient, ServiceRequestOptions } from "../lib";
import type {
  ApiSuccessResponse,
  CreateWorkspaceRequest,
  Workspace,
  WorkspaceMember,
} from "../types";

export function createWorkspaceService(client: LivingDocsApiClient) {
  return {
    /** operationId: listWorkspaces — GET /workspaces */
    listWorkspaces(
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Workspace[]>> {
      return client.get<Workspace[]>("/workspaces", {
        signal: options?.signal,
      });
    },

    /** operationId: createWorkspace — POST /workspaces */
    createWorkspace(
      payload: CreateWorkspaceRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Workspace>> {
      return client.post<Workspace>("/workspaces", payload, {
        signal: options?.signal,
      });
    },

    /** operationId: getWorkspace — GET /workspaces/{wsId} */
    getWorkspace(
      wsId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Workspace>> {
      return client.get<Workspace>("/workspaces/{wsId}", {
        pathParams: { wsId },
        signal: options?.signal,
      });
    },

    /** operationId: listWorkspaceMembers — GET /workspaces/{wsId}/members */
    listWorkspaceMembers(
      wsId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<WorkspaceMember[]>> {
      return client.get<WorkspaceMember[]>("/workspaces/{wsId}/members", {
        pathParams: { wsId },
        signal: options?.signal,
      });
    },
  };
}

export type WorkspaceService = ReturnType<typeof createWorkspaceService>;
