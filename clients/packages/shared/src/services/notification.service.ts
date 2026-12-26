import type { LivingDocsApiClient, ServiceRequestOptions } from "../lib";
import type {
  ApiPaginatedResponse,
  ApiSuccessResponse,
  ListNotificationsQuery,
  Notification,
} from "../types";

export function createNotificationService(client: LivingDocsApiClient) {
  return {
    /** operationId: listNotifications — GET /workspaces/{wsId}/notifications */
    listNotifications(
      wsId: string,
      query?: ListNotificationsQuery,
      options?: ServiceRequestOptions
    ): Promise<ApiPaginatedResponse<Notification>> {
      return client.getPaginated<Notification>(
        "/workspaces/{wsId}/notifications",
        {
          pathParams: { wsId },
          query: query
            ? {
                unreadOnly: query.unreadOnly,
                page: query.page,
                size: query.size,
                sort: query.sort,
              }
            : undefined,
          signal: options?.signal,
        }
      );
    },

    /** operationId: markNotificationRead — PATCH /workspaces/{wsId}/notifications/{notifId}/read */
    markNotificationRead(
      wsId: string,
      notifId: string,
      options?: ServiceRequestOptions
    ): Promise<ApiSuccessResponse<Notification>> {
      return client.patch<Notification>(
        "/workspaces/{wsId}/notifications/{notifId}/read",
        undefined,
        {
          pathParams: { wsId, notifId },
          signal: options?.signal,
        }
      );
    },
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;
