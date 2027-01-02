"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  GitPullRequest,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Unplug,
} from "lucide-react";
import { toast } from "sonner";
import {
  hasRequiredRole,
  isApiError,
  type Document,
  type Repository,
} from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
import { RoleGate } from "@/components/auth/role-gate";
import { ConnectRepoDialog } from "@/components/repositories/connect-repo-dialog";
import { DisconnectRepoDialog } from "@/components/repositories/disconnect-repo-dialog";
import { RepoAutoUpdatePanel } from "@/components/repositories/repo-auto-update-panel";
import { RepoIngestionHistory } from "@/components/repositories/repo-ingestion-history";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { findNavItemBySegment } from "@/config/navigation";
import { services } from "@/lib/api-client";
import { readWorkspaceRepoConfigs } from "@/lib/repo-settings-storage";
import {
  MERGE_POLICY_META,
  formatRelativeDateTime,
  getRepoSyncStatusMeta,
  normalizeRepoSyncState,
  type NormalizedRepoSyncState,
} from "@/lib/repo-status";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/providers/workspace-provider";

const REPOS_NAV_ITEM = findNavItemBySegment("repositories");

export default function RepositoriesPage() {
  const queryClient = useQueryClient();
  const { wsId, currentRole } = useWorkspace();

  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [syncFilter, setSyncFilter] = useState<
    NormalizedRepoSyncState | "ALL"
  >("ALL");
  const [connectOpen, setConnectOpen] = useState(false);
  const [disconnectTarget, setDisconnectTarget] = useState<Repository | null>(
    null
  );
  const [syncingRepoIds, setSyncingRepoIds] = useState<Record<string, boolean>>(
    {}
  );

  // Fine-grained RBAC aligned with OpenAPI v1.0.0 & LivingDocs governance rules
  const canConnectOrDisconnect = hasRequiredRole(currentRole, [
    "DEVELOPER",
    "ADMIN",
  ]);
  const canResync = hasRequiredRole(currentRole, [
    "DEVELOPER",
    "TECH_LEAD",
    "ADMIN",
  ]);
  const canEditAutoUpdatePolicy = hasRequiredRole(currentRole, [
    "TECH_LEAD",
    "ADMIN",
  ]);

  const reposQuery = useQuery({
    queryKey: ["repos", wsId],
    enabled: Boolean(wsId),
    queryFn: async () => {
      const response = await services.repos.listRepos(wsId);
      return response.data;
    },
  });

  const docsQuery = useQuery({
    queryKey: ["workspace-docs-summary", wsId],
    enabled: Boolean(wsId),
    retry: false,
    queryFn: async () => {
      const response = await services.docs.listDocs(wsId, {
        page: 1,
        size: 100,
      });
      return response.data;
    },
  });

  const driftCountQuery = useQuery({
    queryKey: ["workspace-drifts-count", wsId],
    enabled: Boolean(wsId),
    retry: false,
    queryFn: async () => {
      const response = await services.drifts.listDrifts(wsId, {
        page: 1,
        size: 1,
      });
      return response.meta.total;
    },
  });

  const resyncMutation = useMutation({
    mutationFn: async (repo: Repository) => {
      const response = await services.repos.syncRepo(wsId, repo.id);
      return { repo, job: response.data };
    },
    onMutate: (repo) => {
      setSyncingRepoIds((prev) => ({ ...prev, [repo.id]: true }));
      queryClient.setQueryData<Repository[]>(["repos", wsId], (previous) =>
        previous?.map((item) =>
          item.id === repo.id
            ? { ...item, connectionStatus: "SYNCING" }
            : item
        )
      );
    },
    onSuccess: async ({ repo, job }) => {
      toast.success(
        job.message
          ? `${repo.fullName}: ${job.message}`
          : `Đã gửi yêu cầu đồng bộ lại ${repo.fullName} (Job ${job.jobId.slice(0, 8)})`
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["repos", wsId] }),
        queryClient.invalidateQueries({
          queryKey: ["repo-drifts", wsId, repo.id],
        }),
        queryClient.invalidateQueries({
          queryKey: ["workspace-drifts-count", wsId],
        }),
      ]);
    },
    onError: async (error: unknown, repo) => {
      toast.error(
        isApiError(error)
          ? error.message
          : `Không thể kích hoạt đồng bộ lại ${repo.fullName}`
      );
      await queryClient.invalidateQueries({ queryKey: ["repos", wsId] });
    },
    onSettled: (_data, _error, repo) => {
      setSyncingRepoIds((prev) => {
        const next = { ...prev };
        delete next[repo.id];
        return next;
      });
    },
  });

  const repos = useMemo(() => reposQuery.data ?? [], [reposQuery.data]);
  const docs = useMemo(() => docsQuery.data ?? [], [docsQuery.data]);

  const docsByRepoId = useMemo(() => {
    const map = new Map<string, Document[]>();
    for (const doc of docs) {
      const list = map.get(doc.repositoryId) ?? [];
      list.push(doc);
      map.set(doc.repositoryId, list);
    }
    return map;
  }, [docs]);

  const summary = useMemo(() => {
    let synced = 0;
    let syncing = 0;
    let failed = 0;
    for (const repo of repos) {
      const state = normalizeRepoSyncState(repo.connectionStatus);
      if (state === "SYNCED") synced += 1;
      else if (state === "SYNCING" || state === "PENDING") syncing += 1;
      else if (state === "FAILED") failed += 1;
    }
    return {
      total: repos.length,
      synced,
      syncing,
      failed,
      ingestedEvents: driftCountQuery.isSuccess ? driftCountQuery.data : null,
    };
  }, [driftCountQuery.data, driftCountQuery.isSuccess, repos]);

  const filteredRepos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return repos.filter((repo) => {
      if (
        syncFilter !== "ALL" &&
        normalizeRepoSyncState(repo.connectionStatus) !== syncFilter
      ) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        repo.fullName.toLowerCase().includes(q) ||
        repo.defaultBranch.toLowerCase().includes(q) ||
        repo.provider.toLowerCase().includes(q)
      );
    });
  }, [repos, searchQuery, syncFilter]);

  const activeRepo = useMemo(() => {
    if (repos.length === 0) {
      return null;
    }
    if (selectedRepoId) {
      const found = repos.find((item) => item.id === selectedRepoId);
      if (found) {
        return found;
      }
    }
    return filteredRepos[0] ?? repos[0];
  }, [filteredRepos, repos, selectedRepoId]);

  const storedConfigs = readWorkspaceRepoConfigs(wsId);

  const connectButton = (
    <Button
      type="button"
      size="sm"
      disabled={!canConnectOrDisconnect}
      onClick={() => setConnectOpen(true)}
    >
      <Plus className="mr-1.5 size-4" />
      Kết nối Repository
    </Button>
  );

  return (
    <RoleGate
      allowedRoles={REPOS_NAV_ITEM.allowedRoles}
      resourceLabel={REPOS_NAV_ITEM.label}
    >
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Kho mã nguồn &amp; Đồng bộ GitHub
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Kết nối GitHub App, quản lý trạng thái đồng bộ AST, bật/tắt
              Auto-Update và theo dõi lịch sử PR/Commit đã ingest.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reposQuery.isFetching}
              onClick={() => void reposQuery.refetch()}
            >
              <RefreshCw
                className={cn(
                  "mr-1.5 size-3.5",
                  reposQuery.isFetching && "animate-spin"
                )}
              />
              Làm mới
            </Button>

            {canConnectOrDisconnect ? (
              connectButton
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex">{connectButton}</span>
                </TooltipTrigger>
                <TooltipContent>
                  Chỉ Developer hoặc Administrator được kết nối repository (theo
                  OpenAPI v1.0.0)
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Tổng Repository
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                  {reposQuery.isPending ? "—" : summary.total}
                </p>
              </div>
              <div className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <GitBranch className="size-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Đã đồng bộ / Đang chạy
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                  {reposQuery.isPending ? (
                    "—"
                  ) : (
                    <>
                      <span className="text-emerald-700">{summary.synced}</span>
                      <span className="mx-1 text-base font-normal text-slate-300">
                        /
                      </span>
                      <span className="text-sky-700">{summary.syncing}</span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="size-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Lỗi đồng bộ
                </p>
                <p
                  className={cn(
                    "mt-1 text-2xl font-semibold tracking-tight",
                    summary.failed > 0 ? "text-red-600" : "text-slate-900"
                  )}
                >
                  {reposQuery.isPending ? "—" : summary.failed}
                </p>
              </div>
              <div
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg",
                  summary.failed > 0
                    ? "bg-red-50 text-red-600"
                    : "bg-slate-100 text-slate-500"
                )}
              >
                <AlertCircle className="size-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  PR / Commit đã ingest
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                  {summary.ingestedEvents !== null
                    ? summary.ingestedEvents
                    : "—"}
                </p>
              </div>
              <div className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <GitPullRequest className="size-4" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Repository List + Detail Workspace */}
        {reposQuery.isPending ? (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-28 w-full rounded-xl" />
              ))}
            </div>
            <div className="lg:col-span-7">
              <Skeleton className="h-80 w-full rounded-xl" />
            </div>
          </div>
        ) : reposQuery.isError ? (
          <Card className="border-slate-200 bg-white">
            <CardContent className="space-y-4 p-6">
              <FormBanner
                variant="error"
                title="Không thể tải danh sách Repository"
              >
                {isApiError(reposQuery.error)
                  ? reposQuery.error.message
                  : "Lỗi kết nối đến dịch vụ Git Integration."}
              </FormBanner>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void reposQuery.refetch()}
              >
                <RefreshCw className="mr-1.5 size-4" />
                Thử lại
              </Button>
            </CardContent>
          </Card>
        ) : repos.length === 0 ? (
          <Card className="border-dashed border-slate-300 bg-white">
            <CardContent className="flex flex-col items-center justify-center px-4 py-14 text-center">
              <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                <GitBranch className="size-6" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Chưa có Repository nào được kết nối
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-600">
                Kết nối GitHub App và thêm repository đầu tiên để LivingDocs
                phân tích AST, theo dõi Pull Request và tự động phát hiện Drift.
              </p>
              {canConnectOrDisconnect ? (
                <Button
                  type="button"
                  className="mt-5"
                  onClick={() => setConnectOpen(true)}
                >
                  <Plus className="mr-1.5 size-4" />
                  Kết nối Repository đầu tiên
                </Button>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  Liên hệ Developer hoặc Administrator trong Workspace để kết
                  nối repository mới.
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left Column: Connected Repository List */}
            <div className="space-y-3 lg:col-span-5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Tìm repository hoặc nhánh..."
                    aria-label="Tìm kiếm repository"
                    className="h-9 bg-white pl-8 text-xs"
                  />
                </div>

                <Select
                  value={syncFilter}
                  onValueChange={(value) =>
                    setSyncFilter(value as NormalizedRepoSyncState | "ALL")
                  }
                >
                  <SelectTrigger
                    aria-label="Lọc trạng thái đồng bộ"
                    className="h-9 w-full bg-white text-xs sm:w-40"
                  >
                    <SelectValue placeholder="Trạng thái" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Mọi trạng thái</SelectItem>
                    <SelectItem value="SYNCED">Đã đồng bộ</SelectItem>
                    <SelectItem value="SYNCING">Đang đồng bộ</SelectItem>
                    <SelectItem value="PENDING">Chờ đồng bộ</SelectItem>
                    <SelectItem value="FAILED">Lỗi đồng bộ</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {filteredRepos.length === 0 ? (
                <Card className="border-dashed border-slate-200 bg-white">
                  <CardContent className="py-8 text-center text-xs text-slate-500">
                    Không có repository nào khớp điều kiện lọc hiện tại.
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-2.5">
                  {filteredRepos.map((repo) => {
                    const isSelected = activeRepo?.id === repo.id;
                    const isSyncingNow = Boolean(syncingRepoIds[repo.id]);
                    const syncMeta = getRepoSyncStatusMeta(
                      isSyncingNow ? "SYNCING" : repo.connectionStatus
                    );
                    const repoDocs = docsByRepoId.get(repo.id) ?? [];
                    const localOverride = storedConfigs[repo.id];
                    const effectiveAutoUpdate =
                      localOverride?.autoUpdateEnabled ??
                      repo.autoUpdateEnabled ??
                      true;
                    const effectivePolicy =
                      localOverride?.mergePolicy ?? repo.mergePolicy ?? "WARN";

                    return (
                      <div
                        key={repo.id}
                        role="button"
                        tabIndex={0}
                        data-testid={`repo-card-${repo.id}`}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedRepoId(repo.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelectedRepoId(repo.id);
                          }
                        }}
                        className={cn(
                          "cursor-pointer rounded-xl border bg-white p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400",
                          isSelected
                            ? "border-slate-900 ring-1 ring-slate-900/10"
                            : "border-slate-200 hover:border-slate-300"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-mono text-sm font-semibold text-slate-900">
                              {repo.fullName}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                                <GitBranch className="size-3 text-slate-400" />
                                {repo.defaultBranch}
                              </span>
                              <span className="text-slate-300">•</span>
                              <span className="inline-flex items-center gap-1 text-[11px]">
                                <FileText className="size-3 text-slate-400" />
                                {repoDocs.length} tài liệu
                              </span>
                            </div>
                          </div>

                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                              syncMeta.badgeClass
                            )}
                          >
                            {syncMeta.isSpinning ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  syncMeta.dotClass
                                )}
                              />
                            )}
                            {syncMeta.label}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-medium",
                                effectiveAutoUpdate
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-slate-200 bg-slate-50 text-slate-600"
                              )}
                            >
                              Auto-Update: {effectiveAutoUpdate ? "Bật" : "Tắt"}
                            </Badge>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-medium",
                                MERGE_POLICY_META[effectivePolicy].badgeClass
                              )}
                            >
                              {effectivePolicy}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Clock className="size-3" />
                              {formatRelativeDateTime(repo.lastSyncedAt)}
                            </span>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              data-testid={`resync-repo-${repo.id}`}
                              aria-label={`Resync ${repo.fullName}`}
                              disabled={
                                !canResync ||
                                isSyncingNow ||
                                syncMeta.state === "SYNCING"
                              }
                              onClick={(event) => {
                                event.stopPropagation();
                                resyncMutation.mutate(repo);
                              }}
                              className="h-7 px-2 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <RefreshCw
                                className={cn(
                                  "mr-1 size-3",
                                  (isSyncingNow ||
                                    syncMeta.state === "SYNCING") &&
                                    "animate-spin"
                                )}
                              />
                              Resync
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Column: Selected Repository Detail Tabs */}
            <div className="min-w-0 lg:col-span-7">
              {activeRepo ? (
                <div className="space-y-4">
                  {/* Selected Repo Header Strip */}
                  <Card className="border-slate-200 bg-white">
                    <CardHeader className="flex flex-col justify-between gap-3 pb-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="truncate font-mono text-base text-slate-900">
                            {activeRepo.fullName}
                          </CardTitle>
                          <Badge
                            variant="outline"
                            className="font-mono text-[10px]"
                          >
                            {activeRepo.provider}
                          </Badge>
                        </div>
                        <CardDescription className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>
                            Nhánh mặc định:{" "}
                            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">
                              {activeRepo.defaultBranch}
                            </code>
                          </span>
                          <span>•</span>
                          <span>
                            Đồng bộ gần nhất:{" "}
                            {formatRelativeDateTime(activeRepo.lastSyncedAt)}
                          </span>
                        </CardDescription>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid="detail-resync-button"
                          disabled={
                            !canResync ||
                            Boolean(syncingRepoIds[activeRepo.id]) ||
                            normalizeRepoSyncState(
                              activeRepo.connectionStatus
                            ) === "SYNCING"
                          }
                          onClick={() => resyncMutation.mutate(activeRepo)}
                        >
                          <RefreshCw
                            className={cn(
                              "mr-1.5 size-3.5",
                              (Boolean(syncingRepoIds[activeRepo.id]) ||
                                normalizeRepoSyncState(
                                  activeRepo.connectionStatus
                                ) === "SYNCING") &&
                                "animate-spin"
                            )}
                          />
                          Resync thủ công
                        </Button>

                        {canConnectOrDisconnect ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDisconnectTarget(activeRepo)}
                            className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                          >
                            <Unplug className="mr-1.5 size-3.5" />
                            Ngắt kết nối
                          </Button>
                        ) : (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled
                                >
                                  <Unplug className="mr-1.5 size-3.5" />
                                  Ngắt kết nối
                                </Button>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>
                              Chỉ Developer hoặc Administrator được ngắt kết nối
                              repository
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </CardHeader>
                  </Card>

                  {/* Detail Tabs: PR/Commit History & Auto-Update Config */}
                  <Tabs defaultValue="history" className="w-full space-y-4">
                    <TabsList className="grid w-full grid-cols-2 sm:w-auto sm:inline-flex">
                      <TabsTrigger value="history" className="gap-1.5 text-xs">
                        <GitPullRequest className="size-3.5" />
                        Lịch sử PR &amp; Commit
                      </TabsTrigger>
                      <TabsTrigger
                        value="autoupdate"
                        className="gap-1.5 text-xs"
                      >
                        <SlidersHorizontal className="size-3.5" />
                        Cấu hình Auto-Update
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="history" className="mt-0">
                      <RepoIngestionHistory
                        key={`history-${activeRepo.id}`}
                        wsId={wsId}
                        repo={activeRepo}
                      />
                    </TabsContent>

                    <TabsContent value="autoupdate" className="mt-0">
                      <RepoAutoUpdatePanel
                        key={`autoupdate-${activeRepo.id}`}
                        wsId={wsId}
                        repo={activeRepo}
                        docs={docsByRepoId.get(activeRepo.id) ?? []}
                        canEditPolicy={canEditAutoUpdatePolicy}
                      />
                    </TabsContent>
                  </Tabs>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {/* Connect GitHub App & Repository Modal */}
        <ConnectRepoDialog
          wsId={wsId}
          open={connectOpen}
          onOpenChange={setConnectOpen}
          connectedRepos={repos}
          onConnected={(created) => setSelectedRepoId(created.id)}
        />

        {/* Disconnect Confirmation Modal */}
        <DisconnectRepoDialog
          wsId={wsId}
          repo={disconnectTarget}
          open={Boolean(disconnectTarget)}
          onOpenChange={(open) => {
            if (!open) setDisconnectTarget(null);
          }}
          onDisconnected={(removedId) => {
            if (selectedRepoId === removedId) {
              setSelectedRepoId(null);
            }
          }}
        />
      </div>
    </RoleGate>
  );
}
