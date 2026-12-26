import type { LivingDocsApiClient } from "../lib";
import { createAuthService, type AuthService } from "./auth.service";
import { createDocService, type DocService } from "./doc.service";
import { createDriftService, type DriftService } from "./drift.service";
import {
  createNotificationService,
  type NotificationService,
} from "./notification.service";
import { createRepoService, type RepoService } from "./repo.service";
import { createReviewService, type ReviewService } from "./review.service";
import {
  createTemplateService,
  type TemplateService,
} from "./template.service";
import { createVersionService, type VersionService } from "./version.service";
import {
  createWorkspaceService,
  type WorkspaceService,
} from "./workspace.service";

export {
  createAuthService,
  createDocService,
  createDriftService,
  createNotificationService,
  createRepoService,
  createReviewService,
  createTemplateService,
  createVersionService,
  createWorkspaceService,
  type AuthService,
  type DocService,
  type DriftService,
  type NotificationService,
  type RepoService,
  type ReviewService,
  type TemplateService,
  type VersionService,
  type WorkspaceService,
};

export interface LivingDocsServices {
  auth: AuthService;
  workspaces: WorkspaceService;
  repos: RepoService;
  templates: TemplateService;
  docs: DocService;
  versions: VersionService;
  reviews: ReviewService;
  drifts: DriftService;
  notifications: NotificationService;
}

/**
 * Factory creating all 9 LivingDocs service groups (43 operationIds) bound to a shared API client.
 */
export function createLivingDocsServices(
  client: LivingDocsApiClient
): LivingDocsServices {
  return {
    auth: createAuthService(client),
    workspaces: createWorkspaceService(client),
    repos: createRepoService(client),
    templates: createTemplateService(client),
    docs: createDocService(client),
    versions: createVersionService(client),
    reviews: createReviewService(client),
    drifts: createDriftService(client),
    notifications: createNotificationService(client),
  };
}
