import type { DriftSeverity, DriftStatus, DriftType } from "../types";

export interface DriftSeverityMeta {
  label: string;
  priority: 1 | 2 | 3 | 4;
  badgeClass: string;
  dotClass: string;
  hex: string;
  bgHex: string;
  textHex: string;
}

export const DRIFT_SEVERITY_META: Record<DriftSeverity, DriftSeverityMeta> = {
  LOW: {
    label: "Low",
    priority: 1,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-500",
    hex: "#64748B",
    bgHex: "#F1F5F9",
    textHex: "#334155",
  },
  MEDIUM: {
    label: "Medium",
    priority: 2,
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
    hex: "#F59E0B",
    bgHex: "#FEF3C7",
    textHex: "#92400E",
  },
  HIGH: {
    label: "High",
    priority: 3,
    badgeClass: "bg-orange-100 text-orange-800 border-orange-200",
    dotClass: "bg-orange-500",
    hex: "#F97316",
    bgHex: "#FFEDD5",
    textHex: "#9A3412",
  },
  CRITICAL: {
    label: "Critical",
    priority: 4,
    badgeClass: "bg-red-100 text-red-800 border-red-200",
    dotClass: "bg-red-600",
    hex: "#DC2626",
    bgHex: "#FEE2E2",
    textHex: "#991B1B",
  },
};

export interface DriftTypeMeta {
  label: string;
  description: string;
  badgeClass: string;
  hex: string;
}

export const DRIFT_TYPE_META: Record<DriftType, DriftTypeMeta> = {
  REFERENTIAL: {
    label: "Referential",
    description: "Referenced symbol, file, or identifier was renamed or removed",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    hex: "#0284C7",
  },
  SIGNATURE: {
    label: "Signature",
    description: "Method parameters, return type, or endpoint contract changed",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
    hex: "#9333EA",
  },
  SEMANTIC: {
    label: "Semantic",
    description: "Behavioral logic or architectural semantics diverged from docs",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
    hex: "#E11D48",
  },
};

export interface DriftStatusMeta {
  label: string;
  badgeClass: string;
  dotClass: string;
  hex: string;
  bgHex: string;
  textHex: string;
}

export const DRIFT_STATUS_META: Record<DriftStatus, DriftStatusMeta> = {
  OPEN: {
    label: "Open",
    badgeClass: "bg-red-100 text-red-800 border-red-200",
    dotClass: "bg-red-500",
    hex: "#EF4444",
    bgHex: "#FEE2E2",
    textHex: "#991B1B",
  },
  ACCEPTED: {
    label: "Accepted",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
    dotClass: "bg-blue-500",
    hex: "#3B82F6",
    bgHex: "#DBEAFE",
    textHex: "#1E40AF",
  },
  DISMISSED: {
    label: "Dismissed",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-400",
    hex: "#94A3B8",
    bgHex: "#F1F5F9",
    textHex: "#334155",
  },
  RESOLVED: {
    label: "Resolved",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500",
    hex: "#10B981",
    bgHex: "#D1FAE5",
    textHex: "#065F46",
  },
};
