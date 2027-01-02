"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Info,
  Lightbulb,
  ShieldAlert,
} from "lucide-react";
import { isSafeHref } from "@/lib/doc-helpers";
import { cn } from "@/lib/utils";

type CalloutKind = "NOTE" | "TIP" | "IMPORTANT" | "WARNING" | "CAUTION";

type TableAlign = "left" | "center" | "right";

type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3 | 4; text: string }
  | { type: "paragraph"; text: string }
  | { type: "code"; language: string; code: string }
  | { type: "blockquote"; callout: CalloutKind | null; lines: string[] }
  | {
      type: "list";
      ordered: boolean;
      items: Array<{
        text: string;
        checked?: boolean;
        depth: number;
      }>;
    }
  | {
      type: "table";
      headers: string[];
      alignments: TableAlign[];
      rows: string[][];
    }
  | { type: "hr" };

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function parseTableAlignments(line: string): TableAlign[] | null {
  const cells = splitTableRow(line);
  if (cells.length === 0) {
    return null;
  }
  const alignments: TableAlign[] = [];
  for (const cell of cells) {
    if (!/^:?-{3,}:?$/.test(cell)) {
      return null;
    }
    if (cell.startsWith(":") && cell.endsWith(":")) {
      alignments.push("center");
    } else if (cell.endsWith(":")) {
      alignments.push("right");
    } else {
      alignments.push("left");
    }
  }
  return alignments;
}

function isHorizontalRule(line: string): boolean {
  return /^\s*(?:[-*_]\s*){3,}$/.test(line);
}

function isListLine(line: string): {
  ordered: boolean;
  depth: number;
  text: string;
  checked?: boolean;
} | null {
  const unorderedMatch = line.match(/^(\s*)[-+*]\s+(.*)$/);
  if (unorderedMatch) {
    const indent = unorderedMatch[1]?.length ?? 0;
    let text = unorderedMatch[2] ?? "";
    let checked: boolean | undefined;
    const taskMatch = text.match(/^\[( |x|X)\]\s+(.*)$/);
    if (taskMatch) {
      checked = taskMatch[1]?.toLowerCase() === "x";
      text = taskMatch[2] ?? "";
    }
    return {
      ordered: false,
      depth: Math.min(3, Math.floor(indent / 2)),
      text,
      checked,
    };
  }

  const orderedMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);
  if (orderedMatch) {
    const indent = orderedMatch[1]?.length ?? 0;
    return {
      ordered: true,
      depth: Math.min(3, Math.floor(indent / 2)),
      text: orderedMatch[2] ?? "",
    };
  }

  return null;
}

function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";

    // Blank line
    if (line.trim() === "") {
      index += 1;
      continue;
    }

    // Fenced code block (``` or ~~~)
    const fenceMatch = line.match(/^\s*(```|~~~)\s*([a-zA-Z0-9_+#.-]*)\s*$/);
    if (fenceMatch) {
      const fence = fenceMatch[1] ?? "```";
      const language = (fenceMatch[2] ?? "").trim();
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length) {
        const current = lines[index] ?? "";
        if (current.trim().startsWith(fence)) {
          index += 1;
          break;
        }
        codeLines.push(current);
        index += 1;
      }
      blocks.push({
        type: "code",
        language,
        code: codeLines.join("\n"),
      });
      continue;
    }

    // Heading (# through ####, clamp deeper levels to H4)
    const headingMatch = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const rawLevel = headingMatch[1]?.length ?? 1;
      const level = Math.min(4, Math.max(1, rawLevel)) as 1 | 2 | 3 | 4;
      blocks.push({
        type: "heading",
        level,
        text: headingMatch[2] ?? "",
      });
      index += 1;
      continue;
    }

    // Horizontal rule
    if (isHorizontalRule(line)) {
      blocks.push({ type: "hr" });
      index += 1;
      continue;
    }

    // GFM Table (header + separator row)
    if (line.includes("|") && index + 1 < lines.length) {
      const alignments = parseTableAlignments(lines[index + 1] ?? "");
      if (alignments) {
        const headers = splitTableRow(line);
        const rows: string[][] = [];
        index += 2;
        while (index < lines.length) {
          const rowLine = lines[index] ?? "";
          if (!rowLine.trim() || !rowLine.includes("|")) {
            break;
          }
          rows.push(splitTableRow(rowLine));
          index += 1;
        }
        blocks.push({
          type: "table",
          headers,
          alignments,
          rows,
        });
        continue;
      }
    }

    // Blockquote / Mintlify-style Callout
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index] ?? "")) {
        quoteLines.push((lines[index] ?? "").replace(/^\s*>\s?/, ""));
        index += 1;
      }
      let callout: CalloutKind | null = null;
      const firstLine = quoteLines[0]?.trim() ?? "";
      const calloutMatch = firstLine.match(
        /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i
      );
      if (calloutMatch) {
        callout = (calloutMatch[1]?.toUpperCase() ?? "NOTE") as CalloutKind;
        const remainder = (calloutMatch[2] ?? "").trim();
        if (remainder) {
          quoteLines[0] = remainder;
        } else {
          quoteLines.shift();
        }
      }
      blocks.push({
        type: "blockquote",
        callout,
        lines: quoteLines,
      });
      continue;
    }

    // Unordered or ordered list
    const firstListItem = isListLine(line);
    if (firstListItem) {
      const items: Array<{ text: string; checked?: boolean; depth: number }> =
        [];
      const ordered = firstListItem.ordered;
      while (index < lines.length) {
        const parsedItem = isListLine(lines[index] ?? "");
        if (!parsedItem) {
          break;
        }
        // Start a new list block if top-level ordered/unordered style switches
        if (parsedItem.depth === 0 && parsedItem.ordered !== ordered) {
          break;
        }
        items.push({
          text: parsedItem.text,
          checked: parsedItem.checked,
          depth: parsedItem.depth,
        });
        index += 1;
      }
      blocks.push({
        type: "list",
        ordered,
        items,
      });
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paragraphLines: string[] = [];
    while (index < lines.length) {
      const current = lines[index] ?? "";
      if (
        current.trim() === "" ||
        /^\s*(```|~~~)/.test(current) ||
        /^\s*#{1,6}\s+/.test(current) ||
        /^\s*>\s?/.test(current) ||
        isHorizontalRule(current) ||
        isListLine(current) !== null
      ) {
        break;
      }
      if (
        current.includes("|") &&
        index + 1 < lines.length &&
        parseTableAlignments(lines[index + 1] ?? "") !== null
      ) {
        break;
      }
      paragraphLines.push(current);
      index += 1;
    }
    blocks.push({
      type: "paragraph",
      text: paragraphLines.join(" "),
    });
  }

  return blocks;
}

/**
 * XSS-safe inline tokenizer rendering pure React elements (no raw HTML injection).
 */
function renderInlineTokens(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Matches: `code`, [label](url), **bold**, __bold__, ~~strike~~, *italic*, _italic_
  const tokenRegex =
    /(`[^`]+`|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*\n]+\*|_[^_\n]+_)/g;

  let lastIndex = 0;
  let matchIndex = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(text);

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const tokenKey = `${keyPrefix}-${matchIndex}`;
    matchIndex += 1;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={tokenKey}
          className="rounded border border-slate-200/80 bg-slate-100 px-1.5 py-0.5 font-mono text-[0.84em] font-medium text-slate-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const label = linkMatch[1] ?? "";
        const href = (linkMatch[2] ?? "").trim();
        if (isSafeHref(href)) {
          const isExternal = /^https?:\/\//i.test(href);
          nodes.push(
            <a
              key={tokenKey}
              href={href}
              target={isExternal ? "_blank" : undefined}
              rel={isExternal ? "noopener noreferrer" : undefined}
              className="font-medium text-sky-700 underline decoration-sky-300 underline-offset-2 transition-colors hover:text-sky-900 hover:decoration-sky-600"
            >
              {renderInlineTokens(label, `${tokenKey}-lbl`)}
            </a>
          );
        } else {
          nodes.push(
            <span key={tokenKey} className="text-slate-700">
              {label}
            </span>
          );
        }
      } else {
        nodes.push(token);
      }
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      nodes.push(
        <strong key={tokenKey} className="font-semibold text-slate-900">
          {renderInlineTokens(token.slice(2, -2), `${tokenKey}-b`)}
        </strong>
      );
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push(
        <del key={tokenKey} className="text-slate-400">
          {renderInlineTokens(token.slice(2, -2), `${tokenKey}-s`)}
        </del>
      );
    } else if (
      (token.startsWith("*") && token.endsWith("*")) ||
      (token.startsWith("_") && token.endsWith("_"))
    ) {
      nodes.push(
        <em key={tokenKey} className="italic text-slate-800">
          {renderInlineTokens(token.slice(1, -1), `${tokenKey}-i`)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
    match = tokenRegex.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function CodeBlockView({
  language,
  code,
}: {
  language: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3.5 py-2">
        <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-400">
          {language || "text"}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Sao chép đoạn mã"
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-400" />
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
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

const CALLOUT_STYLES: Record<
  CalloutKind,
  {
    label: string;
    containerClass: string;
    iconClass: string;
    Icon: typeof Info;
  }
> = {
  NOTE: {
    label: "Ghi chú",
    containerClass: "border-sky-200 bg-sky-50/70 text-sky-950",
    iconClass: "text-sky-600",
    Icon: Info,
  },
  TIP: {
    label: "Gợi ý",
    containerClass: "border-emerald-200 bg-emerald-50/70 text-emerald-950",
    iconClass: "text-emerald-600",
    Icon: Lightbulb,
  },
  IMPORTANT: {
    label: "Quan trọng",
    containerClass: "border-violet-200 bg-violet-50/70 text-violet-950",
    iconClass: "text-violet-600",
    Icon: Info,
  },
  WARNING: {
    label: "Cảnh báo",
    containerClass: "border-amber-200 bg-amber-50/70 text-amber-950",
    iconClass: "text-amber-600",
    Icon: AlertTriangle,
  },
  CAUTION: {
    label: "Lưu ý rủi ro",
    containerClass: "border-red-200 bg-red-50/70 text-red-950",
    iconClass: "text-red-600",
    Icon: ShieldAlert,
  },
};

const DEPTH_PADDING: Record<number, string> = {
  0: "ml-0",
  1: "ml-5",
  2: "ml-10",
  3: "ml-14",
};

interface MarkdownPreviewProps {
  content: string;
  className?: string;
}

export function MarkdownPreview({ content, className }: MarkdownPreviewProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  if (!content.trim()) {
    return (
      <div
        className={cn(
          "flex min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400",
          className
        )}
      >
        <p className="font-medium text-slate-500">Chưa có nội dung Markdown</p>
        <p className="mt-1 text-xs text-slate-400">
          Nhập nội dung ở khung soạn thảo để xem bản hiển thị trực tiếp tại đây.
        </p>
      </div>
    );
  }

  return (
    <article
      data-testid="markdown-live-preview"
      className={cn(
        "max-w-none space-y-3.5 text-sm leading-7 text-slate-700",
        className
      )}
    >
      {blocks.map((block, index) => {
        const blockKey = `md-block-${index}`;

        switch (block.type) {
          case "heading": {
            const inner = renderInlineTokens(block.text, blockKey);
            if (block.level === 1) {
              return (
                <h1
                  key={blockKey}
                  className="border-b border-slate-200 pb-2 text-2xl font-bold tracking-tight text-slate-900 first:mt-0 mt-6"
                >
                  {inner}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2
                  key={blockKey}
                  className="border-b border-slate-100 pb-1.5 text-xl font-semibold tracking-tight text-slate-900 first:mt-0 mt-6"
                >
                  {inner}
                </h2>
              );
            }
            if (block.level === 3) {
              return (
                <h3
                  key={blockKey}
                  className="text-base font-semibold tracking-tight text-slate-900 first:mt-0 mt-5"
                >
                  {inner}
                </h3>
              );
            }
            return (
              <h4
                key={blockKey}
                className="text-sm font-semibold uppercase tracking-wide text-slate-700 first:mt-0 mt-4"
              >
                {inner}
              </h4>
            );
          }

          case "paragraph":
            return (
              <p key={blockKey} className="leading-7 text-slate-700">
                {renderInlineTokens(block.text, blockKey)}
              </p>
            );

          case "code":
            return (
              <CodeBlockView
                key={blockKey}
                language={block.language}
                code={block.code}
              />
            );

          case "hr":
            return <hr key={blockKey} className="my-5 border-slate-200" />;

          case "blockquote": {
            if (block.callout) {
              const style = CALLOUT_STYLES[block.callout];
              const Icon = style.Icon;
              return (
                <div
                  key={blockKey}
                  className={cn(
                    "my-4 rounded-xl border px-4 py-3 text-sm",
                    style.containerClass
                  )}
                >
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
                    <Icon className={cn("size-3.5", style.iconClass)} />
                    <span>{style.label}</span>
                  </div>
                  <div className="space-y-1 text-sm leading-relaxed">
                    {block.lines.map((quoteLine, lineIdx) => (
                      <p key={`${blockKey}-cl-${lineIdx}`}>
                        {renderInlineTokens(
                          quoteLine,
                          `${blockKey}-cl-${lineIdx}`
                        )}
                      </p>
                    ))}
                  </div>
                </div>
              );
            }

            return (
              <blockquote
                key={blockKey}
                className="my-4 border-l-3 border-slate-300 bg-slate-50/80 py-2 pl-4 pr-3 text-sm text-slate-600 rounded-r-lg"
              >
                {block.lines.map((quoteLine, lineIdx) => (
                  <p key={`${blockKey}-bq-${lineIdx}`}>
                    {renderInlineTokens(
                      quoteLine,
                      `${blockKey}-bq-${lineIdx}`
                    )}
                  </p>
                ))}
              </blockquote>
            );
          }

          case "list": {
            const ListTag = block.ordered ? "ol" : "ul";
            return (
              <ListTag
                key={blockKey}
                className={cn(
                  "my-3 space-y-1.5 pl-5 text-slate-700",
                  block.ordered ? "list-decimal" : "list-disc"
                )}
              >
                {block.items.map((item, itemIdx) => (
                  <li
                    key={`${blockKey}-li-${itemIdx}`}
                    className={cn(
                      "leading-relaxed",
                      DEPTH_PADDING[item.depth] ?? "ml-0",
                      item.checked !== undefined && "list-none -ml-5 flex items-start gap-2"
                    )}
                  >
                    {item.checked !== undefined ? (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-1.5 inline-flex size-4 shrink-0 items-center justify-center rounded border text-[10px]",
                          item.checked
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-300 bg-white"
                        )}
                      >
                        {item.checked ? <Check className="size-2.5" /> : null}
                      </span>
                    ) : null}
                    <span className="min-w-0">
                      {renderInlineTokens(
                        item.text,
                        `${blockKey}-li-${itemIdx}`
                      )}
                    </span>
                  </li>
                ))}
              </ListTag>
            );
          }

          case "table": {
            const alignClass = (colIdx: number) => {
              const align = block.alignments[colIdx] ?? "left";
              if (align === "center") return "text-center";
              if (align === "right") return "text-right";
              return "text-left";
            };
            return (
              <div
                key={blockKey}
                className="my-4 overflow-x-auto rounded-xl border border-slate-200 bg-white"
              >
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90">
                      {block.headers.map((header, colIdx) => (
                        <th
                          key={`${blockKey}-th-${colIdx}`}
                          className={cn(
                            "px-3.5 py-2.5 font-semibold text-slate-800",
                            alignClass(colIdx)
                          )}
                        >
                          {renderInlineTokens(
                            header,
                            `${blockKey}-th-${colIdx}`
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {block.rows.map((row, rowIdx) => (
                      <tr
                        key={`${blockKey}-tr-${rowIdx}`}
                        className="hover:bg-slate-50/60"
                      >
                        {block.headers.map((_h, colIdx) => (
                          <td
                            key={`${blockKey}-td-${rowIdx}-${colIdx}`}
                            className={cn(
                              "px-3.5 py-2.5 text-slate-700 align-top",
                              alignClass(colIdx)
                            )}
                          >
                            <Fragment>
                              {renderInlineTokens(
                                row[colIdx] ?? "",
                                `${blockKey}-td-${rowIdx}-${colIdx}`
                              )}
                            </Fragment>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          default:
            return null;
        }
      })}
    </article>
  );
}
