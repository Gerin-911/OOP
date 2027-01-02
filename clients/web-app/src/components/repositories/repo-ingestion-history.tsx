"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitCommitHorizontal,
  GitPullRequest,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";
import {
  DRIFT_SEVERITY_META,
  DRIFT_STATUS_META,
  DRIFT_TYPE_META,
  isApiError,
  type DriftSeverity,
  type DriftStatus,
  type Repository,
} from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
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
import { services } from "@/lib/api-client";
import { formatRelativeDateTime, formatShortSha } from "@/lib/repo-status";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

interface RepoIngestionHistoryProps {
  wsId: string;
  repo: Repository;
}

export function RepoIngestionHistory({
  wsId,
  repo,
}: RepoIngestionHistoryProps) {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<DriftStatus | "ALL">("ALL");
  const [severityFilter, setSeverityFilter] = useState<DriftSeverity | "ALL">(
    "ALL"
  );
  const [keyword, setKeyword] = useState("");

  const driftsQuery = useQuery({
    queryKey: [
      "repo-drifts",
      wsId,
      repo.id,
      page,
      statusFilter,
      severityFilter,
    ],
    enabled: Boolean(wsId && repo.id),
    retry: false,
    queryFn: async () => {
      return services.drifts.listDrifts(wsId, {
        repositoryId: repo.id,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        severity: severityFilter === "ALL" ? undefined : severityFilter,
        page,
        size: PAGE_SIZE,
        sort: "createdAt,desc",
      });
    },
  });

  const items = useMemo(
    () => driftsQuery.data?.data ?? [],
    [driftsQuery.data?.data]
  );
  const meta = driftsQuery.data?.meta;

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) {
      return items;
    }
    return items.filter((item) => {
      const prText = item.prNumber ? `#${item.prNumber}` : "";
      const sha = item.commitSha ?? item.groundingEvidence?.commitSha ?? "";
      const filePath = item.groundingEvidence?.filePath ?? "";
      const codeEntity = item.groundingEvidence?.codeEntity ?? "";
      const haystack = `${prText} ${sha} ${item.documentTitle ?? ""} ${item.explanation} ${filePath} ${codeEntity}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [items, keyword]);

  const isForbidden =
    driftsQuery.isError &&
    isApiError(driftsQuery.error) &&
    driftsQuery.error.status === 403;

  return (
    <Card className="border-slate-200 bg-white">
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="text-sm font-semibold text-slate-900">
              Lịch sử Pull Request &amp; Commit đã ingest
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Danh sách sự kiện PR / Commit đã qua phân tích AST &amp; kiểm tra
              Drift của{" "}
              <code className="font-mono text-[11px] text-slate-700">
                {repo.fullName}
              </code>
              .
            </CardDescription>
          </div>
          {meta ? (
            <Badge variant="outline" className="w-fit font-mono text-[11px]">
              {meta.total} bản ghi
            </Badge>
          ) : null}
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tìm theo mã PR (#42), commit SHA, file hoặc mô tả..."
              aria-label="Tìm kiếm lịch sử PR và Commit"
              className="h-9 pl-8 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as DriftStatus | "ALL");
                setPage(1);
              }}
            >
              <SelectTrigger
                aria-label="Lọc theo trạng thái Drift"
                className="h-9 w-40 text-xs"
              >
                <SelectValue placeholder="Trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Mọi trạng thái</SelectItem>
                <SelectItem value="OPEN">Open</SelectItem>
                <SelectItem value="ACCEPTED">Accepted</SelectItem>
                <SelectItem value="DISMISSED">Dismissed</SelectItem>
                <SelectItem value="RESOLVED">Resolved</SelectItem>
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
                className="h-9 w-36 text-xs"
              >
                <SelectValue placeholder="Mức độ" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Mọi mức độ</SelectItem>
                <SelectItem value="CRITICAL">Critical</SelectItem>
                <SelectItem value="HIGH">High</SelectItem>
                <SelectItem value="MEDIUM">Medium</SelectItem>
                <SelectItem value="LOW">Low</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {driftsQuery.isPending ? (
          <div className="space-y-2">
            {[1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : isForbidden ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 text-xs text-slate-600">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-slate-500" />
            <div className="space-y-1">
              <p className="font-medium text-slate-800">
                Endpoint lịch sử Drift hiện giới hạn cho Developer, Staff và
                Tech Lead
              </p>
              <p>
                Theo OpenAPI v1.0.0, <code className="font-mono">GET /workspaces/&#123;wsId&#125;/drifts</code>{" "}
                chỉ mở cho <code className="font-mono">DEVELOPER</code>,{" "}
                <code className="font-mono">STAFF</code> và{" "}
                <code className="font-mono">TECH_LEAD</code>. Lịch sử PR/Commit
                độc lập sẽ tự động hiển thị đầy đủ cho Admin khi TV2 bổ sung
                endpoint <code className="font-mono">/repos/&#123;repoId&#125;/pulls</code>.
              </p>
            </div>
          </div>
        ) : driftsQuery.isError ? (
          <div className="space-y-3">
            <FormBanner variant="error" title="Không thể tải lịch sử PR / Commit">
              {isApiError(driftsQuery.error)
                ? driftsQuery.error.message
                : "Lỗi khi kết nối đến dịch vụ Drift / Ingestion."}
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
        ) : filteredItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 px-4 py-10 text-center">
            <GitPullRequest className="mx-auto mb-2 size-7 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">
              Chưa có PR hoặc Commit nào khớp bộ lọc
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Khi có Pull Request mới hoặc bạn kích hoạt Resync thủ công, lịch
              sử ingest sẽ xuất hiện tại đây.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-lg border border-slate-200">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                    <TableHead className="text-xs font-semibold text-slate-600">
                      PR / Commit
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-slate-600">
                      Thay đổi &amp; Tài liệu liên quan
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-slate-600">
                      Phân loại &amp; Mức độ
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-slate-600">
                      Trạng thái
                    </TableHead>
                    <TableHead className="text-right text-xs font-semibold text-slate-600">
                      Thời gian
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((item) => {
                    const prNumber =
                      item.prNumber ?? item.groundingEvidence?.prNumber ?? null;
                    const commitSha =
                      item.commitSha ??
                      item.groundingEvidence?.commitSha ??
                      null;
                    const prUrl =
                      item.groundingEvidence?.pullRequestUrl ?? null;
                    const commitUrl = item.groundingEvidence?.commitUrl ?? null;
                    const filePath = item.groundingEvidence?.filePath ?? null;
                    const codeEntity =
                      item.groundingEvidence?.codeEntity ?? null;

                    const severityMeta = DRIFT_SEVERITY_META[item.severity];
                    const typeMeta = DRIFT_TYPE_META[item.driftType];
                    const statusMeta = DRIFT_STATUS_META[item.status];

                    return (
                      <TableRow key={item.id} className="align-top">
                        <TableCell className="py-3">
                          <div className="space-y-1">
                            {prNumber !== null ? (
                              <div className="flex items-center gap-1.5">
                                <GitPullRequest className="size-3.5 text-slate-500" />
                                {prUrl ? (
                                  <a
                                    href={prUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-900 hover:underline"
                                  >
                                    PR #{prNumber}
                                    <ExternalLink className="size-3 text-slate-400" />
                                  </a>
                                ) : (
                                  <span className="font-mono text-xs font-semibold text-slate-900">
                                    PR #{prNumber}
                                  </span>
                                )}
                              </div>
                            ) : null}

                            <div className="flex items-center gap-1.5">
                              <GitCommitHorizontal className="size-3.5 text-slate-400" />
                              {commitUrl && commitSha ? (
                                <a
                                  href={commitUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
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
                          </div>
                        </TableCell>

                        <TableCell className="max-w-md py-3 whitespace-normal">
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-slate-900">
                              {item.documentTitle ?? "Tài liệu liên kết"}
                            </p>
                            <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                              {item.explanation}
                            </p>
                            {filePath ? (
                              <p className="truncate font-mono text-[11px] text-slate-500">
                                {filePath}
                                {codeEntity ? ` · ${codeEntity}` : ""}
                              </p>
                            ) : null}
                          </div>
                        </TableCell>

                        <TableCell className="py-3">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                                severityMeta.badgeClass
                              )}
                            >
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  severityMeta.dotClass
                                )}
                              />
                              {severityMeta.label}
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium",
                                typeMeta.badgeClass
                              )}
                            >
                              {typeMeta.label}
                            </span>
                          </div>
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

                        <TableCell className="py-3 text-right text-xs text-slate-500">
                          {formatRelativeDateTime(item.createdAt)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Pagination (1-based per OpenAPI v1.0.0) */}
            {meta && meta.totalPages > 1 ? (
              <div className="flex items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                <span>
                  Trang <strong className="text-slate-900">{meta.page}</strong>{" "}
                  / {meta.totalPages} ({meta.total} bản ghi)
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
  );
}
