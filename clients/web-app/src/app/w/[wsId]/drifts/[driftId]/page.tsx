"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  FileCode2,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Loader2,
  Lock,
  PenLine,
  RefreshCw,
  Save,
  Sparkles,
  Tag,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  isApiError,
  type DocumentDetail,
  type DriftActionRequest,
  type DriftAlert,
  type Repository,
  type Role,
} from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
import { RoleGate } from "@/components/auth/role-gate";
import {
  MarkdownEditorToolbar,
  applyMarkdownAction,
  type MarkdownFormatAction,
} from "@/components/docs/markdown-editor-toolbar";
import { MarkdownPreview } from "@/components/docs/markdown-preview";
import { DismissDriftDialog } from "@/components/drifts/dismiss-drift-dialog";
import {
  DriftSeverityBadge,
  DriftStatusBadge,
  DriftTypeBadge,
} from "@/components/drifts/drift-badges";
import { UnifiedDiffViewer } from "@/components/drifts/unified-diff-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { findNavItemBySegment, getWorkspaceHref } from "@/config/navigation";
import { services } from "@/lib/api-client";
import {
  buildSuggestedDocDiff,
  extractPreviewMarkdownFromPatch,
  parseUnifiedDiff,
} from "@/lib/diff-utils";
import { formatConfidencePercent, isSafeHref } from "@/lib/doc-helpers";
import {
  canActOnDrift,
  canViewDrifts,
  formatDriftShortLabel,
  getDriftActionDisabledReason,
} from "@/lib/drift-helpers";
import { formatRelativeDateTime, formatShortSha } from "@/lib/repo-status";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/providers/workspace-provider";

const DRIFTS_NAV_ITEM = findNavItemBySegment("drifts");

type DocPaneMode = "diff" | "preview";
type CompactPaneTab = "code" | "doc";
type EditSubTab = "edit" | "preview";

interface DriftDetailWorkspaceProps {
  wsId: string;
  drift: DriftAlert;
  linkedDoc: DocumentDetail | null;
  repo: Repository | null;
  currentRole: Role | null;
  queueIds: readonly string[];
}

function DriftDetailWorkspace({
  wsId,
  drift,
  linkedDoc,
  repo,
  currentRole,
  queueIds,
}: DriftDetailWorkspaceProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const canExecuteAction = canActOnDrift(currentRole) && drift.status === "OPEN";
  const disabledReason = getDriftActionDisabledReason(currentRole, drift);

  const initialEditablePatch =
    drift.suggestedPatch ?? linkedDoc?.content ?? "";

  const [compactTab, setCompactTab] = useState<CompactPaneTab>("code");
  const [docPaneMode, setDocPaneMode] = useState<DocPaneMode>("diff");
  const [isEditingPatch, setIsEditingPatch] = useState(false);
  const [editSubTab, setEditSubTab] = useState<EditSubTab>("edit");
  const [editedPatch, setEditedPatch] = useState(initialEditablePatch);
  const [editNote, setEditNote] = useState("");
  const [dismissOpen, setDismissOpen] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);

  // Queue prev/next navigation
  const currentQueueIndex = queueIds.indexOf(drift.id);
  const prevDriftId =
    currentQueueIndex > 0 ? (queueIds[currentQueueIndex - 1] ?? null) : null;
  const nextDriftId =
    currentQueueIndex >= 0 && currentQueueIndex < queueIds.length - 1
      ? (queueIds[currentQueueIndex + 1] ?? null)
      : null;

  const codeDiffResult = useMemo(() => {
    const rawCodeDiff = drift.groundingEvidence?.codeDiff;
    if (!rawCodeDiff || !rawCodeDiff.trim()) {
      return {
        lines: [],
        addedCount: 0,
        removedCount: 0,
        isUnifiedInput: true,
      };
    }
    return parseUnifiedDiff(rawCodeDiff);
  }, [drift.groundingEvidence?.codeDiff]);

  const docDiffResult = useMemo(
    () => buildSuggestedDocDiff(linkedDoc?.content, drift.suggestedPatch),
    [drift.suggestedPatch, linkedDoc?.content]
  );

  const previewMarkdown = useMemo(() => {
    const sourcePatch = isEditingPatch ? editedPatch : drift.suggestedPatch;
    return extractPreviewMarkdownFromPatch(linkedDoc?.content, sourcePatch);
  }, [drift.suggestedPatch, editedPatch, isEditingPatch, linkedDoc?.content]);

  const actionMutation = useMutation({
    mutationFn: async (payload: DriftActionRequest) => {
      const response = await services.drifts.driftAction(
        wsId,
        drift.id,
        payload
      );
      return { updated: response.data, action: payload.action };
    },
    onSuccess: async ({ updated, action }) => {
      queryClient.setQueryData<DriftAlert>(["drift", wsId, drift.id], updated);
      setIsEditingPatch(false);
      setDismissOpen(false);

      const docHref = updated.documentId
        ? `/w/${encodeURIComponent(wsId)}/docs/${encodeURIComponent(updated.documentId)}`
        : null;

      if (action === "ACCEPT") {
        toast.success("Đã chấp nhận đề xuất AI và tạo bản nháp cập nhật", {
          action: docHref
            ? {
                label: "Mở tài liệu",
                onClick: () => router.push(docHref),
              }
            : undefined,
        });
      } else if (action === "EDIT") {
        toast.success("Đã lưu bản chỉnh sửa và tạo bản nháp đưa vào hàng đợi duyệt", {
          action: docHref
            ? {
                label: "Mở tài liệu",
                onClick: () => router.push(docHref),
              }
            : undefined,
        });
      } else {
        toast.success("Đã bỏ qua cảnh báo Drift (Dismissed)");
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["drifts", wsId] }),
        queryClient.invalidateQueries({ queryKey: ["drifts-summary", wsId] }),
        queryClient.invalidateQueries({ queryKey: ["drifts-nav-queue", wsId] }),
        queryClient.invalidateQueries({ queryKey: ["docs", wsId] }),
      ]);
    },
    onError: (error: unknown) => {
      toast.error(
        isApiError(error)
          ? error.message
          : "Không thể thực hiện thao tác trên cảnh báo Drift."
      );
    },
  });

  const handleCopySha = async (sha: string) => {
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedSha(true);
      window.setTimeout(() => setCopiedSha(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleToolbarAction = (action: MarkdownFormatAction) => {
    const textarea = textareaRef.current;
    const start = textarea ? textarea.selectionStart : editedPatch.length;
    const end = textarea ? textarea.selectionEnd : editedPatch.length;
    const { nextValue, nextSelectionStart, nextSelectionEnd } =
      applyMarkdownAction(editedPatch, start, end, action);
    setEditedPatch(nextValue);

    window.requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(nextSelectionStart, nextSelectionEnd);
    });
  };

  const handleOpenEditMode = () => {
    setEditedPatch(drift.suggestedPatch ?? linkedDoc?.content ?? "");
    setIsEditingPatch(true);
    setEditSubTab("edit");
    setCompactTab("doc");
  };

  const handleApplyEditedPatch = () => {
    const trimmed = editedPatch.trim();
    if (!trimmed) {
      toast.error("Nội dung đề xuất chỉnh sửa không được để trống.");
      return;
    }
    actionMutation.mutate({
      action: "EDIT",
      editedPatch: trimmed,
      note: editNote.trim() || undefined,
    });
  };

  const prNumber = drift.prNumber ?? drift.groundingEvidence?.prNumber ?? null;
  const commitSha =
    drift.commitSha ?? drift.groundingEvidence?.commitSha ?? null;
  const prUrl = drift.groundingEvidence?.pullRequestUrl ?? null;
  const commitUrl = drift.groundingEvidence?.commitUrl ?? null;
  const filePath = drift.groundingEvidence?.filePath ?? null;
  const codeEntity = drift.groundingEvidence?.codeEntity ?? null;
  const ticket = drift.groundingEvidence?.ticket ?? null;
  const confidenceLabel = formatConfidencePercent(drift.confidenceScore);
  const linkedDocHref = drift.documentId
    ? `/w/${encodeURIComponent(wsId)}/docs/${encodeURIComponent(drift.documentId)}`
    : null;

  const isBusy = actionMutation.isPending;

  const acceptBtn = (
    <Button
      type="button"
      size="sm"
      data-testid="drift-accept-button"
      disabled={!canExecuteAction || isBusy}
      onClick={() => actionMutation.mutate({ action: "ACCEPT" })}
      className="bg-emerald-600 text-white hover:bg-emerald-700"
    >
      {isBusy && actionMutation.variables?.action === "ACCEPT" ? (
        <Loader2 className="mr-1.5 size-3.5 animate-spin" />
      ) : (
        <CheckCircle2 className="mr-1.5 size-3.5" />
      )}
      Accept
    </Button>
  );

  const editBtn = (
    <Button
      type="button"
      variant={isEditingPatch ? "secondary" : "outline"}
      size="sm"
      data-testid="drift-edit-button"
      disabled={!canExecuteAction || isBusy}
      onClick={handleOpenEditMode}
    >
      <PenLine className="mr-1.5 size-3.5" />
      Edit
    </Button>
  );

  const dismissBtn = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      data-testid="drift-dismiss-button"
      disabled={!canExecuteAction || isBusy}
      onClick={() => setDismissOpen(true)}
      className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
    >
      <XCircle className="mr-1.5 size-3.5" />
      Dismiss
    </Button>
  );

  const wrapWithReasonTooltip = (buttonEl: React.ReactNode) => {
    if (canExecuteAction) {
      return buttonEl;
    }
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">{buttonEl}</span>
        </TooltipTrigger>
        <TooltipContent>
          {disabledReason ?? "Không thể thực hiện thao tác"}
        </TooltipContent>
      </Tooltip>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header & Action Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3">
          {/* Top strip: Back link, Badges & Queue Prev/Next */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={getWorkspaceHref(wsId, "drifts")}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <ArrowLeft className="size-3.5" />
                Hàng đợi Drift
              </Link>

              <DriftSeverityBadge severity={drift.severity} />
              <DriftTypeBadge driftType={drift.driftType} />
              <DriftStatusBadge status={drift.status} />

              {confidenceLabel ? (
                <Badge
                  variant="outline"
                  className="border-emerald-200 bg-emerald-50 font-mono text-[11px] text-emerald-700"
                >
                  <Sparkles className="mr-1 size-3" />
                  AI {confidenceLabel}
                </Badge>
              ) : null}
            </div>

            {/* Prev / Next Drift Queue Navigation */}
            {queueIds.length > 1 && currentQueueIndex >= 0 ? (
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] text-slate-500">
                  {currentQueueIndex + 1} / {queueIds.length}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="prev-drift-button"
                  aria-label="Cảnh báo trước đó"
                  disabled={!prevDriftId}
                  onClick={() => {
                    if (prevDriftId) {
                      router.push(
                        `/w/${encodeURIComponent(wsId)}/drifts/${encodeURIComponent(prevDriftId)}`
                      );
                    }
                  }}
                  className="h-7 px-2 text-xs"
                >
                  <ChevronLeft className="size-3.5" />
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="next-drift-button"
                  aria-label="Cảnh báo tiếp theo"
                  disabled={!nextDriftId}
                  onClick={() => {
                    if (nextDriftId) {
                      router.push(
                        `/w/${encodeURIComponent(wsId)}/drifts/${encodeURIComponent(nextDriftId)}`
                      );
                    }
                  }}
                  className="h-7 px-2 text-xs"
                >
                  Tiếp
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            ) : null}
          </div>

          {/* Title + Metadata + 3 Actions (Accept / Edit / Dismiss) */}
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-slate-900">
                  {drift.documentTitle ?? formatDriftShortLabel(drift)}
                </h1>
                {linkedDocHref ? (
                  <Link
                    href={linkedDocHref}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                  >
                    Mở tài liệu gốc
                    <ArrowUpRight className="size-3" />
                  </Link>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                {repo ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-700">
                    <GitBranch className="size-3 text-slate-400" />
                    {repo.fullName}
                  </span>
                ) : null}

                {prNumber !== null ? (
                  isSafeHref(prUrl) ? (
                    <a
                      href={prUrl as string}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-800 hover:underline"
                    >
                      <GitPullRequest className="size-3 text-slate-400" />
                      PR #{prNumber}
                      <ExternalLink className="size-2.5 text-slate-400" />
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-800">
                      <GitPullRequest className="size-3 text-slate-400" />
                      PR #{prNumber}
                    </span>
                  )
                ) : null}

                {commitSha ? (
                  <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-800">
                    <GitCommitHorizontal className="size-3 text-slate-400" />
                    <span>{formatShortSha(commitSha)}</span>
                    <button
                      type="button"
                      data-testid="copy-drift-sha"
                      aria-label={`Sao chép commit SHA ${commitSha}`}
                      onClick={() => void handleCopySha(commitSha)}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800"
                    >
                      {copiedSha ? (
                        <Check className="size-2.5 text-emerald-600" />
                      ) : (
                        <Copy className="size-2.5" />
                      )}
                    </button>
                    {isSafeHref(commitUrl) ? (
                      <a
                        href={commitUrl as string}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Mở commit trên GitHub"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800"
                      >
                        <ExternalLink className="size-2.5" />
                      </a>
                    ) : null}
                  </span>
                ) : null}

                {ticket ? (
                  <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                    <Tag className="size-2.5 text-slate-400" />
                    {ticket}
                  </span>
                ) : null}

                <span>Phát hiện {formatRelativeDateTime(drift.createdAt)}</span>
              </div>
            </div>

            {/* Action Buttons: Accept / Edit / Dismiss */}
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {wrapWithReasonTooltip(acceptBtn)}
              {wrapWithReasonTooltip(editBtn)}
              {wrapWithReasonTooltip(dismissBtn)}
            </div>
          </div>

          {/* AI Explanation Banner */}
          <div className="rounded-lg border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
            <span className="mr-1.5 font-semibold text-slate-900">
              Phân tích AI:
            </span>
            {drift.explanation}
          </div>
        </div>
      </div>

      {/* Status / Oversight Banner */}
      {drift.status !== "OPEN" ? (
        <div
          data-testid="drift-resolved-banner"
          className={cn(
            "flex flex-col justify-between gap-2 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center",
            drift.status === "ACCEPTED" || drift.status === "RESOLVED"
              ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
              : "border-slate-200 bg-slate-100/80 text-slate-700"
          )}
        >
          <div className="flex items-center gap-2">
            {drift.status === "DISMISSED" ? (
              <XCircle className="size-4 shrink-0 text-slate-500" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            )}
            <span>
              Cảnh báo này đã chuyển sang trạng thái{" "}
              <strong className="font-semibold">{drift.status}</strong>
              {drift.resolvedAt
                ? ` (${formatRelativeDateTime(drift.resolvedAt)})`
                : ""}
              .
            </span>
          </div>
          {linkedDocHref && drift.status !== "DISMISSED" ? (
            <Button asChild size="sm" variant="outline" className="h-7 text-xs">
              <Link href={linkedDocHref}>
                Mở bản nháp tài liệu
                <ArrowUpRight className="ml-1 size-3" />
              </Link>
            </Button>
          ) : null}
        </div>
      ) : !canActOnDrift(currentRole) ? (
        <div
          data-testid="drift-readonly-banner"
          className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-3 text-xs text-slate-700"
        >
          <Lock className="mt-0.5 size-4 shrink-0 text-slate-500" />
          <p className="leading-relaxed">
            Bạn đang xem ở chế độ giám sát (Tech Lead). Theo OpenAPI v1.0.0, các
            hành động <code className="font-mono">Accept</code>,{" "}
            <code className="font-mono">Edit</code> và{" "}
            <code className="font-mono">Dismiss</code> được thực hiện bởi{" "}
            <code className="font-mono">DEVELOPER</code> hoặc{" "}
            <code className="font-mono">STAFF</code>.
          </p>
        </div>
      ) : null}

      {/* Compact (< lg: Tablet/Mobile) Tab Switcher: Code Diff vs AI Suggested Doc Diff */}
      <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 lg:hidden">
        <button
          type="button"
          data-testid="compact-tab-code"
          onClick={() => setCompactTab("code")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
            compactTab === "code"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <Code2 className="size-3.5" />
          Code Diff
        </button>
        <button
          type="button"
          data-testid="compact-tab-doc"
          onClick={() => setCompactTab("doc")}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
            compactTab === "doc"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-100"
          )}
        >
          <FileDiff className="size-3.5" />
          AI Suggested Doc Diff
        </button>
      </div>

      {/* Side-by-Side Comparison Grid (Desktop: 2 columns; Tablet/Mobile: tabbed single column) */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* LEFT PANE: Code Diff */}
        <section
          aria-label="Thay đổi mã nguồn (Code Diff)"
          className={cn(
            "flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white",
            compactTab === "code" ? "flex" : "hidden lg:flex"
          )}
        >
          <div className="space-y-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex size-6 items-center justify-center rounded-md bg-slate-900 text-white">
                  <Code2 className="size-3.5" />
                </div>
                <h2 className="text-xs font-semibold text-slate-900">
                  Code Diff (Thay đổi mã nguồn)
                </h2>
              </div>
              {codeEntity ? (
                <span className="max-w-[180px] truncate rounded bg-violet-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-violet-700 ring-1 ring-violet-200">
                  {codeEntity}
                </span>
              ) : null}
            </div>

            {filePath ? (
              <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <FileCode2 className="size-3.5 shrink-0 text-slate-400" />
                <code className="truncate font-mono font-medium text-slate-800">
                  {filePath}
                </code>
              </div>
            ) : null}
          </div>

          <div className="flex-1 p-3.5">
            <UnifiedDiffViewer
              diff={codeDiffResult}
              rawText={drift.groundingEvidence?.codeDiff}
              testId="code-diff-viewer"
              emptyTitle="Chưa có Code Diff đính kèm"
              emptyDescription="Cảnh báo này chưa đính kèm unified diff trong groundingEvidence.codeDiff."
            />
          </div>
        </section>

        {/* RIGHT PANE: AI Suggested Doc Diff / Markdown Preview / Inline Edit */}
        <section
          aria-label="Đề xuất cập nhật tài liệu của AI"
          className={cn(
            "flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white",
            compactTab === "doc" ? "flex" : "hidden lg:flex"
          )}
        >
          <div className="space-y-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex size-6 items-center justify-center rounded-md bg-emerald-600 text-white">
                  <Sparkles className="size-3.5" />
                </div>
                <h2 className="text-xs font-semibold text-slate-900">
                  {isEditingPatch
                    ? "Chỉnh sửa đề xuất trước khi áp dụng"
                    : "AI Suggested Doc Diff"}
                </h2>
              </div>

              {isEditingPatch ? (
                <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setEditSubTab("edit")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                      editSubTab === "edit"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <PenLine className="size-3" />
                    Soạn thảo
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditSubTab("preview")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                      editSubTab === "preview"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <Eye className="size-3" />
                    Xem trước
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    data-testid="doc-panel-mode-diff"
                    onClick={() => setDocPaneMode("diff")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                      docPaneMode === "diff"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <FileDiff className="size-3" />
                    Doc Diff
                  </button>
                  <button
                    type="button"
                    data-testid="doc-panel-mode-preview"
                    onClick={() => setDocPaneMode("preview")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                      docPaneMode === "preview"
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <Eye className="size-3" />
                    Preview Markdown
                  </button>
                </div>
              )}
            </div>

            {linkedDoc?.filePath ? (
              <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <FileDiff className="size-3.5 shrink-0 text-slate-400" />
                <code className="truncate font-mono font-medium text-slate-800">
                  {linkedDoc.filePath}
                </code>
              </div>
            ) : null}
          </div>

          <div className="flex flex-1 flex-col p-3.5">
            {isEditingPatch ? (
              <div className="flex flex-1 flex-col space-y-3">
                {editSubTab === "edit" ? (
                  <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <MarkdownEditorToolbar onAction={handleToolbarAction} />
                    <textarea
                      ref={textareaRef}
                      value={editedPatch}
                      onChange={(event) => setEditedPatch(event.target.value)}
                      spellCheck={false}
                      aria-label="Chỉnh sửa nội dung tài liệu AI đề xuất"
                      data-testid="drift-edit-textarea"
                      className="min-h-[380px] w-full flex-1 resize-y p-3.5 font-mono text-xs leading-6 text-slate-800 focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="min-h-[380px] flex-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-4">
                    <MarkdownPreview content={previewMarkdown} />
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    value={editNote}
                    onChange={(event) => setEditNote(event.target.value)}
                    placeholder="Ghi chú chỉnh sửa (tùy chọn)..."
                    aria-label="Ghi chú cho bản chỉnh sửa"
                    className="h-8 flex-1 text-xs"
                  />
                  <div className="flex shrink-0 items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => setIsEditingPatch(false)}
                      className="h-8 text-xs"
                    >
                      <X className="mr-1 size-3.5" />
                      Hủy
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      data-testid="drift-save-edit-button"
                      disabled={isBusy}
                      onClick={handleApplyEditedPatch}
                      className="h-8 text-xs"
                    >
                      {isBusy && actionMutation.variables?.action === "EDIT" ? (
                        <>
                          <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                          Đang áp dụng...
                        </>
                      ) : (
                        <>
                          <Save className="mr-1.5 size-3.5" />
                          Áp dụng bản sửa
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            ) : docPaneMode === "diff" ? (
              <UnifiedDiffViewer
                diff={docDiffResult}
                rawText={drift.suggestedPatch}
                testId="doc-diff-viewer"
                emptyTitle="AI chưa sinh bản vá đề xuất"
                emptyDescription="Cảnh báo Drift này chưa có trường suggestedPatch. Bạn có thể bấm Edit để tự viết nội dung cập nhật."
              />
            ) : (
              <div
                data-testid="drift-doc-preview-panel"
                className="max-h-[540px] min-h-[280px] overflow-y-auto rounded-lg border border-slate-200 bg-white p-5"
              >
                <MarkdownPreview content={previewMarkdown} />
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Dismiss Reason Dialog */}
      <DismissDriftDialog
        open={dismissOpen}
        onOpenChange={setDismissOpen}
        drift={drift}
        isSubmitting={isBusy && actionMutation.variables?.action === "DISMISS"}
        onConfirm={async (note) => {
          await actionMutation.mutateAsync({
            action: "DISMISS",
            note,
          });
        }}
      />
    </div>
  );
}

export default function DriftDetailPage() {
  const params = useParams<{ wsId: string; driftId: string }>();
  const driftId = typeof params?.driftId === "string" ? params.driftId : "";
  const { wsId, currentRole } = useWorkspace();
  const allowDriftQuery = canViewDrifts(currentRole);

  const driftQuery = useQuery({
    queryKey: ["drift", wsId, driftId],
    enabled: Boolean(wsId && driftId && allowDriftQuery),
    queryFn: async () => {
      const response = await services.drifts.getDrift(wsId, driftId);
      return response.data;
    },
  });

  const drift = driftQuery.data ?? null;

  const linkedDocQuery = useQuery({
    queryKey: ["doc", wsId, drift?.documentId],
    enabled: Boolean(wsId && drift?.documentId && allowDriftQuery),
    retry: false,
    queryFn: async () => {
      const response = await services.docs.getDoc(
        wsId,
        drift?.documentId as string
      );
      return response.data;
    },
  });

  const reposQuery = useQuery({
    queryKey: ["repos", wsId],
    enabled: Boolean(wsId && allowDriftQuery),
    queryFn: async () => {
      const response = await services.repos.listRepos(wsId);
      return response.data;
    },
  });

  const queueQuery = useQuery({
    queryKey: ["drifts-nav-queue", wsId],
    enabled: Boolean(wsId && allowDriftQuery),
    retry: false,
    queryFn: async () => {
      const response = await services.drifts.listDrifts(wsId, {
        page: 1,
        size: 50,
        sort: "createdAt,desc",
      });
      return response.data.map((item) => item.id);
    },
  });

  const repo = useMemo(() => {
    if (!drift || !reposQuery.data) {
      return null;
    }
    return (
      reposQuery.data.find((item) => item.id === drift.repositoryId) ?? null
    );
  }, [drift, reposQuery.data]);

  return (
    <RoleGate
      allowedRoles={DRIFTS_NAV_ITEM.allowedRoles}
      resourceLabel={DRIFTS_NAV_ITEM.label}
    >
      {driftQuery.isPending ? (
        <div className="space-y-4">
          <Skeleton className="h-36 w-full rounded-xl" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-[460px] rounded-xl" />
            <Skeleton className="h-[460px] rounded-xl" />
          </div>
        </div>
      ) : driftQuery.isError || !drift ? (
        <Card className="border-slate-200 bg-white">
          <CardContent className="space-y-4 p-6">
            <FormBanner
              variant="error"
              title="Không thể tải chi tiết cảnh báo Drift"
            >
              {isApiError(driftQuery.error)
                ? driftQuery.error.message
                : "Cảnh báo Drift không tồn tại hoặc đã bị xóa."}
            </FormBanner>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={getWorkspaceHref(wsId, "drifts")}>
                  <ArrowLeft className="mr-1.5 size-4" />
                  Quay lại Hàng đợi Drift
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void driftQuery.refetch()}
              >
                <RefreshCw className="mr-1.5 size-4" />
                Thử lại
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <DriftDetailWorkspace
          key={`${drift.id}-${drift.status}-${drift.resolvedAt ?? "open"}-${currentRole ?? "none"}`}
          wsId={wsId}
          drift={drift}
          linkedDoc={linkedDocQuery.data ?? null}
          repo={repo}
          currentRole={currentRole}
          queueIds={queueQuery.data ?? []}
        />
      )}
    </RoleGate>
  );
}
