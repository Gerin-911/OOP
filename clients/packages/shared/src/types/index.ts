import type { components, operations, paths } from "./generated";

export type { components, operations, paths };

// Enums
export type Role = components["schemas"]["Role"];
export type ActorRole = components["schemas"]["ActorRole"];
export type DocumentStatus = components["schemas"]["DocumentStatus"];
export type DriftType = components["schemas"]["DriftType"];
export type DriftSeverity = components["schemas"]["DriftSeverity"];
export type DriftStatus = components["schemas"]["DriftStatus"];
export type ReviewDecision = components["schemas"]["ReviewDecision"];
export type TemplateDocType = components["schemas"]["TemplateDocType"];
export type TriggerType = components["schemas"]["TriggerType"];
export type DriftAction = components["schemas"]["DriftAction"];

// Response Wrappers & Common
export type PageMeta = components["schemas"]["PageMeta"];
export type ErrorResponse = components["schemas"]["ErrorResponse"];
export type ErrorDetail = NonNullable<ErrorResponse["error"]["details"]>[number];
export type JobAccepted = components["schemas"]["JobAccepted"];

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: PageMeta;
}

export interface ApiPaginatedResponse<T> {
  success: true;
  data: T[];
  meta: PageMeta;
}

// Auth & User DTOs
export type AuthTokens = components["schemas"]["AuthTokens"];
export type UserProfile = components["schemas"]["UserProfile"];
export type RegisterRequest = components["schemas"]["RegisterRequest"];
export type LoginRequest = components["schemas"]["LoginRequest"];
export type GithubCallbackRequest = components["schemas"]["GithubCallbackRequest"];
export type RefreshRequest = components["schemas"]["RefreshRequest"];
export type UpdateProfileRequest = components["schemas"]["UpdateProfileRequest"];
export type PushTokenRequest = components["schemas"]["PushTokenRequest"];

// Workspace DTOs
export type Workspace = components["schemas"]["Workspace"];
export type CreateWorkspaceRequest =
  components["schemas"]["CreateWorkspaceRequest"];
export type WorkspaceMember = components["schemas"]["WorkspaceMember"];

// Repository DTOs
export type Repository = components["schemas"]["Repository"];
export type ConnectRepoRequest = components["schemas"]["ConnectRepoRequest"];

// Template DTOs
export type Template = components["schemas"]["Template"];
export type TemplateSection = components["schemas"]["TemplateSection"];
export type TemplateRequest = components["schemas"]["TemplateRequest"];

// Document DTOs
export type Document = components["schemas"]["Document"];
export type DocumentDetail = components["schemas"]["DocumentDetail"];
export type GroundingEvidence = components["schemas"]["GroundingEvidence"];
export type CreateDocumentRequest =
  components["schemas"]["CreateDocumentRequest"];
export type UpdateDocumentRequest =
  components["schemas"]["UpdateDocumentRequest"];
export type GenerateDocRequest = components["schemas"]["GenerateDocRequest"];
export type RollbackRequest = components["schemas"]["RollbackRequest"];

// Version DTOs
export type DocumentVersion = components["schemas"]["DocumentVersion"];
export type DocumentVersionDetail =
  components["schemas"]["DocumentVersionDetail"];
export type VersionDiff = components["schemas"]["VersionDiff"];
export type VersionDiffHunk = VersionDiff["hunks"][number];
export type ChainVerification = components["schemas"]["ChainVerification"];

// Review DTOs
export type ReviewRecord = components["schemas"]["ReviewRecord"];
export type ReviewQueueItem = components["schemas"]["ReviewQueueItem"];
export type ReviewDecisionRequest =
  components["schemas"]["ReviewDecisionRequest"];
export type InlineComment = components["schemas"]["InlineComment"];

// Drift & Notification DTOs
export type DriftAlert = components["schemas"]["DriftAlert"];
export type DriftActionRequest = components["schemas"]["DriftActionRequest"];
export type Notification = components["schemas"]["Notification"];

// Query parameter types sourced directly from generated OpenAPI operations
export type ListTemplatesQuery = NonNullable<
  operations["listTemplates"]["parameters"]["query"]
>;
export type ListDocsQuery = NonNullable<
  operations["listDocs"]["parameters"]["query"]
>;
export type SearchDocsQuery = NonNullable<
  operations["searchDocs"]["parameters"]["query"]
>;
export type ListVersionsQuery = NonNullable<
  operations["listVersions"]["parameters"]["query"]
>;
export type DiffVersionsQuery = NonNullable<
  operations["diffVersions"]["parameters"]["query"]
>;
export type ReviewQueueQuery = NonNullable<
  operations["reviewQueue"]["parameters"]["query"]
>;
export type ListDriftsQuery = NonNullable<
  operations["listDrifts"]["parameters"]["query"]
>;
export type ListNotificationsQuery = NonNullable<
  operations["listNotifications"]["parameters"]["query"]
>;
