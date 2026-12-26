import type { ActorRole, Role } from "../types";

export const ROLES: readonly Role[] = [
  "DEVELOPER",
  "STAFF",
  "MANAGER",
  "TECH_LEAD",
  "ADMIN",
] as const;

export const ACTOR_ROLES: readonly ActorRole[] = [
  "AI",
  "DEVELOPER",
  "STAFF",
  "MANAGER",
  "TECH_LEAD",
] as const;

export interface RoleMeta {
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  hex: string;
}

export const ROLE_META: Record<Role, RoleMeta> = {
  DEVELOPER: {
    label: "Developer",
    shortLabel: "DEV",
    description: "Author & maintain drafts, connect repos, respond to drift alerts",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    hex: "#0284C7",
  },
  STAFF: {
    label: "Staff Reviewer",
    shortLabel: "STAFF",
    description: "First-level technical review, minor edits during IN_REVIEW",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
    hex: "#4F46E5",
  },
  MANAGER: {
    label: "Manager Approver",
    shortLabel: "MGR",
    description: "Final approval before automated GitHub publish & rollback authority",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    hex: "#D97706",
  },
  TECH_LEAD: {
    label: "Tech Lead",
    shortLabel: "LEAD",
    description: "Documentation governance, templates, drift policies & hash verification",
    badgeClass: "bg-violet-100 text-violet-800 border-violet-200",
    hex: "#7C3AED",
  },
  ADMIN: {
    label: "Administrator",
    shortLabel: "ADMIN",
    description: "Workspace, member RBAC, repositories & system administration",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
    hex: "#E11D48",
  },
};

export interface ActorRoleMeta {
  label: string;
  shortLabel: string;
  isAutomated: boolean;
  badgeClass: string;
  hex: string;
}

export const ACTOR_ROLE_META: Record<ActorRole, ActorRoleMeta> = {
  AI: {
    label: "AI Engine",
    shortLabel: "AI",
    isAutomated: true,
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    hex: "#059669",
  },
  DEVELOPER: {
    label: ROLE_META.DEVELOPER.label,
    shortLabel: ROLE_META.DEVELOPER.shortLabel,
    isAutomated: false,
    badgeClass: ROLE_META.DEVELOPER.badgeClass,
    hex: ROLE_META.DEVELOPER.hex,
  },
  STAFF: {
    label: ROLE_META.STAFF.label,
    shortLabel: ROLE_META.STAFF.shortLabel,
    isAutomated: false,
    badgeClass: ROLE_META.STAFF.badgeClass,
    hex: ROLE_META.STAFF.hex,
  },
  MANAGER: {
    label: ROLE_META.MANAGER.label,
    shortLabel: ROLE_META.MANAGER.shortLabel,
    isAutomated: false,
    badgeClass: ROLE_META.MANAGER.badgeClass,
    hex: ROLE_META.MANAGER.hex,
  },
  TECH_LEAD: {
    label: ROLE_META.TECH_LEAD.label,
    shortLabel: ROLE_META.TECH_LEAD.shortLabel,
    isAutomated: false,
    badgeClass: ROLE_META.TECH_LEAD.badgeClass,
    hex: ROLE_META.TECH_LEAD.hex,
  },
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function hasRequiredRole(
  userRole: Role | null | undefined,
  allowedRoles: readonly Role[]
): boolean {
  if (!userRole) {
    return false;
  }
  return allowedRoles.includes(userRole);
}
