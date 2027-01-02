"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Columns2,
  Eye,
  FileCode2,
  GitBranch,
  Loader2,
  Lock,
  PanelRight,
  PanelRightClose,
  PenLine,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  DOCUMENT_STATUS_META,
  hasRequiredRole,
  isApiError,
  type DocumentDetail,
  type DriftAlert,
  type Repository,
  type Role,
} from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
import { RoleGate } from "@/components/auth/role-gate";
import { GroundingEvidenceSidebar } from "@/components/docs/grounding-evidence-sidebar";
import {
  MarkdownEditorToolbar,
  applyMarkdownAction,
  type MarkdownFormatAction,
} from "@/components/docs/markdown-editor-toolbar";
import { MarkdownPreview } from "@/components/docs/markdown-preview";
import { SubmitReviewDialog } from "@/components/docs/submit-review-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { findNavItemBySegment, getWorkspaceHref } from "@/config/navigation";
import { services } from "@/lib/api-client";
import {
  canEditDocument,
  canReviseDocument,
  canSubmitDocument,
  formatConfidencePercent,
  getReadOnlyReason,
  getSubmitDisabledReason,
} from "@/lib/doc-helpers";
import { formatRelativeDateTime } from "@/lib/repo-status";
import { cn } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { useWorkspace } from "@/providers/workspace-provider";

const DOCS_NAV_ITEM = findNavItemBySegment("docs");

type DesktopViewMode = "editor" | "split" | "preview";
type CompactViewMode = "editor" | "preview";

interface DocEditorWorkspaceProps {
  wsId: string;
  doc: DocumentDetail;
  repo: Repository | null;
  currentRole: Role | null;
  currentUserId: string | null;
  linkedDrifts: readonly DriftAlert[];
  driftsLoading: boolean;
  driftsRestricted: boolean;
}

function DocEditorWorkspace({
  wsId,
  doc,
  repo,
  currentRole,
  currentUserId,
  linkedDrifts,
  driftsLoading,
  driftsRestricted,
}: DocEditorWorkspaceProps) {
  const queryClient = useQueryClient();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isEditable = canEditDocument(currentRole, currentUserId, doc);
  const canSubmit = canSubmitDocument(currentRole, currentUserId, doc);
  const canRevise = canReviseDocument(currentRole, currentUserId, doc);
  const readOnlyReason = getReadOnlyReason(currentRole, currentUserId, doc);
  const submitDisabledReason = getSubmitDisabledReason(
    currentRole,
    currentUserId,
    doc
  );

  const [draftTitle, setDraftTitle] = useState(doc.title);
  const [draftContent, setDraftContent] = useState(doc.content);
  const [changeNote, setChangeNote] = useState("");
  const [desktopMode, setDesktopMode] = useState<DesktopViewMode>(
    isEditable ? "split" : "preview"
  );
  const [compactMode, setCompactMode] = useState<CompactViewMode>(
    isEditable ? "editor" : "preview"
  );
  const [desktopEvidenceOpen, setDesktopEvidenceOpen] = useState(true);
  const [drawerEvidenceOpen, setDrawerEvidenceOpen] = useState(false);
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);

  const hasUnsavedChanges =
    draftTitle !== doc.title || draftContent !== doc.content;

  const evidenceCount = useMemo(() => {
    const keys = new Set<string>();
    if (doc.groundingEvidence) {
      keys.add(
        `${doc.groundingEvidence.filePath}|${doc.groundingEvidence.codeEntity ?? ""}|${doc.groundingEvidence.commitSha}`
      );
    }
    for (const drift of linkedDrifts) {
      if (drift.groundingEvidence) {
        keys.add(
          `${drift.groundingEvidence.filePath}|${drift.groundingEvidence.codeEntity ?? ""}|${drift.groundingEvidence.commitSha}`
        );
      }
    }
    return keys.size;
  }, [doc.groundingEvidence, linkedDrifts]);

  const wordCount = useMemo(() => {
    const trimmed = draftContent.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [draftContent]);

  const lineCount = useMemo(() => {
    if (!draftContent) return 1;
    return draftContent.split("\n").length;
  }, [draftContent]);

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      title: string;
      content: string;
      note?: string;
    }) => {
      const response = await services.docs.updateDoc(wsId, doc.id, payload);
      return response.data;
    },
    onSuccess: async (updatedDoc) => {
      queryClient.setQueryData<DocumentDetail>(
        ["doc", wsId, doc.id],
        updatedDoc
      );
      setChangeNote("");
      toast.success(
        `Đã lưu bản nháp v${updatedDoc.currentVersion} thành công`
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["docs", wsId] }),
        queryClient.invalidateQueries({
          queryKey: ["workspace-docs-summary", wsId],
        }),
      ]);
    },
    onError: (error: unknown) => {
      toast.error(
        isApiError(error)
          ? error.message
          : "Không thể lưu thay đổi tài liệu."
      );
    },
  });

  const submitMutation = useMutation({
    mutationFn: async (options: {
      saveBeforeSubmit: boolean;
      note?: string;
    }) => {
      let latestContent = doc.content;
      let latestDetail: DocumentDetail = doc;

      if (options.saveBeforeSubmit || options.note) {
        const updated = await services.docs.updateDoc(wsId, doc.id, {
          title: draftTitle.trim() || doc.title,
          content: draftContent,
          note: options.note,
        });
        latestDetail = updated.data;
        latestContent = updated.data.content;
      }

      const submitted = await services.docs.submitDoc(wsId, doc.id);
      const merged: DocumentDetail = {
        ...latestDetail,
        ...submitted.data,
        content: latestContent,
      };
      return merged;
    },
    onSuccess: async (mergedDoc) => {
      queryClient.setQueryData<DocumentDetail>(
        ["doc", wsId, doc.id],
        mergedDoc
      );
      setSubmitDialogOpen(false);
      toast.success(
        "Đã gửi tài liệu vào hàng đợi kiểm duyệt cấp 1 (In Review)"
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["docs", wsId] }),
        queryClient.invalidateQueries({
          queryKey: ["workspace-docs-summary", wsId],
        }),
      ]);
    },
    onError: (error: unknown) => {
      toast.error(
        isApiError(error)
          ? error.message
          : "Không thể gửi tài liệu đi kiểm duyệt."
      );
    },
  });

  const reviseMutation = useMutation({
    mutationFn: async () => {
      const response = await services.docs.reviseDoc(wsId, doc.id);
      return response.data;
    },
    onSuccess: async (revised) => {
      queryClient.setQueryData<DocumentDetail>(["doc", wsId, doc.id], {
        ...doc,
        ...revised,
      });
      toast.success("Đã mở lại bản nháp (DRAFT). Bạn có thể chỉnh sửa ngay.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["docs", wsId] }),
        queryClient.invalidateQueries({
          queryKey: ["workspace-docs-summary", wsId],
        }),
      ]);
    },
    onError: (error: unknown) => {
      toast.error(
        isApiError(error)
          ? error.message
          : "Không thể mở lại bản nháp tài liệu."
      );
    },
  });

  const handleSaveDraft = useCallback(() => {
    if (!isEditable || !hasUnsavedChanges || updateMutation.isPending) {
      return;
    }
    const cleanTitle = draftTitle.trim() || doc.title;
    updateMutation.mutate({
      title: cleanTitle,
      content: draftContent,
      note: changeNote.trim() || undefined,
    });
  }, [
    changeNote,
    doc.title,
    draftContent,
    draftTitle,
    hasUnsavedChanges,
    isEditable,
    updateMutation,
  ]);

  // Ctrl+S / Cmd+S keyboard shortcut for saving draft
  useEffect(() => {
    if (!isEditable) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        handleSaveDraft();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSaveDraft, isEditable]);

  const handleToolbarAction = (action: MarkdownFormatAction) => {
    if (!isEditable) {
      return;
    }
    const textarea = textareaRef.current;
    const start = textarea ? textarea.selectionStart : draftContent.length;
    const end = textarea ? textarea.selectionEnd : draftContent.length;

    const { nextValue, nextSelectionStart, nextSelectionEnd } =
      applyMarkdownAction(draftContent, start, end, action);

    setDraftContent(nextValue);

    window.requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) {
        return;
      }
      target.focus();
      target.setSelectionRange(nextSelectionStart, nextSelectionEnd);
    });
  };

  const statusMeta = DOCUMENT_STATUS_META[doc.status];
  const confidenceLabel = formatConfidencePercent(doc.confidenceScore);

  const effectiveDesktopMode: DesktopViewMode = isEditable
    ? desktopMode
    : "preview";
  const effectiveCompactMode: CompactViewMode = isEditable
    ? compactMode
    : "preview";

  const submitButtonElement = (
    <Button
      type="button"
      size="sm"
      data-testid="submit-review-button"
      disabled={!canSubmit || submitMutation.isPending}
      onClick={() => setSubmitDialogOpen(true)}
    >
      <Send className="mr-1.5 size-3.5" />
      Submit for Review
    </Button>
  );

  return (
    <div className="space-y-4">
      {/* Sticky Document Editor Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3">
          {/* Row 1: Back link, Title, Status, Version & Unsaved indicator */}
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={getWorkspaceHref(wsId, "docs")}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <ArrowLeft className="size-3.5" />
                  Tài liệu
                </Link>

                <span
                  data-testid="doc-status-badge"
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

                <Badge
                  variant="outline"
                  className="font-mono text-[11px] text-slate-700"
                >
                  v{doc.currentVersion}
                </Badge>

                {confidenceLabel ? (
                  <Badge
                    variant="outline"
                    className="border-emerald-200 bg-emerald-50 font-mono text-[11px] text-emerald-700"
                  >
                    <Sparkles className="mr-1 size-3" />
                    AI Confidence {confidenceLabel}
                  </Badge>
                ) : null}

                {hasUnsavedChanges ? (
                  <span
                    data-testid="unsaved-changes-badge"
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                  >
                    <span className="size-1.5 rounded-full bg-amber-500" />
                    Unsaved changes
                  </span>
                ) : null}
              </div>

              {isEditable ? (
                <div className="flex items-center gap-2">
                  <h1 className="sr-only">{draftTitle || doc.title}</h1>
                  <Input
                    value={draftTitle}
                    onChange={(event) => setDraftTitle(event.target.value)}
                    aria-label="Tiêu đề tài liệu"
                    data-testid="doc-title-input"
                    className="h-9 border-transparent bg-transparent px-1.5 text-lg font-semibold tracking-tight text-slate-900 shadow-none hover:border-slate-200 focus-visible:border-slate-300 focus-visible:bg-white"
                  />
                </div>
              ) : (
                <h1 className="text-lg font-semibold tracking-tight text-slate-900">
                  {doc.title}
                </h1>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-700">
                  <FileCode2 className="size-3.5 text-slate-400" />
                  {doc.filePath}
                </span>
                {repo ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600">
                    <GitBranch className="size-3 text-slate-400" />
                    {repo.fullName}
                  </span>
                ) : null}
                <span>Chủ sở hữu: {doc.ownerName}</span>
                <span>Cập nhật: {formatRelativeDateTime(doc.updatedAt)}</span>
              </div>
            </div>

            {/* Primary Action Buttons */}
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {canRevise ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="revise-doc-button"
                  disabled={reviseMutation.isPending}
                  onClick={() => reviseMutation.mutate()}
                >
                  {reviseMutation.isPending ? (
                    <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="mr-1.5 size-3.5" />
                  )}
                  Mở lại bản nháp
                </Button>
              ) : null}

              {isEditable ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="save-draft-button"
                  disabled={!hasUnsavedChanges || updateMutation.isPending}
                  onClick={handleSaveDraft}
                >
                  {updateMutation.isPending ? (
                    <>
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                      Đang lưu...
                    </>
                  ) : (
                    <>
                      <Save className="mr-1.5 size-3.5" />
                      Lưu bản nháp
                    </>
                  )}
                </Button>
              ) : null}

              {canSubmit ? (
                submitButtonElement
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex">{submitButtonElement}</span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {submitDisabledReason ?? "Không thể gửi duyệt"}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>

          {/* Row 2: View Mode Switcher & Evidence Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            {/* Desktop Mode Switcher (lg+) */}
            <div className="hidden items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 lg:inline-flex">
              {isEditable ? (
                <>
                  <button
                    type="button"
                    data-testid="mode-editor"
                    onClick={() => setDesktopMode("editor")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                      effectiveDesktopMode === "editor"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <PenLine className="size-3.5" />
                    Chỉ soạn thảo
                  </button>
                  <button
                    type="button"
                    data-testid="mode-split"
                    onClick={() => setDesktopMode("split")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                      effectiveDesktopMode === "split"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <Columns2 className="size-3.5" />
                    Chia đôi
                  </button>
                  <button
                    type="button"
                    data-testid="mode-preview"
                    onClick={() => setDesktopMode("preview")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                      effectiveDesktopMode === "preview"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <Eye className="size-3.5" />
                    Chỉ xem trước
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700">
                  <Lock className="size-3.5 text-slate-400" />
                  Chế độ chỉ đọc (Preview)
                </span>
              )}
            </div>

            {/* Compact Mode Switcher (< lg: Tablet & Mobile) */}
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 lg:hidden">
              {isEditable ? (
                <>
                  <button
                    type="button"
                    onClick={() => setCompactMode("editor")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                      effectiveCompactMode === "editor"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <PenLine className="size-3.5" />
                    Soạn thảo
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompactMode("preview")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                      effectiveCompactMode === "preview"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    <Eye className="size-3.5" />
                    Xem trước
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700">
                  <Lock className="size-3.5 text-slate-400" />
                  Chỉ đọc
                </span>
              )}
            </div>

            {/* Evidence Sidebar Toggle (Desktop inline vs Tablet/Mobile Drawer) */}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="toggle-evidence-desktop"
                onClick={() => setDesktopEvidenceOpen((prev) => !prev)}
                className="hidden h-8 gap-1.5 text-xs xl:inline-flex"
              >
                {desktopEvidenceOpen ? (
                  <PanelRightClose className="size-3.5 text-slate-500" />
                ) : (
                  <PanelRight className="size-3.5 text-slate-500" />
                )}
                <span>Bằng chứng</span>
                <Badge
                  variant="outline"
                  className="h-4 border-emerald-200 bg-emerald-50 px-1.5 font-mono text-[10px] text-emerald-700"
                >
                  {evidenceCount}
                </Badge>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="toggle-evidence-drawer"
                onClick={() => setDrawerEvidenceOpen(true)}
                className="inline-flex h-8 gap-1.5 text-xs xl:hidden"
              >
                <ShieldCheck className="size-3.5 text-emerald-600" />
                <span>Bằng chứng</span>
                <Badge
                  variant="outline"
                  className="h-4 border-emerald-200 bg-emerald-50 px-1.5 font-mono text-[10px] text-emerald-700"
                >
                  {evidenceCount}
                </Badge>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Read-only / Lifecycle Info Banner */}
      {readOnlyReason ? (
        <div
          data-testid="readonly-banner"
          className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-3 text-xs text-slate-700"
        >
          <Lock className="mt-0.5 size-4 shrink-0 text-slate-500" />
          <p className="leading-relaxed">{readOnlyReason}</p>
        </div>
      ) : null}

      {/* Main Workspace: Split-View Editor/Preview + Collapsible Grounding Evidence Sidebar */}
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "grid gap-4",
              effectiveDesktopMode === "split" ? "lg:grid-cols-2" : "grid-cols-1"
            )}
          >
            {/* Markdown Editor Column */}
            {isEditable ? (
              <div
                className={cn(
                  "flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white",
                  effectiveCompactMode === "editor" ? "flex" : "hidden",
                  effectiveDesktopMode === "preview" ? "lg:hidden" : "lg:flex"
                )}
              >
                <MarkdownEditorToolbar
                  disabled={!isEditable}
                  onAction={handleToolbarAction}
                />

                <textarea
                  ref={textareaRef}
                  value={draftContent}
                  onChange={(event) => setDraftContent(event.target.value)}
                  readOnly={!isEditable}
                  spellCheck={false}
                  aria-label="Trình soạn thảo Markdown"
                  data-testid="markdown-editor-textarea"
                  placeholder="# Tiêu đề tài liệu&#10;&#10;Viết nội dung Markdown chuẩn kỹ thuật..."
                  className="min-h-[500px] w-full flex-1 resize-y bg-white p-4 font-mono text-xs leading-6 text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />

                {/* Editor Footer: Optional change note & stats */}
                <div className="flex flex-col justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-3 py-2 sm:flex-row sm:items-center">
                  <Input
                    value={changeNote}
                    onChange={(event) => setChangeNote(event.target.value)}
                    placeholder="Ghi chú thay đổi cho change log (tùy chọn)..."
                    aria-label="Ghi chú phiên bản"
                    className="h-7 flex-1 border-slate-200 bg-white text-[11px]"
                  />
                  <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-slate-500">
                    <span>{lineCount} dòng</span>
                    <span>•</span>
                    <span>{wordCount} từ</span>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Live Markdown Preview Column */}
            <div
              className={cn(
                "flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white",
                effectiveCompactMode === "preview" ? "flex" : "hidden",
                effectiveDesktopMode === "editor" ? "lg:hidden" : "lg:flex"
              )}
            >
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-4 py-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Eye className="size-3.5 text-slate-400" />
                  <span>Xem trước trực tiếp</span>
                </div>
                <span className="font-mono text-[10px] text-slate-400">
                  {doc.docFormat ?? "MARKDOWN"}
                </span>
              </div>

              <div className="min-h-[500px] flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                <MarkdownPreview content={draftContent} />
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Collapsible Grounding Evidence Right Column (xl+) */}
        {desktopEvidenceOpen ? (
          <aside className="sticky top-[4.5rem] hidden max-h-[calc(100vh-6rem)] w-[308px] shrink-0 xl:block">
            <GroundingEvidenceSidebar
              doc={doc}
              linkedDrifts={linkedDrifts}
              driftsLoading={driftsLoading}
              driftsRestricted={driftsRestricted}
              onClose={() => setDesktopEvidenceOpen(false)}
            />
          </aside>
        ) : null}
      </div>

      {/* Tablet & Mobile Grounding Evidence Sheet Drawer (< xl) */}
      <Sheet open={drawerEvidenceOpen} onOpenChange={setDrawerEvidenceOpen}>
        <SheetContent
          side="right"
          showCloseButton={true}
          className="w-[340px] max-w-[90vw] p-0"
        >
          <SheetTitle className="sr-only">
            Thanh bằng chứng căn cứ (Grounding Evidence)
          </SheetTitle>
          <SheetDescription className="sr-only">
            Danh sách file nguồn, entity và commit hash mà AI sử dụng để sinh
            tài liệu
          </SheetDescription>
          <GroundingEvidenceSidebar
            doc={doc}
            linkedDrifts={linkedDrifts}
            driftsLoading={driftsLoading}
            driftsRestricted={driftsRestricted}
            inSheet={true}
          />
        </SheetContent>
      </Sheet>

      {/* Submit for Review Confirmation Dialog */}
      <SubmitReviewDialog
        open={submitDialogOpen}
        onOpenChange={setSubmitDialogOpen}
        doc={doc}
        hasUnsavedChanges={hasUnsavedChanges}
        isSubmitting={submitMutation.isPending}
        onConfirm={async (options) => {
          await submitMutation.mutateAsync(options);
        }}
      />
    </div>
  );
}

export default function DocDetailPage() {
  const params = useParams<{ wsId: string; docId: string }>();
  const docId = typeof params?.docId === "string" ? params.docId : "";
  const { wsId, currentRole } = useWorkspace();
  const { user } = useAuth();

  const docQuery = useQuery({
    queryKey: ["doc", wsId, docId],
    enabled: Boolean(wsId && docId),
    queryFn: async () => {
      const response = await services.docs.getDoc(wsId, docId);
      return response.data;
    },
  });

  const reposQuery = useQuery({
    queryKey: ["repos", wsId],
    enabled: Boolean(wsId),
    queryFn: async () => {
      const response = await services.repos.listRepos(wsId);
      return response.data;
    },
  });

  const doc = docQuery.data ?? null;
  const canReadDrifts = hasRequiredRole(currentRole, [
    "DEVELOPER",
    "STAFF",
    "TECH_LEAD",
  ]);

  const driftsQuery = useQuery({
    queryKey: ["doc-linked-drifts", wsId, doc?.repositoryId, doc?.id],
    enabled: Boolean(wsId && doc?.repositoryId && doc?.id && canReadDrifts),
    retry: false,
    queryFn: async () => {
      const response = await services.drifts.listDrifts(wsId, {
        repositoryId: doc?.repositoryId,
        page: 1,
        size: 50,
      });
      return response.data;
    },
  });

  const repo = useMemo(() => {
    if (!doc || !reposQuery.data) {
      return null;
    }
    return (
      reposQuery.data.find((item) => item.id === doc.repositoryId) ?? null
    );
  }, [doc, reposQuery.data]);

  const linkedDrifts = useMemo(() => {
    if (!doc || !driftsQuery.isSuccess) {
      return [];
    }
    return driftsQuery.data.filter((item) => item.documentId === doc.id);
  }, [doc, driftsQuery.data, driftsQuery.isSuccess]);

  const driftsRestricted =
    Boolean(currentRole && !canReadDrifts) ||
    (driftsQuery.isError &&
      isApiError(driftsQuery.error) &&
      driftsQuery.error.status === 403);

  return (
    <RoleGate
      allowedRoles={DOCS_NAV_ITEM.allowedRoles}
      resourceLabel={DOCS_NAV_ITEM.label}
    >
      {docQuery.isPending ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full rounded-xl" />
          <div className="grid gap-4 lg:grid-cols-12">
            <Skeleton className="h-[520px] rounded-xl lg:col-span-9" />
            <Skeleton className="hidden h-[520px] rounded-xl lg:col-span-3 lg:block" />
          </div>
        </div>
      ) : docQuery.isError || !doc ? (
        <Card className="border-slate-200 bg-white">
          <CardContent className="space-y-4 p-6">
            <FormBanner variant="error" title="Không thể tải chi tiết tài liệu">
              {isApiError(docQuery.error)
                ? docQuery.error.message
                : "Tài liệu không tồn tại hoặc đã bị xóa."}
            </FormBanner>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={getWorkspaceHref(wsId, "docs")}>
                  <ArrowLeft className="mr-1.5 size-4" />
                  Quay lại danh sách tài liệu
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void docQuery.refetch()}
              >
                <RefreshCw className="mr-1.5 size-4" />
                Thử lại
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <DocEditorWorkspace
          key={`${doc.id}-v${doc.currentVersion}-${doc.status}-${doc.updatedAt}-${currentRole ?? "none"}-${user?.id ?? "anon"}`}
          wsId={wsId}
          doc={doc}
          repo={repo}
          currentRole={currentRole}
          currentUserId={user?.id ?? null}
          linkedDrifts={linkedDrifts}
          driftsLoading={canReadDrifts && driftsQuery.isPending}
          driftsRestricted={driftsRestricted}
        />
      )}
    </RoleGate>
  );
}
