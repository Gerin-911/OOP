"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import {
  findNavItemByPathname,
  getWorkspaceHref,
} from "@/config/navigation";
import { services } from "@/lib/api-client";
import { useWorkspace } from "@/providers/workspace-provider";

function extractDocIdFromPathname(pathname: string): string | null {
  const match = pathname.match(/^\/w\/[^/]+\/docs\/([^/?#]+)/);
  if (!match?.[1]) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const { wsId, workspace, isLoading } = useWorkspace();
  const activeItem = findNavItemByPathname(pathname);
  const docId = extractDocIdFromPathname(pathname);

  const docBreadcrumbQuery = useQuery({
    queryKey: ["doc", wsId, docId],
    enabled: Boolean(wsId && docId),
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      const response = await services.docs.getDoc(wsId, docId as string);
      return response.data;
    },
  });

  const workspaceLabel = isLoading
    ? "Đang tải..."
    : (workspace?.name ?? "Workspace");
  const currentPageLabel = activeItem?.label ?? "Workspace";

  if (docId) {
    const docLabel =
      docBreadcrumbQuery.data?.title ??
      (docBreadcrumbQuery.isPending ? "Đang tải tài liệu..." : docId);

    return (
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 items-center gap-1.5 text-sm"
      >
        <Link
          href={getWorkspaceHref(wsId, "dashboard")}
          className="hidden max-w-[160px] truncate font-medium text-slate-500 transition-colors hover:text-slate-900 md:inline-block lg:max-w-[200px]"
        >
          {workspaceLabel}
        </Link>

        <ChevronRight
          aria-hidden="true"
          className="hidden size-4 shrink-0 text-slate-400 md:inline-block"
        />

        <Link
          href={getWorkspaceHref(wsId, "docs")}
          className="shrink-0 font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          {activeItem?.label ?? "Tài liệu"}
        </Link>

        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-slate-400"
        />

        <span
          aria-current="page"
          data-testid="breadcrumb-doc-title"
          className="max-w-[200px] truncate font-semibold text-slate-900 sm:max-w-[300px] lg:max-w-[380px]"
        >
          {docLabel}
        </span>
      </nav>
    );
  }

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
