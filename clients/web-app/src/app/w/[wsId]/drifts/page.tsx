"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import {
  DRIFT_SEVERITY_META,
  DRIFT_STATUS_META,
  DRIFT_TYPE_META,
  isApiError,
  type DriftSeverity,
  type DriftStatus,
  type DriftType,
  type Repository,
} from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
import { RoleGate } from "@/components/auth/role-gate";
import {
  DriftSeverityBadge,
  DriftStatusBadge,
  DriftTypeBadge,
} from "@/components/drifts/drift-badges";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { findNavItemBySegment } from "@/config/navigation";
import { services } from "@/lib/api-client";
import { formatConfidencePercent, isSafeHref } from "@/lib/doc-helpers";
import {
  DRIFT_SEVERITY_ORDER,
  DRIFT_STATUS_ORDER,
  DRIFT_TYPE_ORDER,
  canViewDrifts,
  matchesDriftSearch,
} from "@/lib/drift-helpers";
import { formatRelativeDateTime, formatShortSha } from "@/lib/repo-status";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/providers/workspace-provider";

const DRIFTS_NAV_ITEM = findNavItemBySegment("drifts");
const PAGE_SIZE = 10;

export default function DriftsPage() {
  const router = useRouter();
  const { wsId, currentRole } = useWorkspace();
  const allowDriftQuery = canViewDrifts(currentRole);

  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [driftTypeFilter, setDriftTypeFilter] = useState<DriftType | "ALL">(
    "ALL"
  );
  const [severityFilter, setSeverityFilter] = useState<DriftSeverity | "ALL">(
    "ALL"
  );
  const [statusFilter, setStatusFilter] = useState<DriftStatus | "ALL">("ALL");
  const [repoFilter, setRepoFilter] = useState<string>("ALL");
  const [sortOrder, setSortOrder] = useState<string>("createdAt,desc");

  const reposQuery = useQuery({
    queryKey: ["repos", wsId],
    enabled: Boolean(wsId && allowDriftQuery),
    queryFn: async () => {
      const response = await services.repos.listRepos(wsId);
      return response.data;
    },
  });

  // Paginated server-filtered list
  const driftsQuery = useQuery({
    queryKey: [
      "drifts",
      wsId,
      page,
      driftTypeFilter,
      severityFilter,
      statusFilter,
      repoFilter,
      sortOrder,
    ],
    enabled: Boolean(wsId && allowDriftQuery),
    queryFn: async () => {
      return services.drifts.listDrifts(wsId, {
        driftType: driftTypeFilter === "ALL" ? undefined : driftTypeFilter,
        severity: severityFilter === "ALL" ? undefined : severityFilter,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        repositoryId: repoFilter === "ALL" ? undefined : repoFilter,
        page,
        size: PAGE_SIZE,
        sort: sortOrder,
      });
    },
  });

  // Summary query for accurate workspace-wide KPI counters
  const summaryQuery = useQuery({
    queryKey: ["drifts-summary", wsId],
    enabled: Boolean(wsId && allowDriftQuery),
    retry: false,
    queryFn: async () => {
      return services.drifts.listDrifts(wsId, {
        page: 1,
        size: 100,
        sort: "createdAt,desc",
      });
    },
  });

  const repos = useMemo(() => reposQuery.data ?? [], [reposQuery.data]);
  const repoMap = useMemo(() => {
    const map = new Map<string, Repository>();
    for (const repo of repos) {
      map.set(repo.id, repo);
    }
    return map;
  }, [repos]);

  const rawDrifts = useMemo(
    () => driftsQuery.data?.data ?? [],
    [driftsQuery.data?.data]
  );
  const meta = driftsQuery.data?.meta;

  const filteredDrifts = useMemo(() => {
    if (!searchQuery.trim()) {
      return rawDrifts;
    }
    return rawDrifts.filter((drift) =>
      matchesDriftSearch(
        drift,
        searchQuery,
        repoMap.get(drift.repositoryId)?.fullName
      )
    );
  }, [rawDrifts, repoMap, searchQuery]);

  const kpi = useMemo(() => {
    const items = summaryQuery.data?.data ?? rawDrifts;
    const total = summaryQuery.data?.meta?.total ?? meta?.total ?? items.length;
    let openCount = 0;
    let urgentCount = 0;
    let acceptedCount = 0;
    let dismissedCount = 0;
    let resolvedCount = 0;
    let confidenceSum = 0;

    for (const item of items) {
      confidenceSum += item.confidenceScore ?? 0;
      if (item.status === "OPEN") {
        openCount += 1;
        if (item.severity === "CRITICAL" || item.severity === "HIGH") {
          urgentCount += 1;
        }
      } else if (item.status === "ACCEPTED") {
        acceptedCount += 1;
      } else if (item.status === "DISMISSED") {
        dismissedCount += 1;
      } else if (item.status === "RESOLVED") {
        resolvedCount += 1;
      }
    }

    const handledCount = acceptedCount + dismissedCount + resolvedCount;
    const handledRate =
      items.length > 0 ? Math.round((handledCount / items.length) * 100) : 0;
    const avgConfidence =
      items.length > 0 ? Math.round((confidenceSum / items.length) * 100) : 0;

    return {
      total,
      openCount,
      urgentCount,
      acceptedCount,
      dismissedCount,
      handledRate,
      avgConfidence,
    };
  }, [meta?.total, rawDrifts, summaryQuery.data?.data, summaryQuery.data?.meta?.total]);

  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    driftTypeFilter !== "ALL" ||
    severityFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    repoFilter !== "ALL";

  const handleResetFilters = () => {
    setSearchQuery("");
    setDriftTypeFilter("ALL");
    setSeverityFilter("ALL");
    setStatusFilter("ALL");
    setRepoFilter("ALL");
    setPage(1);
  };

  return (
    <RoleGate
      allowedRoles={DRIFTS_NAV_ITEM.allowedRoles}
      resourceLabel={DRIFTS_NAV_ITEM.label}
    >
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Hàng đợi Drift Alerts
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Phát hiện sai lệch giữa mã nguồn và tài liệu kỹ thuật sau mỗi PR /
              Commit. Bấm một cảnh báo để so sánh song song Code Diff vs AI
              Suggested Doc Diff và xử lý trong ≤ 3 click.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={driftsQuery.isFetching}
              onClick={() => {
                void Promise.all([
                  driftsQuery.refetch(),
                  summaryQuery.refetch(),
                ]);
              }}
            >
              <RefreshCw
                className={cn(
                  "mr-1.5 size-3.5",
                  driftsQuery.isFetching && "animate-spin"
                )}
              />
              Làm mới
            </Button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Cảnh báo đang mở (OPEN)
                </p>
                <p
                  data-testid="kpi-open-drifts"
                  className="mt-1 text-2xl font-semibold tracking-tight text-slate-900"
                >
                  {summaryQuery.isPending && driftsQuery.isPending
                    ? "—"
                    : kpi.openCount}
                </p>
              </div>
              <div className="flex size-9 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                <AlertTriangle className="size-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Critical / High cần xử lý gấp
                </p>
                <p
                  data-testid="kpi-urgent-drifts"
                  className={cn(
                    "mt-1 text-2xl font-semibold tracking-tight",
                    kpi.urgentCount > 0 ? "text-red-600" : "text-slate-900"
                  )}
                >
                  {summaryQuery.isPending && driftsQuery.isPending
                    ? "—"
                    : kpi.urgentCount}
                </p>
              </div>
              <div
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg",
                  kpi.urgentCount > 0
                    ? "bg-red-50 text-red-600"
                    : "bg-slate-100 text-slate-500"
                )}
              >
                <AlertOctagon className="size-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Tỷ lệ đã xử lý
                </p>
                <p
                  data-testid="kpi-handled-rate"
                  className="mt-1 text-2xl font-semibold tracking-tight text-emerald-700"
                >
                  {summaryQuery.isPending && driftsQuery.isPending
                    ? "—"
                    : `${kpi.handledRate}%`}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {kpi.acceptedCount} chấp nhận · {kpi.dismissedCount} bỏ qua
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
                  Độ tin cậy AI trung bình
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-slate-900">
                  {summaryQuery.isPending && driftsQuery.isPending
                    ? "—"
                    : `${kpi.avgConfidence}%`}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Tổng {kpi.total} cảnh báo
                </p>
              </div>
              <div className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Sparkles className="size-4" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Drift Alerts Table Card */}
        <Card className="border-slate-200 bg-white">
          <CardHeader className="space-y-3 pb-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="text-sm font-semibold text-slate-900">
                  Danh sách cảnh báo Drift
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Bấm trực tiếp vào bất kỳ hàng nào để mở màn hình so sánh Code
                  Diff vs AI Suggested Doc Diff.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {hasActiveFilter ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleResetFilters}
                    className="h-7 px-2 text-xs text-slate-500 hover:text-slate-900"
                  >
                    Xóa bộ lọc
                  </Button>
                ) : null}
                {meta ? (
                  <Badge
                    variant="outline"
                    className="w-fit font-mono text-[11px]"
                  >
                    {searchQuery.trim()
                      ? `${filteredDrifts.length} / ${meta.total}`
                      : `${meta.total}`}{" "}
                    cảnh báo
                  </Badge>
                ) : null}
              </div>
            </div>

            {/* Filters & Search Bar */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Tìm theo mã PR (#142), commit SHA, file nguồn, entity hoặc mô tả..."
                    aria-label="Tìm kiếm theo mã PR hoặc từ khóa"
                    data-testid="drifts-search-input"
                    className="h-9 bg-white pl-8 text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <Select
                    value={driftTypeFilter}
                    onValueChange={(value) => {
                      setDriftTypeFilter(value as DriftType | "ALL");
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Lọc theo phân loại Drift"
                      data-testid="drifts-type-filter"
                      className="h-9 w-full bg-white text-xs sm:w-40"
                    >
                      <SelectValue placeholder="Phân loại" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Mọi phân loại</SelectItem>
                      {DRIFT_TYPE_ORDER.map((type) => (
                        <SelectItem key={type} value={type}>
                          {DRIFT_TYPE_META[type].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={severityFilter}
                    onValueChange={(value) => {
                      setSeverityFilter(value as DriftSeverity | "ALL");
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Lọc theo mức độ Drift"
                      data-testid="drifts-severity-filter"
                      className="h-9 w-full bg-white text-xs sm:w-36"
                    >
                      <SelectValue placeholder="Mức độ" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Mọi mức độ</SelectItem>
                      {DRIFT_SEVERITY_ORDER.map((sev) => (
                        <SelectItem key={sev} value={sev}>
                          {DRIFT_SEVERITY_META[sev].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={statusFilter}
                    onValueChange={(value) => {
                      setStatusFilter(value as DriftStatus | "ALL");
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Lọc theo trạng thái Drift"
                      data-testid="drifts-status-filter"
                      className="h-9 w-full bg-white text-xs sm:w-36"
                    >
                      <SelectValue placeholder="Trạng thái" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Mọi trạng thái</SelectItem>
                      {DRIFT_STATUS_ORDER.map((status) => (
                        <SelectItem key={status} value={status}>
                          {DRIFT_STATUS_META[status].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={repoFilter}
                    onValueChange={(value) => {
                      setRepoFilter(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Lọc theo Repository"
                      className="h-9 w-full bg-white text-xs sm:w-44"
                    >
                      <SelectValue placeholder="Mọi Repository" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Mọi Repository</SelectItem>
                      {repos.map((repo) => (
                        <SelectItem
                          key={repo.id}
                          value={repo.id}
                          className="font-mono text-xs"
                        >
                          {repo.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={sortOrder}
                    onValueChange={(value) => {
                      setSortOrder(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Sắp xếp cảnh báo"
                      className="h-9 w-full bg-white text-xs sm:w-36"
                    >
                      <SelectValue placeholder="Sắp xếp" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="createdAt,desc">Mới nhất</SelectItem>
                      <SelectItem value="createdAt,asc">Cũ nhất</SelectItem>
                      <SelectItem value="confidenceScore,desc">
                        Độ tin cậy cao
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {driftsQuery.isPending ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((row) => (
                  <Skeleton key={row} className="h-16 w-full rounded-lg" />
                ))}
              </div>
            ) : driftsQuery.isError ? (
              <div className="space-y-3">
                <FormBanner
                  variant="error"
                  title="Không thể tải danh sách cảnh báo Drift"
                >
                  {isApiError(driftsQuery.error)
                    ? driftsQuery.error.message
                    : "Lỗi kết nối đến Drift Detection Service."}
                </FormBanner>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void driftsQuery.refetch()}
                >
                  <RefreshCw className="mr-1.5 size-3.5" />
                  Thử lại
                </Button>
              </div>
            ) : filteredDrifts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-14 text-center">
                <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="size-6" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {hasActiveFilter
                    ? "Không tìm thấy cảnh báo Drift khớp bộ lọc"
                    : "Zero Drift — Tài liệu đang đồng bộ với mã nguồn"}
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  {hasActiveFilter
                    ? "Thử xóa bộ lọc phân loại, mức độ hoặc mã PR để xem toàn bộ danh sách cảnh báo."
                    : "Hiện chưa ghi nhận sai lệch nào giữa code và tài liệu kỹ thuật trong Workspace."}
                </p>
                {hasActiveFilter ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleResetFilters}
                    className="mt-4"
                  >
                    Đặt lại bộ lọc
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                        <TableHead className="text-xs font-semibold text-slate-600">
                          Mức độ &amp; Loại
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-slate-600">
                          Tài liệu &amp; Sai lệch phát hiện
                        </TableHead>
                        <TableHead className="hidden text-xs font-semibold text-slate-600 md:table-cell">
                          PR / Commit
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-slate-600">
                          Trạng thái
                        </TableHead>
                        <TableHead className="text-right text-xs font-semibold text-slate-600">
                          Phát hiện
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredDrifts.map((drift) => {
                        const driftHref = `/w/${encodeURIComponent(wsId)}/drifts/${encodeURIComponent(drift.id)}`;
                        const repo = repoMap.get(drift.repositoryId);
                        const prNumber =
                          drift.prNumber ??
                          drift.groundingEvidence?.prNumber ??
                          null;
                        const commitSha =
                          drift.commitSha ??
                          drift.groundingEvidence?.commitSha ??
                          null;
                        const prUrl =
                          drift.groundingEvidence?.pullRequestUrl ?? null;
                        const commitUrl =
                          drift.groundingEvidence?.commitUrl ?? null;
                        const filePath =
                          drift.groundingEvidence?.filePath ?? null;
                        const codeEntity =
                          drift.groundingEvidence?.codeEntity ?? null;
                        const confidenceLabel = formatConfidencePercent(
                          drift.confidenceScore
                        );

                        return (
                          <TableRow
                            key={drift.id}
                            data-testid={`drift-row-${drift.id}`}
                            tabIndex={0}
                            onClick={() => router.push(driftHref)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                router.push(driftHref);
                              }
                            }}
                            className="group cursor-pointer align-top transition-colors hover:bg-slate-50/90 focus-visible:bg-slate-50 focus-visible:outline-none"
                          >
                            <TableCell className="py-3.5">
                              <div className="flex flex-col items-start gap-1.5">
                                <DriftSeverityBadge severity={drift.severity} />
                                <DriftTypeBadge driftType={drift.driftType} />
                              </div>
                            </TableCell>

                            <TableCell className="max-w-md py-3.5 whitespace-normal">
                              <div className="space-y-1">
                                <p className="text-sm font-semibold text-slate-900 group-hover:text-sky-700 group-hover:underline">
                                  {drift.documentTitle ??
                                    "Thực thể mã nguồn chưa có tài liệu"}
                                </p>
                                <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                                  {drift.explanation}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px] text-slate-500">
                                  {repo ? (
                                    <span className="inline-flex items-center gap-1 font-mono text-slate-600">
                                      <GitBranch className="size-3 text-slate-400" />
                                      {repo.fullName}
                                    </span>
                                  ) : null}
                                  {filePath ? (
                                    <span className="inline-flex items-center gap-1 truncate font-mono text-slate-500">
                                      <FileCode2 className="size-3 shrink-0 text-slate-400" />
                                      <span className="max-w-[220px] truncate">
                                        {filePath}
                                      </span>
                                    </span>
                                  ) : null}
                                  {codeEntity ? (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700">
                                      {codeEntity}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="hidden py-3.5 md:table-cell">
                              <div className="space-y-1.5">
                                {prNumber !== null ? (
                                  <div className="flex items-center gap-1">
                                    <GitPullRequest className="size-3.5 text-slate-400" />
                                    {isSafeHref(prUrl) ? (
                                      <a
                                        href={prUrl as string}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(event) =>
                                          event.stopPropagation()
                                        }
                                        className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-900 hover:underline"
                                      >
                                        #{prNumber}
                                        <ExternalLink className="size-2.5 text-slate-400" />
                                      </a>
                                    ) : (
                                      <span className="font-mono text-xs font-semibold text-slate-900">
                                        #{prNumber}
                                      </span>
                                    )}
                                  </div>
                                ) : null}

                                {commitSha ? (
                                  <div className="flex items-center gap-1">
                                    <GitCommitHorizontal className="size-3.5 text-slate-400" />
                                    {isSafeHref(commitUrl) ? (
                                      <a
                                        href={commitUrl as string}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(event) =>
                                          event.stopPropagation()
                                        }
                                        className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-slate-200"
                                      >
                                        {formatShortSha(commitSha)}
                                        <ExternalLink className="size-2.5 text-slate-400" />
                                      </a>
                                    ) : (
                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                                        {formatShortSha(commitSha)}
                                      </span>
                                    )}
                                  </div>
                                ) : null}
                              </div>
                            </TableCell>

                            <TableCell className="py-3.5">
                              <div className="flex flex-col items-start gap-1">
                                <DriftStatusBadge status={drift.status} />
                                {confidenceLabel ? (
                                  <span className="font-mono text-[10px] text-slate-400">
                                    AI {confidenceLabel}
                                  </span>
                                ) : null}
                              </div>
                            </TableCell>

                            <TableCell className="py-3.5 text-right">
                              <div className="flex flex-col items-end gap-1.5">
                                <span className="text-xs text-slate-500">
                                  {formatRelativeDateTime(drift.createdAt)}
                                </span>
                                <Link
                                  href={driftHref}
                                  onClick={(event) => event.stopPropagation()}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 transition-colors hover:text-slate-900"
                                >
                                  So sánh Diff
                                  <ArrowUpRight className="size-3.5" />
                                </Link>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* 1-based Pagination */}
                {meta && meta.totalPages > 1 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                    <span>
                      Trang{" "}
                      <strong className="text-slate-900">{meta.page}</strong> /{" "}
                      {meta.totalPages} ({meta.total} cảnh báo)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="h-8 px-2.5 text-xs"
                      >
                        <ChevronLeft className="mr-1 size-3.5" />
                        Trước
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={page >= meta.totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(meta.totalPages, p + 1))
                        }
                        className="h-8 px-2.5 text-xs"
                      >
                        Sau
                        <ChevronRight className="ml-1 size-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </RoleGate>
  );
}
