import type { Document, Repository } from "@livingdocs/shared";
import type { MergePolicy } from "./repo-status";

export interface ModuleAutoUpdateRule {
  pathPattern: string;
  autoUpdateEnabled: boolean;
  docCount?: number;
  isCustom?: boolean;
}

export interface RepoAutoUpdateConfig {
  autoUpdateEnabled: boolean;
  mergePolicy: MergePolicy;
  moduleRules: ModuleAutoUpdateRule[];
  updatedAt: string;
}

type StoredConfigMap = Record<string, RepoAutoUpdateConfig>;

const STORAGE_PREFIX = "ld_repo_autoupdate_config:";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function getStorageKey(wsId: string): string {
  return `${STORAGE_PREFIX}${wsId}`;
}

export function readWorkspaceRepoConfigs(wsId: string): StoredConfigMap {
  if (!isBrowser() || !wsId) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(wsId));
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === "object" && parsed !== null) {
      return parsed as StoredConfigMap;
    }
  } catch {
    // Ignore invalid JSON / storage restriction
  }
  return {};
}

export function saveRepoAutoUpdateConfig(
  wsId: string,
  repoId: string,
  config: RepoAutoUpdateConfig
): void {
  if (!isBrowser() || !wsId || !repoId) {
    return;
  }
  try {
    const existing = readWorkspaceRepoConfigs(wsId);
    existing[repoId] = config;
    window.localStorage.setItem(getStorageKey(wsId), JSON.stringify(existing));
  } catch {
    // Ignore storage quota errors
  }
}

export function removeRepoAutoUpdateConfig(wsId: string, repoId: string): void {
  if (!isBrowser() || !wsId || !repoId) {
    return;
  }
  try {
    const existing = readWorkspaceRepoConfigs(wsId);
    if (repoId in existing) {
      delete existing[repoId];
      window.localStorage.setItem(
        getStorageKey(wsId),
        JSON.stringify(existing)
      );
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Extracts normalized module path prefixes (e.g. `docs/api/*`) from Repository documents.
 */
export function extractModuleRulesFromDocs(
  docs: readonly Document[],
  repoDefaultAutoUpdate: boolean
): ModuleAutoUpdateRule[] {
  const grouped = new Map<
    string,
    { docCount: number; enabledVotes: number; explicitCount: number }
  >();

  for (const doc of docs) {
    const cleanPath = doc.filePath.replace(/^\/+/, "").trim();
    const parts = cleanPath.split("/").filter(Boolean);
    const pattern =
      parts.length >= 2 ? `${parts.slice(0, -1).join("/")}/*` : cleanPath || "/";

    const current = grouped.get(pattern) ?? {
      docCount: 0,
      enabledVotes: 0,
      explicitCount: 0,
    };
    current.docCount += 1;
    if (typeof doc.autoUpdateEnabled === "boolean") {
      current.explicitCount += 1;
      if (doc.autoUpdateEnabled) {
        current.enabledVotes += 1;
      }
    }
    grouped.set(pattern, current);
  }

  return Array.from(grouped.entries())
    .map(([pathPattern, stats]) => ({
      pathPattern,
      docCount: stats.docCount,
      autoUpdateEnabled:
        stats.explicitCount > 0
          ? stats.enabledVotes >= Math.ceil(stats.explicitCount / 2)
          : repoDefaultAutoUpdate,
      isCustom: false,
    }))
    .sort((a, b) => a.pathPattern.localeCompare(b.pathPattern));
}

/**
 * Merges server DTO defaults (`Repository`, `Document[]`) with local saved preferences
 * until a dedicated `PATCH /workspaces/{wsId}/repos/{repoId}` endpoint is added in OpenAPI.
 */
export function resolveRepoAutoUpdateConfig(
  wsId: string,
  repo: Repository,
  docs: readonly Document[]
): RepoAutoUpdateConfig {
  const storedMap = readWorkspaceRepoConfigs(wsId);
  const stored = storedMap[repo.id];

  const baseAutoUpdate = stored?.autoUpdateEnabled ?? repo.autoUpdateEnabled ?? true;
  const baseMergePolicy: MergePolicy =
    stored?.mergePolicy ?? repo.mergePolicy ?? "WARN";

  const derivedRules = extractModuleRulesFromDocs(docs, baseAutoUpdate);
  const storedByPattern = new Map(
    (stored?.moduleRules ?? []).map((rule) => [rule.pathPattern, rule])
  );

  const mergedRules: ModuleAutoUpdateRule[] = derivedRules.map((derived) => {
    const saved = storedByPattern.get(derived.pathPattern);
    return {
      ...derived,
      autoUpdateEnabled: saved
        ? saved.autoUpdateEnabled
        : derived.autoUpdateEnabled,
    };
  });

  // Keep any user-defined custom path rules that do not match an existing document folder yet
  for (const saved of stored?.moduleRules ?? []) {
    if (
      saved.isCustom &&
      !mergedRules.some((rule) => rule.pathPattern === saved.pathPattern)
    ) {
      mergedRules.push(saved);
    }
  }

  return {
    autoUpdateEnabled: baseAutoUpdate,
    mergePolicy: baseMergePolicy,
    moduleRules: mergedRules,
    updatedAt: stored?.updatedAt ?? repo.lastSyncedAt ?? "",
  };
}
