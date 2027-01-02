import type {
  Document,
  DriftAlert,
  DriftSeverity,
  GenerateDocRequest,
  Repository,
  TemplateDocType,
} from "@livingdocs/shared";

export type CoverageGapKind =
  | "UNDOCUMENTED_ENTITY"
  | "UNCOVERED_REPO"
  | "LOW_COVERAGE_REPO"
  | "DRIFT_OUTDATED";

export interface CoverageGapItem {
  id: string;
  kind: CoverageGapKind;
  title: string;
  description: string;
  repositoryId: string;
  repositoryName: string;
  targetPath: string;
  codeEntity: string | null;
  scope: GenerateDocRequest["scope"];
  suggestedDocType: TemplateDocType;
  priority: DriftSeverity;
  coveragePercent: number;
  existingDocCount: number;
  commitSha: string | null;
  prNumber: number | null;
}

const PRIORITY_RANK: Record<DriftSeverity, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function inferDocTypeFromPath(filePath: string): TemplateDocType {
  const lower = filePath.toLowerCase();
  if (lower.includes("controller") || lower.includes("route") || lower.includes("api")) {
    return "API_REF";
  }
  if (lower.includes("adr") || lower.includes("arch")) {
    return "ADR";
  }
  if (lower === "/" || lower.includes("readme")) {
    return "README";
  }
  return "MODULE_GUIDE";
}

function getModuleFolder(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length <= 1) {
    return normalized || "/";
  }
  return parts.slice(0, Math.min(3, parts.length - 1)).join("/");
}

/**
 * Derives Documentation Coverage Gaps strictly from OpenAPI v1.0.0 workspace endpoints
 * (`/repos`, `/docs`, and `/drifts` when permitted by RBAC) without calling non-existent APIs.
 */
export function computeCoverageGaps({
  repos,
  docs,
  drifts,
}: {
  repos: readonly Repository[];
  docs: readonly Document[];
  drifts: readonly DriftAlert[];
}): CoverageGapItem[] {
  const repoMap = new Map<string, Repository>();
  for (const repo of repos) {
    repoMap.set(repo.id, repo);
  }

  const docsByRepo = new Map<string, Document[]>();
  for (const doc of docs) {
    const list = docsByRepo.get(doc.repositoryId) ?? [];
    list.push(doc);
    docsByRepo.set(doc.repositoryId, list);
  }

  const gaps: CoverageGapItem[] = [];
  const seenKeys = new Set<string>();

  // 1. Source files / code entities from DriftAlerts that have no linked document yet
  for (const drift of drifts) {
    const repo = repoMap.get(drift.repositoryId);
    const repoName = repo?.fullName ?? drift.repositoryId;
    const repoDocs = docsByRepo.get(drift.repositoryId) ?? [];
    const filePath = drift.groundingEvidence?.filePath;
    const codeEntity = drift.groundingEvidence?.codeEntity ?? null;

    if (!drift.documentId && filePath) {
      const dedupeKey = `entity:${drift.repositoryId}:${filePath}:${codeEntity ?? ""}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        gaps.push({
          id: `gap-entity-${drift.id}`,
          kind: "UNDOCUMENTED_ENTITY",
          title: codeEntity
            ? `Chưa có tài liệu cho ${codeEntity}`
            : `Tệp nguồn chưa được phủ tài liệu`,
          description: drift.explanation,
          repositoryId: drift.repositoryId,
          repositoryName: repoName,
          targetPath: filePath,
          codeEntity,
          scope: "FILE",
          suggestedDocType: inferDocTypeFromPath(filePath),
          priority: drift.severity,
          coveragePercent: 0,
          existingDocCount: repoDocs.length,
          commitSha: drift.commitSha ?? drift.groundingEvidence?.commitSha ?? null,
          prNumber: drift.prNumber ?? drift.groundingEvidence?.prNumber ?? null,
        });
      }
      continue;
    }

    // 2. Open drifts indicating outdated module documentation needing AI re-generation
    if (drift.status === "OPEN" && filePath) {
      const modulePath = getModuleFolder(filePath);
      const dedupeKey = `drift:${drift.repositoryId}:${filePath}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        gaps.push({
          id: `gap-drift-${drift.id}`,
          kind: "DRIFT_OUTDATED",
          title: drift.documentTitle
            ? `Thiếu đồng bộ tài liệu: ${drift.documentTitle}`
            : `Module ${modulePath} đang lệch mã nguồn`,
          description: drift.explanation,
          repositoryId: drift.repositoryId,
          repositoryName: repoName,
          targetPath: filePath,
          codeEntity,
          scope: "FILE",
          suggestedDocType: inferDocTypeFromPath(filePath),
          priority: drift.severity,
          coveragePercent: Math.min(80, Math.max(25, repoDocs.length * 25)),
          existingDocCount: repoDocs.length,
          commitSha: drift.commitSha ?? drift.groundingEvidence?.commitSha ?? null,
          prNumber: drift.prNumber ?? drift.groundingEvidence?.prNumber ?? null,
        });
      }
    }
  }

  // 3. Connected repositories with 0 docs or incomplete core doc coverage (README / API Reference)
  for (const repo of repos) {
    const repoDocs = docsByRepo.get(repo.id) ?? [];
    if (repoDocs.length === 0) {
      const dedupeKey = `repo-empty:${repo.id}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        gaps.push({
          id: `gap-repo-empty-${repo.id}`,
          kind: "UNCOVERED_REPO",
          title: `Repository chưa có tài liệu kỹ thuật`,
          description: `${repo.fullName} đã kết nối nhánh ${repo.defaultBranch} nhưng chưa có bất kỳ tài liệu README hay API Reference nào.`,
          repositoryId: repo.id,
          repositoryName: repo.fullName,
          targetPath: "/",
          codeEntity: null,
          scope: "REPOSITORY",
          suggestedDocType: "README",
          priority: "CRITICAL",
          coveragePercent: 0,
          existingDocCount: 0,
          commitSha: null,
          prNumber: null,
        });
      }
      continue;
    }

    const hasReadme = repoDocs.some(
      (doc) =>
        doc.filePath.toLowerCase().includes("readme") ||
        doc.title.toLowerCase().includes("readme")
    );
    const hasApiOrModule = repoDocs.some(
      (doc) =>
        doc.filePath.toLowerCase().includes("api") ||
        doc.filePath.toLowerCase().includes("module") ||
        doc.title.toLowerCase().includes("api") ||
        doc.title.toLowerCase().includes("guide")
    );

    if (!hasReadme || !hasApiOrModule) {
      const missingDocType: TemplateDocType = !hasReadme
        ? "README"
        : "API_REF";
      const missingLabel = !hasReadme ? "README tổng quan" : "API Reference";
      const dedupeKey = `repo-partial:${repo.id}:${missingDocType}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        const coveragePercent = Math.min(75, Math.round((repoDocs.length / 3) * 100));
        gaps.push({
          id: `gap-repo-partial-${repo.id}`,
          kind: "LOW_COVERAGE_REPO",
          title: `Thiếu tài liệu ${missingLabel}`,
          description: `${repo.fullName} hiện có ${repoDocs.length} tài liệu nhưng chưa có ${missingLabel} để hoàn thiện độ phủ tài liệu chuẩn.`,
          repositoryId: repo.id,
          repositoryName: repo.fullName,
          targetPath: missingDocType === "README" ? "/" : "src",
          codeEntity: null,
          scope: missingDocType === "README" ? "REPOSITORY" : "MODULE",
          suggestedDocType: missingDocType,
          priority: "MEDIUM",
          coveragePercent,
          existingDocCount: repoDocs.length,
          commitSha: null,
          prNumber: null,
        });
      }
    }
  }

  return gaps.sort((a, b) => {
    const priorityDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return a.coveragePercent - b.coveragePercent;
  });
}

export const COVERAGE_GAP_KIND_META: Record<
  CoverageGapKind,
  { label: string; badgeClass: string }
> = {
  UNDOCUMENTED_ENTITY: {
    label: "Thực thể chưa có tài liệu",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  UNCOVERED_REPO: {
    label: "Repo chưa có tài liệu",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  LOW_COVERAGE_REPO: {
    label: "Thiếu độ phủ chuẩn",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  DRIFT_OUTDATED: {
    label: "Tài liệu bị lệch code",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
  },
};
