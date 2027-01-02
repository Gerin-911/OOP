"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCode2,
  FileText,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import {
  DOCUMENT_STATUS_META,
  DRIFT_SEVERITY_META,
  hasRequiredRole,
  isApiError,
  type DocumentStatus,
  type DriftSeverity,
  type GenerateDocRequest,
  type JobAccepted,
  type Repository,
} from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
import { RoleGate } from "@/components/auth/role-gate";
import {
  AiAutoDocDialog,
  type AutoDocPrefill,
} from "@/components/docs/ai-autodoc-dialog";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { findNavItemBySegment } from "@/config/navigation";
import { services } from "@/lib/api-client";
import {
  COVERAGE_GAP_KIND_META,
  computeCoverageGaps,
  type CoverageGapItem,
} from "@/lib/coverage-gaps";
import {
  DOCUMENT_STATUS_ORDER,
  TEMPLATE_DOC_TYPE_META,
  canGenerateOrCreateDoc,
} from "@/lib/doc-helpers";
import { formatRelativeDateTime, formatShortSha } from "@/lib/repo-status";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/providers/workspace-provider";

const DOCS_NAV_ITEM = findNavItemBySegment("docs");
const PAGE_SIZE = 10;

interface ActiveAiJob {
  job: JobAccepted;
  payload: GenerateDocRequest;
  createdAt: string;
}

export default function DocsPage() {
  const { wsId, currentRole } = useWorkspace();

  const [activeTab, setActiveTab] = useState<"docs" | "gaps">("docs");
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [repoFilter, setRepoFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | "ALL">(
    "ALL"
  );
  const [sortOrder, setSortOrder] = useState<string>("updatedAt,desc");

  // Coverage Gaps filters
  const [gapSearch, setGapSearch] = useState("");
  const [gapRepoFilter, setGapRepoFilter] = useState<string>("ALL");
  const [gapPriorityFilter, setGapPriorityFilter] = useState<
    DriftSeverity | "ALL"
  >("ALL");

  // AI Auto-Doc modal state
  const [autoDocOpen, setAutoDocOpen] = useState(false);
  const [autoDocPrefill, setAutoDocPrefill] = useState<AutoDocPrefill | null>(
    null
  );
  const [recentAiJob, setRecentAiJob] = useState<ActiveAiJob | null>(null);

  const canGenerate = canGenerateOrCreateDoc(currentRole);
  const canReadDrifts = hasRequiredRole(currentRole, [
    "DEVELOPER",
    "STAFF",
    "TECH_LEAD",
  ]);

  // Connected repositories
  const reposQuery = useQuery({
    queryKey: ["repos", wsId],
    enabled: Boolean(wsId),
    queryFn: async () => {
      const response = await services.repos.listRepos(wsId);
      return response.data;
    },
  });

  // Paginated document list for the main table
  const docsQuery = useQuery({
    queryKey: [
      "docs",
      wsId,
      page,
      keyword.trim(),
      repoFilter,
      statusFilter,
      sortOrder,
    ],
    enabled: Boolean(wsId),
    queryFn: async () => {
      return services.docs.listDocs(wsId, {
        repositoryId: repoFilter === "ALL" ? undefined : repoFilter,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        keyword: keyword.trim() || undefined,
        page,
        size: PAGE_SIZE,
        sort: sortOrder,
      });
    },
  });

  // Full workspace doc summary for KPI counters & Coverage Gaps calculation
  const allDocsSummaryQuery = useQuery({
    queryKey: ["workspace-docs-summary", wsId],
    enabled: Boolean(wsId),
    retry: false,
    queryFn: async () => {
      const response = await services.docs.listDocs(wsId, {
        page: 1,
        size: 100,
        sort: "updatedAt,desc",
      });
      return response;
    },
  });

  // Drifts used to discover undocumented entities / outdated modules (only for DEVELOPER/STAFF/TECH_LEAD per OpenAPI v1.0.0)
  const driftsQuery = useQuery({
    queryKey: ["workspace-drifts-gaps", wsId],
    enabled: Boolean(wsId && canReadDrifts),
    retry: false,
    queryFn: async () => {
      const response = await services.drifts.listDrifts(wsId, {
        page: 1,
        size: 50,
        sort: "createdAt,desc",
      });
      return response.data;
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

  const paginatedDocs = useMemo(
    () => docsQuery.data?.data ?? [],
    [docsQuery.data?.data]
  );
  const docsMeta = docsQuery.data?.meta;

  const summaryDocs = useMemo(
    () => allDocsSummaryQuery.data?.data ?? paginatedDocs,
    [allDocsSummaryQuery.data?.data, paginatedDocs]
  );

  const drifts = useMemo(
    () => (driftsQuery.isSuccess ? driftsQuery.data : []),
    [driftsQuery.data, driftsQuery.isSuccess]
  );
  const driftsRestricted =
    Boolean(currentRole && !canReadDrifts) ||
    (driftsQuery.isError &&
      isApiError(driftsQuery.error) &&
      driftsQuery.error.status === 403);

  const coverageGaps = useMemo(
    () =>
      computeCoverageGaps({
        repos,
        docs: summaryDocs,
        drifts,
      }),
    [drifts, repos, summaryDocs]
  );

  const filteredGaps = useMemo(() => {
    const q = gapSearch.trim().toLowerCase();
    return coverageGaps.filter((gap) => {
      if (gapRepoFilter !== "ALL" && gap.repositoryId !== gapRepoFilter) {
        return false;
      }
      if (gapPriorityFilter !== "ALL" && gap.priority !== gapPriorityFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      const haystack = `${gap.title} ${gap.description} ${gap.repositoryName} ${gap.targetPath} ${gap.codeEntity ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [coverageGaps, gapPriorityFilter, gapRepoFilter, gapSearch]);

  const kpi = useMemo(() => {
    const total =
      allDocsSummaryQuery.data?.meta?.total ??
      docsMeta?.total ??
      summaryDocs.length;
    let published = 0;
    let pendingReview = 0;
    for (const doc of summaryDocs) {
      if (doc.status === "PUBLISHED") published += 1;
      if (doc.status === "IN_REVIEW" || doc.status === "PENDING_MANAGER") {
        pendingReview += 1;
      }
    }
    return {
      total,
      published,
      pendingReview,
      gaps: coverageGaps.length,
    };
  }, [
    allDocsSummaryQuery.data?.meta?.total,
    coverageGaps.length,
    docsMeta?.total,
    summaryDocs,
  ]);

  const openAutoDocBlank = () => {
    setAutoDocPrefill(null);
    setAutoDocOpen(true);
  };

  const openAutoDocFromGap = (gap: CoverageGapItem) => {
    setAutoDocPrefill({
      id: gap.id,
      repositoryId: gap.repositoryId,
      scope: gap.scope,
      path: gap.targetPath,
      suggestedDocType: gap.suggestedDocType,
      label: `${gap.title} (${gap.repositoryName})`,
    });
    setAutoDocOpen(true);
  };

  const handleRefreshAll = () => {
    const tasks: Array<Promise<unknown>> = [
      docsQuery.refetch(),
      allDocsSummaryQuery.refetch(),
      reposQuery.refetch(),
    ];
    if (canReadDrifts) {
      tasks.push(driftsQuery.refetch());
    }
    void Promise.all(tasks);
  };

  const triggerAiButton = (
    <Button
      type="button"
      size="sm"
      data-testid="open-autodoc-button"
      disabled={!canGenerate}
      onClick={openAutoDocBlank}
    >
      <Sparkles className="mr-1.5 size-4" />
      Sinh tài liệu AI
    </Button>
  );

  return (
    <RoleGate
      allowedRoles={DOCS_NAV_ITEM.allowedRoles}
      resourceLabel={DOCS_NAV_ITEM.label}
    >
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Tài liệu kỹ thuật &amp; AI Auto-Doc
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Quản lý tài liệu Markdown trong Workspace, rà soát khoảng trống độ
              phủ mã nguồn và kích hoạt AI sinh bản nháp có bằng chứng căn cứ.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={docsQuery.isFetching}
              onClick={handleRefreshAll}
            >
              <RefreshCw
                className={cn(
                  "mr-1.5 size-3.5",
                  docsQuery.isFetching && "animate-spin"
                )}
              />
              Làm mới
            </Button>

            {canGenerate ? (
              triggerAiButton
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex">{triggerAiButton}</span>
                </TooltipTrigger>
                <TooltipContent>
                  Chỉ Developer hoặc Tech Lead được sinh tài liệu AI và tạo bản
                  nháp (theo OpenAPI v1.0.0)
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Active Async AI Auto-Doc Job Banner */}
        {recentAiJob ? (
          <div
            data-testid="active-autodoc-job-banner"
            className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  Đang chạy tác vụ AI Auto-Doc (Job{" "}
                  <code className="font-mono">
                    {recentAiJob.job.jobId.slice(0, 8)}
                  </code>
                  )
                </p>
                <p className="text-emerald-800">
                  Phạm vi{" "}
                  <code className="font-mono">{recentAiJob.payload.scope}</code>{" "}
                  tại{" "}
                  <code className="font-mono">{recentAiJob.payload.path}</code>.
                  Bản nháp sẽ xuất hiện trong danh sách ngay khi AI Engine hoàn
                  tất.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRefreshAll}
                className="h-7 border-emerald-300 bg-white text-xs text-emerald-900 hover:bg-emerald-100"
              >
                <RefreshCw className="mr-1 size-3" />
                Kiểm tra bản nháp mới
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Đóng thông báo tác vụ AI"
                onClick={() => setRecentAiJob(null)}
                className="size-7 p-0 text-emerald-700 hover:bg-emerald-100"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}

        {/* Summary KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Tổng tài liệu
                </p>
                <p
                  data-testid="kpi-total-docs"
                  className="mt-1 text-2xl font-semibold tracking-tight text-slate-900"
                >
                  {docsQuery.isPending && allDocsSummaryQuery.isPending
                    ? "—"
                    : kpi.total}
                </p>
              </div>
              <div className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <FileText className="size-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Đã xuất bản
                </p>
                <p
                  data-testid="kpi-published-docs"
                  className="mt-1 text-2xl font-semibold tracking-tight text-emerald-700"
                >
                  {allDocsSummaryQuery.isPending ? "—" : kpi.published}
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
                  Đang chờ duyệt
                </p>
                <p
                  data-testid="kpi-pending-docs"
                  className="mt-1 text-2xl font-semibold tracking-tight text-sky-700"
                >
                  {allDocsSummaryQuery.isPending ? "—" : kpi.pendingReview}
                </p>
              </div>
              <div className="flex size-9 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                <Clock className="size-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Coverage Gaps cần xử lý
                </p>
                <p
                  data-testid="kpi-coverage-gaps"
                  className={cn(
                    "mt-1 text-2xl font-semibold tracking-tight",
                    kpi.gaps > 0 ? "text-amber-700" : "text-slate-900"
                  )}
                >
                  {reposQuery.isPending ? "—" : kpi.gaps}
                </p>
              </div>
              <div
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg",
                  kpi.gaps > 0
                    ? "bg-amber-50 text-amber-700"
                    : "bg-slate-100 text-slate-500"
                )}
              >
                <Layers className="size-4" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Workspace Tabs: Documents vs Documentation Coverage Gaps */}
        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as "docs" | "gaps")}
          className="space-y-4"
        >
          <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
            <TabsTrigger
              value="docs"
              data-testid="tab-docs-list"
              className="gap-1.5 text-xs"
            >
              <FileText className="size-3.5" />
              Danh sách tài liệu
              <Badge
                variant="outline"
                className="ml-1 h-4 px-1.5 font-mono text-[10px]"
              >
                {kpi.total}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="gaps"
              data-testid="tab-coverage-gaps"
              className="gap-1.5 text-xs"
            >
              <Layers className="size-3.5" />
              Documentation Coverage Gaps
              <Badge
                variant="outline"
                className={cn(
                  "ml-1 h-4 px-1.5 font-mono text-[10px]",
                  kpi.gaps > 0
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : ""
                )}
              >
                {kpi.gaps}
              </Badge>
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Document List */}
          <TabsContent value="docs" className="mt-0 space-y-4">
            <Card className="border-slate-200 bg-white">
              <CardHeader className="space-y-3 pb-4">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Tất cả tài liệu trong Workspace
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Chọn một tài liệu để mở trình soạn thảo Split-View
                      Markdown, kiểm tra Bằng chứng căn cứ hoặc gửi duyệt.
                    </CardDescription>
                  </div>
                  {docsMeta ? (
                    <Badge
                      variant="outline"
                      className="w-fit font-mono text-[11px]"
                    >
                      {docsMeta.total} tài liệu
                    </Badge>
                  ) : null}
                </div>

                {/* Filter Toolbar */}
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={keyword}
                      onChange={(event) => {
                        setKeyword(event.target.value);
                        setPage(1);
                      }}
                      placeholder="Tìm theo tiêu đề tài liệu, đường dẫn file..."
                      aria-label="Tìm kiếm tài liệu"
                      data-testid="docs-search-input"
                      className="h-9 bg-white pl-8 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Select
                      value={repoFilter}
                      onValueChange={(value) => {
                        setRepoFilter(value);
                        setPage(1);
                      }}
                    >
                      <SelectTrigger
                        aria-label="Lọc theo Repository"
                        className="h-9 w-full bg-white text-xs sm:w-48"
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
                      value={statusFilter}
                      onValueChange={(value) => {
                        setStatusFilter(value as DocumentStatus | "ALL");
                        setPage(1);
                      }}
                    >
                      <SelectTrigger
                        aria-label="Lọc theo trạng thái tài liệu"
                        data-testid="docs-status-filter"
                        className="h-9 w-full bg-white text-xs sm:w-44"
                      >
                        <SelectValue placeholder="Mọi trạng thái" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">Mọi trạng thái</SelectItem>
                        {DOCUMENT_STATUS_ORDER.map((status) => (
                          <SelectItem key={status} value={status}>
                            {DOCUMENT_STATUS_META[status].label}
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
                        aria-label="Sắp xếp tài liệu"
                        className="h-9 w-full bg-white text-xs sm:w-40"
                      >
                        <SelectValue placeholder="Sắp xếp" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="updatedAt,desc">
                          Cập nhật mới nhất
                        </SelectItem>
                        <SelectItem value="title,asc">Tiêu đề A → Z</SelectItem>
                        <SelectItem value="submittedAt,desc">
                          Gửi duyệt gần nhất
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {docsQuery.isPending ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((row) => (
                      <Skeleton key={row} className="h-14 w-full rounded-lg" />
                    ))}
                  </div>
                ) : docsQuery.isError ? (
                  <div className="space-y-3">
                    <FormBanner
                      variant="error"
                      title="Không thể tải danh sách tài liệu"
                    >
                      {isApiError(docsQuery.error)
                        ? docsQuery.error.message
                        : "Không thể kết nối đến Document Service."}
                    </FormBanner>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void docsQuery.refetch()}
                    >
                      <RefreshCw className="mr-1.5 size-3.5" />
                      Thử lại
                    </Button>
                  </div>
                ) : paginatedDocs.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 px-4 py-12 text-center">
                    <FileText className="mx-auto mb-2.5 size-8 text-slate-300" />
                    <p className="text-sm font-semibold text-slate-800">
                      {keyword.trim() ||
                      repoFilter !== "ALL" ||
                      statusFilter !== "ALL"
                        ? "Không tìm thấy tài liệu khớp bộ lọc"
                        : "Workspace chưa có tài liệu nào"}
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                      {keyword.trim() ||
                      repoFilter !== "ALL" ||
                      statusFilter !== "ALL"
                        ? "Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc trạng thái / repository."
                        : "Kích hoạt AI Auto-Doc để đọc mã nguồn và sinh bản nháp tài liệu kỹ thuật đầu tiên kèm bằng chứng căn cứ."}
                    </p>
                    {canGenerate &&
                    !keyword.trim() &&
                    repoFilter === "ALL" &&
                    statusFilter === "ALL" ? (
                      <Button
                        type="button"
                        size="sm"
                        className="mt-4"
                        onClick={openAutoDocBlank}
                      >
                        <Sparkles className="mr-1.5 size-3.5" />
                        Sinh tài liệu bằng AI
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
                              Tài liệu &amp; Đường dẫn
                            </TableHead>
                            <TableHead className="hidden text-xs font-semibold text-slate-600 md:table-cell">
                              Repository
                            </TableHead>
                            <TableHead className="text-xs font-semibold text-slate-600">
                              Trạng thái
                            </TableHead>
                            <TableHead className="hidden text-xs font-semibold text-slate-600 sm:table-cell">
                              Phiên bản &amp; Tác giả
                            </TableHead>
                            <TableHead className="text-right text-xs font-semibold text-slate-600">
                              Cập nhật
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paginatedDocs.map((doc) => {
                            const statusMeta = DOCUMENT_STATUS_META[doc.status];
                            const repo = repoMap.get(doc.repositoryId);
                            const docHref = `/w/${encodeURIComponent(wsId)}/docs/${encodeURIComponent(doc.id)}`;

                            return (
                              <TableRow
                                key={doc.id}
                                data-testid={`doc-row-${doc.id}`}
                                className="group transition-colors hover:bg-slate-50/80"
                              >
                                <TableCell className="max-w-xs py-3 whitespace-normal sm:max-w-sm">
                                  <Link
                                    href={docHref}
                                    className="block space-y-1 focus-visible:outline-none"
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-sm font-semibold text-slate-900 group-hover:text-sky-700 group-hover:underline">
                                        {doc.title}
                                      </span>
                                      {(doc.openDriftCount ?? 0) > 0 ? (
                                        <span className="inline-flex items-center gap-1 rounded border border-orange-200 bg-orange-50 px-1.5 py-0.5 text-[10px] font-medium text-orange-800">
                                          <AlertTriangle className="size-2.5" />
                                          {doc.openDriftCount} Drift
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="truncate font-mono text-[11px] text-slate-500">
                                      {doc.filePath}
                                    </p>
                                  </Link>
                                </TableCell>

                                <TableCell className="hidden py-3 md:table-cell">
                                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700">
                                    <GitBranch className="size-3.5 shrink-0 text-slate-400" />
                                    <span className="max-w-[180px] truncate">
                                      {repo?.fullName ?? doc.repositoryId}
                                    </span>
                                  </span>
                                </TableCell>

                                <TableCell className="py-3">
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                                      statusMeta.badgeClass
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        "size-1.5 rounded-full",
                                        statusMeta.dotClass
                                      )}
                                    />
                                    {statusMeta.label}
                                  </span>
                                </TableCell>

                                <TableCell className="hidden py-3 sm:table-cell">
                                  <div className="space-y-0.5">
                                    <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                                      v{doc.currentVersion}
                                    </span>
                                    <p className="text-xs text-slate-500">
                                      {doc.ownerName}
                                    </p>
                                  </div>
                                </TableCell>

                                <TableCell className="py-3 text-right">
                                  <div className="flex flex-col items-end gap-1">
                                    <span className="text-xs text-slate-500">
                                      {formatRelativeDateTime(doc.updatedAt)}
                                    </span>
                                    <Link
                                      href={docHref}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 transition-colors hover:text-slate-900"
                                    >
                                      Mở
                                      <ArrowUpRight className="size-3" />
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
                    {docsMeta && docsMeta.totalPages > 1 ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                        <span>
                          Trang{" "}
                          <strong className="text-slate-900">
                            {docsMeta.page}
                          </strong>{" "}
                          / {docsMeta.totalPages} ({docsMeta.total} tài liệu)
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
                            disabled={page >= docsMeta.totalPages}
                            onClick={() =>
                              setPage((p) =>
                                Math.min(docsMeta.totalPages, p + 1)
                              )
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
          </TabsContent>

          {/* TAB 2: Documentation Coverage Gaps */}
          <TabsContent value="gaps" className="mt-0 space-y-4">
            <Card className="border-slate-200 bg-white">
              <CardHeader className="space-y-3 pb-4">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <CardTitle className="text-sm font-semibold text-slate-900">
                      Documentation Coverage Gaps
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Tổng hợp các Repository, Module hoặc Entity mã nguồn chưa
                      có tài liệu hoặc cần cập nhật từ dữ liệu{" "}
                      <code className="font-mono">/repos</code>,{" "}
                      <code className="font-mono">/docs</code> và{" "}
                      <code className="font-mono">/drifts</code>.
                    </CardDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className="w-fit font-mono text-[11px]"
                  >
                    {filteredGaps.length} khoảng trống
                  </Badge>
                </div>

                {/* Coverage Gap Filters */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={gapSearch}
                      onChange={(event) => setGapSearch(event.target.value)}
                      placeholder="Tìm theo đường dẫn file, entity hoặc tên repository..."
                      aria-label="Tìm kiếm Coverage Gaps"
                      className="h-9 bg-white pl-8 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Select
                      value={gapRepoFilter}
                      onValueChange={setGapRepoFilter}
                    >
                      <SelectTrigger
                        aria-label="Lọc gap theo Repository"
                        className="h-9 w-full bg-white text-xs sm:w-48"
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
                      value={gapPriorityFilter}
                      onValueChange={(value) =>
                        setGapPriorityFilter(value as DriftSeverity | "ALL")
                      }
                    >
                      <SelectTrigger
                        aria-label="Lọc gap theo mức ưu tiên"
                        className="h-9 w-full bg-white text-xs sm:w-40"
                      >
                        <SelectValue placeholder="Mọi mức ưu tiên" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">Mọi mức ưu tiên</SelectItem>
                        <SelectItem value="CRITICAL">Critical</SelectItem>
                        <SelectItem value="HIGH">High</SelectItem>
                        <SelectItem value="MEDIUM">Medium</SelectItem>
                        <SelectItem value="LOW">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {driftsRestricted ? (
                  <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                    <ShieldAlert className="mt-0.5 size-4 shrink-0 text-slate-400" />
                    <p>
                      Đang hiển thị khoảng trống độ phủ ở cấp Repository từ{" "}
                      <code className="font-mono">/repos</code> và{" "}
                      <code className="font-mono">/docs</code>. Khoảng trống ở
                      cấp thực thể mã nguồn từ{" "}
                      <code className="font-mono">/drifts</code> chỉ khả dụng
                      cho vai trò <code className="font-mono">DEVELOPER</code>,{" "}
                      <code className="font-mono">STAFF</code> và{" "}
                      <code className="font-mono">TECH_LEAD</code> theo OpenAPI
                      v1.0.0.
                    </p>
                  </div>
                ) : null}
              </CardHeader>

              <CardContent>
                {reposQuery.isPending || allDocsSummaryQuery.isPending ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-28 w-full rounded-xl" />
                    ))}
                  </div>
                ) : filteredGaps.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 px-4 py-12 text-center">
                    <CheckCircle2 className="mx-auto mb-2.5 size-8 text-emerald-500" />
                    <p className="text-sm font-semibold text-slate-800">
                      {coverageGaps.length === 0
                        ? "Độ phủ tài liệu đang rất tốt"
                        : "Không có khoảng trống nào khớp bộ lọc"}
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                      {coverageGaps.length === 0
                        ? "Mọi repository đã kết nối đều có tài liệu chuẩn và chưa phát hiện thực thể mã nguồn bị bỏ sót."
                        : "Thử thay đổi bộ lọc mức độ ưu tiên hoặc từ khóa để xem toàn bộ Coverage Gaps."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredGaps.map((gap) => {
                      const priorityMeta = DRIFT_SEVERITY_META[gap.priority];
                      const kindMeta = COVERAGE_GAP_KIND_META[gap.kind];
                      const docTypeMeta =
                        TEMPLATE_DOC_TYPE_META[gap.suggestedDocType];

                      const generateGapButton = (
                        <Button
                          type="button"
                          size="sm"
                          data-testid={`generate-from-gap-${gap.id}`}
                          disabled={!canGenerate}
                          onClick={() => openAutoDocFromGap(gap)}
                          className="shrink-0"
                        >
                          <Sparkles className="mr-1.5 size-3.5" />
                          Sinh tài liệu bằng AI
                        </Button>
                      );

                      return (
                        <div
                          key={gap.id}
                          data-testid={`coverage-gap-card-${gap.id}`}
                          className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 md:flex-row md:items-center"
                        >
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                                  priorityMeta.badgeClass
                                )}
                              >
                                <span
                                  className={cn(
                                    "size-1.5 rounded-full",
                                    priorityMeta.dotClass
                                  )}
                                />
                                {priorityMeta.label}
                              </span>

                              <span
                                className={cn(
                                  "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                                  kindMeta.badgeClass
                                )}
                              >
                                {kindMeta.label}
                              </span>

                              <span
                                className={cn(
                                  "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium",
                                  docTypeMeta.badgeClass
                                )}
                              >
                                Gợi ý: {docTypeMeta.label}
                              </span>
                            </div>

                            <div>
                              <h3 className="text-sm font-semibold text-slate-900">
                                {gap.title}
                              </h3>
                              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                                {gap.description}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600">
                              <span className="inline-flex items-center gap-1 font-mono font-medium text-slate-800">
                                <GitBranch className="size-3 text-slate-400" />
                                {gap.repositoryName}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
                                <FileCode2 className="size-3 text-slate-400" />
                                {gap.targetPath}
                              </span>
                              {gap.codeEntity ? (
                                <span className="rounded bg-violet-50 px-1.5 py-0.5 font-mono font-medium text-violet-700 ring-1 ring-violet-200">
                                  {gap.codeEntity}
                                </span>
                              ) : null}
                              {gap.prNumber !== null ? (
                                <span className="inline-flex items-center gap-1 font-mono text-slate-500">
                                  <GitPullRequest className="size-3" />#
                                  {gap.prNumber}
                                </span>
                              ) : null}
                              {gap.commitSha ? (
                                <span className="inline-flex items-center gap-1 font-mono text-slate-500">
                                  <GitCommitHorizontal className="size-3" />
                                  {formatShortSha(gap.commitSha)}
                                </span>
                              ) : null}
                            </div>

                            {/* Coverage Bar */}
                            <div className="flex items-center gap-2.5 pt-0.5">
                              <span className="text-[11px] font-medium text-slate-500">
                                Độ phủ ước tính
                              </span>
                              <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={cn(
                                    "h-full rounded-full",
                                    gap.coveragePercent === 0
                                      ? "bg-red-500"
                                      : gap.coveragePercent < 50
                                        ? "bg-amber-500"
                                        : "bg-sky-500"
                                  )}
                                  style={{
                                    width: `${Math.max(4, gap.coveragePercent)}%`,
                                  }}
                                />
                              </div>
                              <span className="font-mono text-[11px] font-semibold text-slate-700">
                                {gap.coveragePercent}%
                              </span>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center justify-end">
                            {canGenerate ? (
                              generateGapButton
                            ) : (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="inline-flex">
                                    {generateGapButton}
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>
                                  Chỉ Developer hoặc Tech Lead được kích hoạt AI
                                  Auto-Doc
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* AI Auto-Doc & Manual Draft Dialog */}
        <AiAutoDocDialog
          wsId={wsId}
          open={autoDocOpen}
          onOpenChange={setAutoDocOpen}
          repos={repos}
          prefill={autoDocPrefill}
          onJobAccepted={(job, payload) => {
            setRecentAiJob({
              job,
              payload,
              createdAt: new Date().toISOString(),
            });
          }}
        />
      </div>
    </RoleGate>
  );
}
