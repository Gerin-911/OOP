"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import {
  findNavItemByPathname,
  getWorkspaceHref,
} from "@/config/navigation";
import { useWorkspace } from "@/providers/workspace-provider";

export function Breadcrumbs() {
  const pathname = usePathname();
  const { wsId, workspace, isLoading } = useWorkspace();
  const activeItem = findNavItemByPathname(pathname);

  const workspaceLabel = isLoading
    ? "Đang tải..."
    : (workspace?.name ?? "Workspace");
  const currentPageLabel = activeItem?.label ?? "Workspace";

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-1.5 text-sm"
    >
      <Link
        href={getWorkspaceHref(wsId, "dashboard")}
        className="hidden max-w-[180px] truncate font-medium text-slate-500 transition-colors hover:text-slate-900 sm:inline-block md:max-w-[240px]"
      >
        {workspaceLabel}
      </Link>

      <ChevronRight
        aria-hidden="true"
        className="hidden size-4 shrink-0 text-slate-400 sm:inline-block"
      />

      <span
        aria-current="page"
        className="truncate font-semibold text-slate-900"
      >
        {currentPageLabel}
      </span>
    </nav>
  );
}
