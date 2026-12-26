import type { DocumentStatus, ReviewDecision } from "../types";

export interface DocumentStatusMeta {
  label: string;
  description: string;
  badgeClass: string;
  dotClass: string;
  hex: string;
  bgHex: string;
  textHex: string;
}

export const DOCUMENT_STATUS_META: Record<DocumentStatus, DocumentStatusMeta> = {
  DRAFT: {
    label: "Draft",
    description: "Editable working draft prior to review submission",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-500",
    hex: "#64748B",
    bgHex: "#F1F5F9",
    textHex: "#334155",
  },
  IN_REVIEW: {
    label: "In Review",
    description: "Queued for Staff first-level technical verification",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    dotClass: "bg-sky-500",
    hex: "#0EA5E9",
    bgHex: "#E0F2FE",
    textHex: "#075985",
  },
  PENDING_MANAGER: {
    label: "Pending Manager",
    description: "Passed Staff review; awaiting Manager final approval",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
    hex: "#F59E0B",
    bgHex: "#FEF3C7",
    textHex: "#92400E",
  },
  APPROVED: {
    label: "Approved",
    description: "Approved by Manager; queued for automated GitHub commit",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
    dotClass: "bg-indigo-500",
    hex: "#6366F1",
    bgHex: "#E0E7FF",
    textHex: "#3730A3",
  },
  REJECTED: {
    label: "Rejected",
    description: "Returned to Developer; call /revise before editing again",
    badgeClass: "bg-red-100 text-red-800 border-red-200",
    dotClass: "bg-red-500",
    hex: "#EF4444",
    bgHex: "#FEE2E2",
    textHex: "#991B1B",
  },
  PUBLISHED: {
    label: "Published",
    description: "Committed to repository and live in the knowledge base",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500",
    hex: "#10B981",
    bgHex: "#D1FAE5",
    textHex: "#065F46",
  },
};

export interface ReviewDecisionMeta {
  label: string;
  badgeClass: string;
  hex: string;
  bgHex: string;
  textHex: string;
}

export const REVIEW_DECISION_META: Record<ReviewDecision, ReviewDecisionMeta> = {
  APPROVED: {
    label: "Approved",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    hex: "#10B981",
    bgHex: "#D1FAE5",
    textHex: "#065F46",
  },
  REJECTED: {
    label: "Rejected",
    badgeClass: "bg-red-100 text-red-800 border-red-200",
    hex: "#EF4444",
    bgHex: "#FEE2E2",
    textHex: "#991B1B",
  },
  CHANGES_REQUESTED: {
    label: "Changes Requested",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    hex: "#F59E0B",
    bgHex: "#FEF3C7",
    textHex: "#92400E",
  },
};
