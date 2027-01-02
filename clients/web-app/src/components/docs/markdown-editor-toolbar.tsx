"use client";

import {
  Bold,
  Code,
  Code2,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Table,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export type MarkdownFormatAction =
  | "h2"
  | "h3"
  | "bold"
  | "italic"
  | "inline-code"
  | "code-block"
  | "bullet-list"
  | "ordered-list"
  | "blockquote"
  | "table"
  | "link";

interface ToolbarItem {
  action: MarkdownFormatAction;
  label: string;
  shortcut?: string;
  icon: LucideIcon;
}

const TOOLBAR_GROUPS: readonly (readonly ToolbarItem[])[] = [
  [
    { action: "h2", label: "Tiêu đề H2", icon: Heading2 },
    { action: "h3", label: "Tiêu đề H3", icon: Heading3 },
  ],
  [
    { action: "bold", label: "In đậm", shortcut: "**text**", icon: Bold },
    { action: "italic", label: "In nghiêng", shortcut: "*text*", icon: Italic },
    {
      action: "inline-code",
      label: "Mã nội tuyến",
      shortcut: "`code`",
      icon: Code,
    },
  ],
  [
    { action: "code-block", label: "Chèn khối mã (Code block)", icon: Code2 },
    { action: "bullet-list", label: "Danh sách gạch đầu dòng", icon: List },
    { action: "ordered-list", label: "Danh sách đánh số", icon: ListOrdered },
    { action: "blockquote", label: "Trích dẫn / Callout", icon: Quote },
    { action: "table", label: "Chèn bảng Markdown", icon: Table },
    { action: "link", label: "Chèn liên kết", icon: Link2 },
  ],
];

interface MarkdownEditorToolbarProps {
  disabled?: boolean;
  onAction: (action: MarkdownFormatAction) => void;
}

export function MarkdownEditorToolbar({
  disabled = false,
  onAction,
}: MarkdownEditorToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Thanh công cụ biên tập Markdown"
      className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50/80 px-2 py-1.5"
    >
      {TOOLBAR_GROUPS.map((group, groupIndex) => (
        <div key={groupIndex} className="flex items-center gap-0.5">
          {groupIndex > 0 ? (
            <Separator orientation="vertical" className="mx-1 h-4 bg-slate-200" />
          ) : null}
          {group.map((item) => {
            const Icon = item.icon;
            return (
              <Tooltip key={item.action}>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    aria-label={item.label}
                    data-testid={`md-tool-${item.action}`}
                    onClick={() => onAction(item.action)}
                    className="size-7 p-0 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                  >
                    <Icon className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <span>{item.label}</span>
                  {item.shortcut ? (
                    <span className="ml-1.5 font-mono text-[10px] opacity-80">
                      {item.shortcut}
                    </span>
                  ) : null}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/**
 * Pure helper computing the updated Markdown text and caret range after applying a toolbar action.
 */
export function applyMarkdownAction(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  action: MarkdownFormatAction
): {
  nextValue: string;
  nextSelectionStart: number;
  nextSelectionEnd: number;
} {
  const selected = value.slice(selectionStart, selectionEnd);
  const before = value.slice(0, selectionStart);
  const after = value.slice(selectionEnd);
  const needsLeadingNewline = before.length > 0 && !before.endsWith("\n");
  const prefixNl = needsLeadingNewline ? "\n" : "";

  const wrap = (left: string, right: string, placeholder: string) => {
    const body = selected || placeholder;
    const nextValue = `${before}${left}${body}${right}${after}`;
    const start = selectionStart + left.length;
    return {
      nextValue,
      nextSelectionStart: start,
      nextSelectionEnd: start + body.length,
    };
  };

  switch (action) {
    case "h2": {
      const body = selected || "Tiêu đề mục";
      const snippet = `${prefixNl}## ${body}`;
      const start = before.length + prefixNl.length + 3;
      return {
        nextValue: `${before}${snippet}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: start + body.length,
      };
    }
    case "h3": {
      const body = selected || "Tiêu đề phụ";
      const snippet = `${prefixNl}### ${body}`;
      const start = before.length + prefixNl.length + 4;
      return {
        nextValue: `${before}${snippet}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: start + body.length,
      };
    }
    case "bold":
      return wrap("**", "**", "văn bản in đậm");
    case "italic":
      return wrap("*", "*", "văn bản in nghiêng");
    case "inline-code":
      return wrap("`", "`", "identifier");
    case "code-block": {
      const body = selected || "// Mã nguồn minh họa";
      const open = `${prefixNl}\`\`\`ts\n`;
      const close = "\n```\n";
      const start = before.length + open.length;
      return {
        nextValue: `${before}${open}${body}${close}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: start + body.length,
      };
    }
    case "bullet-list": {
      const body = selected || "Mục đầu tiên";
      const lines = body
        .split("\n")
        .map((line) => `- ${line}`)
        .join("\n");
      const snippet = `${prefixNl}${lines}`;
      const start = before.length + prefixNl.length + 2;
      return {
        nextValue: `${before}${snippet}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: before.length + snippet.length,
      };
    }
    case "ordered-list": {
      const body = selected || "Bước đầu tiên";
      const lines = body
        .split("\n")
        .map((line, idx) => `${idx + 1}. ${line}`)
        .join("\n");
      const snippet = `${prefixNl}${lines}`;
      const start = before.length + prefixNl.length + 3;
      return {
        nextValue: `${before}${snippet}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: before.length + snippet.length,
      };
    }
    case "blockquote": {
      const body = selected || "Ghi chú kỹ thuật quan trọng";
      const lines = body
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
      const snippet = `${prefixNl}${lines}`;
      const start = before.length + prefixNl.length + 2;
      return {
        nextValue: `${before}${snippet}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: before.length + snippet.length,
      };
    }
    case "table": {
      const snippet = `${prefixNl}| Tham số | Kiểu dữ liệu | Mô tả |\n| --- | --- | --- |\n| id | string | Mã định danh |\n`;
      const start = before.length + prefixNl.length + 2;
      return {
        nextValue: `${before}${snippet}${after}`,
        nextSelectionStart: start,
        nextSelectionEnd: start + 7,
      };
    }
    case "link": {
      const label = selected || "Tên liên kết";
      const url = "https://";
      const snippet = `[${label}](${url})`;
      const urlStart = before.length + label.length + 3;
      return {
        nextValue: `${before}${snippet}${after}`,
        nextSelectionStart: urlStart,
        nextSelectionEnd: urlStart + url.length,
      };
    }
  }
}
