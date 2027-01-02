"use client";

import { useState } from "react";
import { Check, Copy, FileDiff } from "lucide-react";
import type { DiffResult } from "@/lib/diff-utils";
import { cn } from "@/lib/utils";

interface UnifiedDiffViewerProps {
  diff: DiffResult;
  rawText?: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  testId?: string;
  className?: string;
}

export function UnifiedDiffViewer({
  diff,
  rawText,
  emptyTitle = "Không có dữ liệu diff",
  emptyDescription = "Hệ thống chưa ghi nhận thay đổi dòng cụ thể cho mục này.",
  testId,
  className,
}: UnifiedDiffViewerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const contentToCopy =
      rawText ??
      diff.lines
        .map((line) => {
          if (line.kind === "added") return `+${line.text}`;
          if (line.kind === "removed") return `-${line.text}`;
          if (line.kind === "context") return ` ${line.text}`;
          return line.text;
        })
        .join("\n");

    try {
      await navigator.clipboard.writeText(contentToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (diff.lines.length === 0) {
    return (
      <div
        data-testid={testId}
        className={cn(
          "flex min-h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/40 px-4 py-10 text-center",
          className
        )}
      >
        <FileDiff className="mb-2 size-7 text-slate-300" />
        <p className="text-xs font-semibold text-slate-700">{emptyTitle}</p>
        <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-500">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid={testId}
      className={cn(
        "overflow-hidden rounded-lg border border-slate-200 bg-white",
        className
      )}
    >
      {/* Diff Stats Bar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-3 py-1.5 text-[11px]">
        <div className="flex items-center gap-2 font-mono">
          <span className="font-semibold text-emerald-700">
            +{diff.addedCount}
          </span>
          <span className="font-semibold text-red-700">
            -{diff.removedCount}
          </span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-500">{diff.lines.length} dòng</span>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Sao chép diff"
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-600" />
              Đã chép
            </>
          ) : (
            <>
              <Copy className="size-3" />
              Sao chép
            </>
          )}
        </button>
      </div>

      {/* Line-by-line scrollable diff table */}
      <div className="max-h-[540px] overflow-auto font-mono text-[11.5px] leading-5">
        <table className="w-full border-collapse">
          <tbody>
            {diff.lines.map((line, index) => {
              if (line.kind === "hunk") {
                return (
                  <tr
                    key={index}
                    className="border-y border-sky-100 bg-sky-50/80 text-sky-800"
                  >
                    <td className="w-10 select-none px-2 py-0.5 text-right text-[10px] text-sky-400">
                      ...
                    </td>
                    <td className="w-10 select-none border-r border-sky-100 px-2 py-0.5 text-right text-[10px] text-sky-400">
                      ...
                    </td>
                    <td className="w-5 select-none px-1.5 py-0.5 text-center text-sky-500">
                      @@
                    </td>
                    <td className="whitespace-pre px-2 py-0.5 font-medium">
                      {line.text}
                    </td>
                  </tr>
                );
              }

              if (line.kind === "meta") {
                return (
                  <tr key={index} className="bg-slate-100/70 text-slate-500">
                    <td className="w-10 select-none px-2 py-0.5 text-right text-[10px]" />
                    <td className="w-10 select-none border-r border-slate-200/70 px-2 py-0.5 text-right text-[10px]" />
                    <td className="w-5 select-none px-1.5 py-0.5" />
                    <td className="whitespace-pre px-2 py-0.5 text-[11px]">
                      {line.text}
                    </td>
                  </tr>
                );
              }

              const isAdded = line.kind === "added";
              const isRemoved = line.kind === "removed";

              return (
                <tr
                  key={index}
                  className={cn(
                    isAdded && "bg-emerald-50/90 text-emerald-950",
                    isRemoved && "bg-red-50/90 text-red-950",
                    !isAdded && !isRemoved && "bg-white text-slate-700"
                  )}
                >
                  <td
                    className={cn(
                      "w-10 select-none px-2 py-0.5 text-right text-[10px]",
                      isAdded
                        ? "bg-emerald-100/60 text-emerald-700/70"
                        : isRemoved
                          ? "bg-red-100/70 text-red-700/80"
                          : "bg-slate-50/70 text-slate-400"
                    )}
                  >
                    {line.oldLineNumber ?? ""}
                  </td>
                  <td
                    className={cn(
                      "w-10 select-none border-r px-2 py-0.5 text-right text-[10px]",
                      isAdded
                        ? "border-emerald-200/70 bg-emerald-100/60 text-emerald-700"
                        : isRemoved
                          ? "border-red-200/70 bg-red-100/70 text-red-700/70"
                          : "border-slate-100 bg-slate-50/70 text-slate-400"
                    )}
                  >
                    {line.newLineNumber ?? ""}
                  </td>
                  <td
                    className={cn(
                      "w-5 select-none px-1.5 py-0.5 text-center font-semibold",
                      isAdded && "text-emerald-700",
                      isRemoved && "text-red-700",
                      !isAdded && !isRemoved && "text-slate-300"
                    )}
                  >
                    {isAdded ? "+" : isRemoved ? "-" : " "}
                  </td>
                  <td className="whitespace-pre px-2 py-0.5">
                    {line.text || " "}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
