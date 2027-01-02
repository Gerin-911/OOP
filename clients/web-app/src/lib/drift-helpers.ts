import {
  hasRequiredRole,
  type DriftAlert,
  type DriftSeverity,
  type DriftStatus,
  type DriftType,
  type Role,
} from "@livingdocs/shared";

export const DRIFT_SEVERITY_ORDER: readonly DriftSeverity[] = [
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
] as const;

export const DRIFT_TYPE_ORDER: readonly DriftType[] = [
  "REFERENTIAL",
  "SIGNATURE",
  "SEMANTIC",
] as const;

export const DRIFT_STATUS_ORDER: readonly DriftStatus[] = [
  "OPEN",
  "ACCEPTED",
  "DISMISSED",
  "RESOLVED",
] as const;

export const DISMISS_REASON_PRESETS: readonly {
  id: string;
  label: string;
  note: string;
}[] = [
  {
    id: "false-positive",
    label: "False positive (AI nhận diện nhầm)",
    note: "False positive: thay đổi mã nguồn không ảnh hưởng tới tài liệu kỹ thuật hiện tại.",
  },
  {
    id: "handled-elsewhere",
    label: "Đã xử lý ở PR / tài liệu khác",
    note: "Đã được cập nhật tương ứng trong một Pull Request hoặc tài liệu khác.",
  },
  {
    id: "internal-refactor",
    label: "Thay đổi nội bộ không cần tài liệu",
    note: "Refactor nội bộ, không làm thay đổi hợp đồng API hay hành vi bên ngoài.",
  },
] as const;

/**
 * RBAC check for viewing Drift queue & details (`GET /drifts`, `GET /drifts/{driftId}`).
 * OpenAPI v1.0.0: DEVELOPER, STAFF, TECH_LEAD.
 */
export function canViewDrifts(role: Role | null | undefined): boolean {
  return hasRequiredRole(role, ["DEVELOPER", "STAFF", "TECH_LEAD"]);
}

/**
 * RBAC check for executing Accept / Edit / Dismiss (`POST /drifts/{driftId}/action`).
 * OpenAPI v1.0.0: DEVELOPER, STAFF.
 */
export function canActOnDrift(role: Role | null | undefined): boolean {
  return hasRequiredRole(role, ["DEVELOPER", "STAFF"]);
}

export function getDriftActionDisabledReason(
  role: Role | null | undefined,
  drift: Pick<DriftAlert, "status">
): string | null {
  if (drift.status !== "OPEN") {
    return `Cảnh báo này đã được xử lý (trạng thái: ${drift.status}).`;
  }
  if (!canActOnDrift(role)) {
    return "Theo OpenAPI v1.0.0, chỉ Developer hoặc Staff Reviewer được phép thực hiện Accept / Edit / Dismiss cảnh báo Drift.";
  }
  return null;
}

export function formatDriftShortLabel(
  drift: Pick<DriftAlert, "id" | "prNumber" | "groundingEvidence">
): string {
  const pr = drift.prNumber ?? drift.groundingEvidence?.prNumber ?? null;
  if (typeof pr === "number") {
    return `Drift PR #${pr}`;
  }
  return `Drift #${drift.id.slice(0, 8)}`;
}

/**
 * Matches a DriftAlert against a free-text PR/keyword filter
 * (supports `#142`, `142`, commit SHA, file path, code entity, document title, explanation).
 */
export function matchesDriftSearch(
  drift: DriftAlert,
  rawQuery: string,
  repoName?: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return true;
  }

  const prNumber = drift.prNumber ?? drift.groundingEvidence?.prNumber ?? null;
  const prText = prNumber !== null ? `#${prNumber} pr#${prNumber} ${prNumber}` : "";
  const commitSha = drift.commitSha ?? drift.groundingEvidence?.commitSha ?? "";
  const filePath = drift.groundingEvidence?.filePath ?? "";
  const codeEntity = drift.groundingEvidence?.codeEntity ?? "";
  const ticket = drift.groundingEvidence?.ticket ?? "";

  const haystack = [
    drift.id,
    prText,
    commitSha,
    filePath,
    codeEntity,
    ticket,
    drift.documentTitle ?? "",
    drift.explanation,
    repoName ?? "",
  ]
    .join(" ")
    .toLowerCase();

  // If user typed `#142` or `142`, match PR number cleanly
  const prNumericMatch = q.match(/^#?(\d+)$/);
  if (prNumericMatch) {
    const digits = prNumericMatch[1] ?? "";
    if (prNumber !== null && String(prNumber).includes(digits)) {
      return true;
    }
  }

  return haystack.includes(q);
}
