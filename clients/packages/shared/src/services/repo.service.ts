import type { LivingDocsApiClient, ServiceRequestOptions } from "../lib";
import type {
  ApiSuccessResponse,
  ConnectRepoRequest,
  JobAccepted,
  Repository,
} from "../types";

export function createRepoService(client: LivingDocsApiClient) {
  return {
    /** operationId: listRepos — GET /workspaces/{wsId}/repos */
    listRepos(
      wsId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Repository[]>> {
      return client.get<Repository[]>("/workspaces/{wsId}/repos", {
        pathParams: { wsId },
        signal: options?.signal,
      });
    },

    /** operationId: connectRepo — POST /workspaces/{wsId}/repos/connect */
    connectRepo(
      wsId: string,
      payload: ConnectRepoRequest,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Repository>> {
      return client.post<Repository>(
        "/workspaces/{wsId}/repos/connect",
        payload,
        {
          pathParams: { wsId },
          signal: options?.signal,
        }
      );
    },

    /** operationId: disconnectRepo — DELETE /workspaces/{wsId}/repos/{repoId} (204 void) */
    disconnectRepo(
      wsId: string,
      repoId: string,
      options?: ServiceRequestOptions
    ): Promise<void> {
      return client.deleteVoid("/workspaces/{wsId}/repos/{repoId}", {
        pathParams: { wsId, repoId },
        signal: options?.signal,
      });
    },

    /** operationId: syncRepo — POST /workspaces/{wsId}/repos/{repoId}/sync (202 JobAccepted) */
    syncRepo(
      wsId: string,
      repoId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<JobAccepted>> {
      return client.post<JobAccepted>(
        "/workspaces/{wsId}/repos/{repoId}/sync",
        undefined,
        {
          pathParams: { wsId, repoId },
          signal: options?.signal,
        }
      );
    },
  };
}

export type RepoService = ReturnType<typeof createRepoService>;
