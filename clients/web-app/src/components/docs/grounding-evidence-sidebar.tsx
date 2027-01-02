"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  ExternalLink,
  FileCode2,
  GitCommitHorizontal,
  GitPullRequest,
  Search,
  ShieldCheck,
  Tag,
  X,
} from "lucide-react";
import {
  DRIFT_SEVERITY_META,
  DRIFT_TYPE_META,
  type DocumentDetail,
  type DriftAlert,
  type GroundingEvidence,
} from "@livingdocs/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { isSafeHref } from "@/lib/doc-helpers";
import { formatShortSha } from "@/lib/repo-status";
import { cn } from "@/lib/utils";

interface EvidenceItem {
  id: string;
  source: "PRIMARY" | "DRIFT";
  evidence: GroundingEvidence;
  explanation?: string;
  driftSeverity?: DriftAlert["severity"];
  driftType?: DriftAlert["driftType"];
}

function inferEntityCategory(codeEntity: string): string {
  const trimmed = codeEntity.trim();
  if (/^(GET|POST|PUT|PATCH|DELETE)\s+\//i.test(trimmed)) {
    return "API Endpoint";
  }
  if (trimmed.includes(".") || trimmed.includes("::")) {
    return "Method / Member";
  }
  if (/Service|Controller|Repository|Handler|Manager$/.test(trimmed)) {
    return "Service / Class";
  }
  return "Code Entity";
}

function CodeDiffPreview({ diff }: { diff: string }) {
  const lines = diff.replace(/\r\n/g, "\n").split("\n");
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-2.5 font-mono text-[11px] leading-relaxed">
      {lines.map((line, index) => {
        const isAdd = line.startsWith("+") && !line.startsWith("+++");
        const isDel = line.startsWith("-") && !line.startsWith("---");
        const isHunk = line.startsWith("@@");
        return (
          <div
            key={index}
            className={cn(
              "whitespace-pre px-1.5",
              isAdd && "bg-emerald-950/70 text-emerald-300",
              isDel && "bg-red-950/70 text-red-300",
              isHunk && "bg-sky-950/60 text-sky-300",
              !isAdd && !isDel && !isHunk && "text-slate-300"
            )}
          >
            {line || " "}
          </div>
        );
      })}
    </div>
  );
}

interface GroundingEvidenceSidebarProps {
  doc: DocumentDetail;
  linkedDrifts: readonly DriftAlert[];
  driftsLoading?: boolean;
  driftsRestricted?: boolean;
  onClose?: () => void;
  inSheet?: boolean;
}

export function GroundingEvidenceSidebar({
  doc,
  linkedDrifts,
  driftsLoading = false,
  driftsRestricted = false,
  onClose,
  inSheet = false,
}: GroundingEvidenceSidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedDiffIds, setExpandedDiffIds] = useState<
    Record<string, boolean>
  >({});

  const allEvidences = useMemo<EvidenceItem[]>(() => {
    const list: EvidenceItem[] = [];
    const seen = new Set<string>();

    if (doc.groundingEvidence) {
      const ev = doc.groundingEvidence;
      const key = `${ev.filePath}|${ev.codeEntity ?? ""}|${ev.commitSha}`;
      seen.add(key);
      list.push({
        id: "primary-grounding",
        source: "PRIMARY",
        evidence: ev,
      });
    }

    for (const drift of linkedDrifts) {
      if (!drift.groundingEvidence) {
        continue;
      }
      const ev = drift.groundingEvidence;
      const key = `${ev.filePath}|${ev.codeEntity ?? ""}|${ev.commitSha}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      list.push({
        id: `drift-${drift.id}`,
        source: "DRIFT",
        evidence: ev,
        explanation: drift.explanation,
        driftSeverity: drift.severity,
        driftType: drift.driftType,
      });
    }

    return list;
  }, [doc.groundingEvidence, linkedDrifts]);

  const filteredEvidences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return allEvidences;
    }
    return allEvidences.filter((item) => {
      const ev = item.evidence;
      const haystack = `${ev.filePath} ${ev.codeEntity ?? ""} ${ev.commitSha} ${ev.ticket ?? ""} ${ev.prNumber ? `#${ev.prNumber}` : ""} ${item.explanation ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [allEvidences, searchQuery]);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => {
        setCopiedId((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      data-testid="grounding-evidence-sidebar"
      className={cn(
        "flex h-full flex-col bg-white",
        !inSheet && "rounded-xl border border-slate-200"
      )}
    >
      {/* Header */}
      <div
        className={cn(
          "flex items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-3",
          inSheet && "pr-11"
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
            <ShieldCheck className="size-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-xs font-semibold text-slate-900">
              Bằng chứng căn cứ
            </h2>
            <p className="truncate text-[11px] text-slate-500">
              Grounding Evidence ({allEvidences.length})
            </p>
          </div>
        </div>

        {onClose && !inSheet ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Ẩn thanh bằng chứng căn cứ"
            onClick={onClose}
            className="size-7 p-0 text-slate-400 hover:text-slate-700"
          >
            <X className="size-4" />
          </Button>
        ) : null}
      </div>

      {/* Filter input */}
      <div className="border-b border-slate-100 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Lọc theo file, entity, commit SHA..."
            aria-label="Lọc bằng chứng căn cứ"
            data-testid="evidence-search-input"
            className="h-8 bg-slate-50/70 pl-8 text-xs"
          />
        </div>
      </div>

      {/* Evidence Cards */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {driftsLoading && allEvidences.length === 0 ? (
          <div className="space-y-2.5">
            <Skeleton className="h-28 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        ) : filteredEvidences.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 px-3 py-8 text-center">
            <FileCode2 className="mx-auto mb-2 size-6 text-slate-300" />
            <p className="text-xs font-medium text-slate-700">
              {allEvidences.length === 0
                ? "Chưa có bằng chứng căn cứ gắn kèm"
                : "Không có bằng chứng nào khớp bộ lọc"}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              {allEvidences.length === 0
                ? "Tài liệu sinh bằng AI Auto-Doc hoặc cập nhật từ Drift sẽ tự động đính kèm file nguồn, entity và commit hash tại đây."
                : "Thử xóa từ khóa tìm kiếm để xem toàn bộ bằng chứng."}
            </p>
          </div>
        ) : (
          filteredEvidences.map((item) => {
            const ev = item.evidence;
            const shaCopyKey = `sha-${item.id}`;
            const pathCopyKey = `path-${item.id}`;
            const hasDiff = Boolean(ev.codeDiff?.trim());
            const isDiffExpanded = Boolean(expandedDiffIds[item.id]);
            const severityMeta = item.driftSeverity
              ? DRIFT_SEVERITY_META[item.driftSeverity]
              : null;
            const driftTypeMeta = item.driftType
              ? DRIFT_TYPE_META[item.driftType]
              : null;

            return (
              <div
                key={item.id}
                data-testid={`evidence-card-${item.id}`}
                className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/40 p-3"
              >
                {/* Badge Header */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  {item.source === "PRIMARY" ? (
                    <Badge
                      variant="outline"
                      className="border-emerald-200 bg-emerald-50 text-[10px] font-medium text-emerald-700"
                    >
                      Căn cứ gốc (AI)
                    </Badge>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      {severityMeta ? (
                        <span
                          className={cn(
                            "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium",
                            severityMeta.badgeClass
                          )}
                        >
                          Drift {severityMeta.label}
                        </span>
                      ) : null}
                      {driftTypeMeta ? (
                        <span
                          className={cn(
                            "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium",
                            driftTypeMeta.badgeClass
                          )}
                        >
                          {driftTypeMeta.label}
                        </span>
                      ) : null}
                    </div>
                  )}

                  {ev.ticket ? (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700">
                      <Tag className="size-2.5 text-slate-400" />
                      {ev.ticket}
                    </span>
                  ) : null}
                </div>

                {/* Source File Path */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      File nguồn
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(pathCopyKey, ev.filePath)}
                      aria-label={`Sao chép đường dẫn ${ev.filePath}`}
                      className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                    >
                      {copiedId === pathCopyKey ? (
                        <>
                          <Check className="size-2.5 text-emerald-600" />
                          Đã chép
                        </>
                      ) : (
                        <>
                          <Copy className="size-2.5" />
                          Chép
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex items-start gap-1.5 rounded-md border border-slate-200/80 bg-white px-2 py-1.5">
                    <FileCode2 className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                    <code className="break-all font-mono text-[11px] font-medium text-slate-800">
                      {ev.filePath}
                    </code>
                  </div>
                </div>

                {/* Code Entity */}
                {ev.codeEntity ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                        Entity
                      </span>
                      <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-violet-200">
                        {inferEntityCategory(ev.codeEntity)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 rounded-md border border-slate-200/80 bg-white px-2 py-1.5">
                      <Code2 className="size-3.5 shrink-0 text-violet-500" />
                      <code className="break-all font-mono text-[11px] font-semibold text-slate-900">
                        {ev.codeEntity}
                      </code>
                    </div>
                  </div>
                ) : null}

                {/* Commit Hash & PR */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1">
                    <GitCommitHorizontal className="size-3 text-slate-400" />
                    <code
                      data-testid={`evidence-sha-${item.id}`}
                      className="font-mono text-[11px] font-semibold text-slate-800"
                    >
                      {formatShortSha(ev.commitSha)}
                    </code>
                    <button
                      type="button"
                      data-testid={`copy-sha-${item.id}`}
                      onClick={() => void handleCopyText(shaCopyKey, ev.commitSha)}
                      aria-label={`Sao chép commit hash ${ev.commitSha}`}
                      className="ml-0.5 inline-flex items-center rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      {copiedId === shaCopyKey ? (
                        <Check className="size-3 text-emerald-600" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                    </button>
                    {isSafeHref(ev.commitUrl) ? (
                      <a
                        href={ev.commitUrl as string}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Mở commit trên GitHub"
                        className="inline-flex items-center rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <ExternalLink className="size-3" />
                      </a>
                    ) : null}
                  </div>

                  {typeof ev.prNumber === "number" ? (
                    isSafeHref(ev.pullRequestUrl) ? (
                      <a
                        href={ev.pullRequestUrl as string}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-900"
                      >
                        <GitPullRequest className="size-3 text-slate-400" />
                        PR #{ev.prNumber}
                        <ExternalLink className="size-2.5 text-slate-400" />
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] font-medium text-slate-700">
                        <GitPullRequest className="size-3 text-slate-400" />
                        PR #{ev.prNumber}
                      </span>
                    )
                  ) : null}
                </div>

                {/* Explanation (from DriftAlert) */}
                {item.explanation ? (
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    {item.explanation}
                  </p>
                ) : null}

                {/* Collapsible Code Diff */}
                {hasDiff ? (
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDiffIds((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 transition-colors hover:text-slate-900"
                    >
                      {isDiffExpanded ? (
                        <>
                          <ChevronUp className="size-3.5" />
                          Ẩn code diff
                        </>
                      ) : (
                        <>
                          <ChevronDown className="size-3.5" />
                          Xem code diff căn cứ
                        </>
                      )}
                    </button>
                    {isDiffExpanded ? (
                      <CodeDiffPreview diff={ev.codeDiff as string} />
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })
        )}

        {driftsRestricted ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            Đang hiển thị bằng chứng căn cứ gốc từ{" "}
            <code className="font-mono">DocumentDetail</code>. Các bằng chứng
            Drift phụ thuộc endpoint <code className="font-mono">/drifts</code>{" "}
            chỉ mở cho Developer, Staff và Tech Lead.
          </p>
        ) : null}
      </div>
    </div>
  );
}
