export type Role =
  | "AI"
  | "DEVELOPER"
  | "STAFF"
  | "MANAGER"
  | "TECH_LEAD"
  | "ADMIN";

export type UserRole = Exclude<Role, "AI">;

export const USER_ROLES: readonly UserRole[] = [
  "DEVELOPER",
  "STAFF",
  "MANAGER",
  "TECH_LEAD",
  "ADMIN",
] as const;

export function isUserRole(value: string): value is UserRole {
  return (USER_ROLES as readonly string[]).includes(value);
}

export type DocumentStatus =
  | "DRAFT"
  | "IN_REVIEW"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "PUBLISHED";

export type DocumentType =
  | "API_REFERENCE"
  | "README"
  | "MODULE_GUIDE"
  | "ONBOARDING_GUIDE"
  | "ADR";

export type DriftType = "REFERENTIAL" | "SIGNATURE" | "SEMANTIC";

export type DriftSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type DriftStatus = "OPEN" | "RESOLVED" | "DISMISSED";

export type ReviewDecision = "APPROVED" | "REJECTED";

export type ChangeTrigger =
  | "COMMIT"
  | "PULL_REQUEST"
  | "REVIEW_ACTION"
  | "MANUAL"
  | "ROLLBACK";

export type VersionDiffHunkType = "ADDED" | "REMOVED" | "UNCHANGED";
