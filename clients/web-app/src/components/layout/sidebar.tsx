"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenCheck,
  Building2,
  Check,
  ChevronsUpDown,
  LayoutGrid,
} from "lucide-react";
import { ROLE_META } from "@livingdocs/shared";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  findNavItemByPathname,
  getNavigationForRole,
  getWorkspaceHref,
} from "@/config/navigation";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/providers/workspace-provider";

interface SidebarProps {
  collapsed?: boolean;
  inDrawer?: boolean;
  onNavigate?: () => void;
}

export function Sidebar({
  collapsed = false,
  inDrawer = false,
  onNavigate,
}: SidebarProps) {
  const pathname = usePathname();
  const { wsId, workspace, workspaces, currentRole, switchWorkspace } =
    useWorkspace();

  const navGroups = getNavigationForRole(currentRole);
  const activeItem = findNavItemByPathname(pathname);
  const roleMeta = currentRole ? ROLE_META[currentRole] : null;

  const hasTokenQuota =
    typeof workspace?.monthlyTokenQuota === "number" &&
    workspace.monthlyTokenQuota > 0;
  const tokensUsed = workspace?.tokensUsed ?? 0;
  const tokenQuota = workspace?.monthlyTokenQuota ?? 0;
  const quotaPercent = hasTokenQuota
    ? Math.min(100, Math.round((tokensUsed / tokenQuota) * 100))
    : 0;

  return (
    <div className="flex h-full flex-col bg-white text-slate-900">
      {/* Brand + Workspace Switcher */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-slate-200 px-3",
          collapsed ? "justify-center" : "gap-2",
          inDrawer && !collapsed && "pr-12"
        )}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Chuyển Workspace"
              className={cn(
                "flex items-center rounded-lg text-left transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400",
                collapsed
                  ? "size-10 justify-center"
                  : "w-full gap-2.5 px-2 py-1.5"
              )}
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs">
                <BookOpenCheck className="size-4" />
              </div>

              {!collapsed ? (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold leading-tight text-slate-900">
                      {workspace?.name ?? "LivingDocs"}
                    </p>
                    <p className="truncate font-mono text-[11px] leading-tight text-slate-500">
                      {workspace?.slug ? `/${workspace.slug}` : "Workspace"}
                    </p>
                  </div>
                  <ChevronsUpDown className="size-4 shrink-0 text-slate-400" />
                </>
              ) : null}
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="start"
            sideOffset={6}
            className="w-64 p-1.5"
          >
            <DropdownMenuLabel className="px-2 py-1.5 text-xs font-medium text-slate-500">
              Workspace của bạn
            </DropdownMenuLabel>

            {workspaces.length === 0 ? (
              <div className="px-2 py-2 text-xs text-slate-500">
                Chưa có danh sách Workspace
              </div>
            ) : (
              workspaces.map((item) => {
                const isSelected = item.id === wsId;
                const itemRoleMeta = item.role ? ROLE_META[item.role] : null;
                return (
                  <DropdownMenuItem
                    key={item.id}
                    onSelect={() => {
                      if (!isSelected) {
                        switchWorkspace(item);
                      }
                      onNavigate?.();
                    }}
                    className="flex cursor-pointer items-center justify-between gap-2 px-2 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Building2 className="size-4 shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-900">
                          {item.name}
                        </p>
                        {itemRoleMeta ? (
                          <p className="truncate text-[11px] text-slate-500">
                            {itemRoleMeta.label}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    {isSelected ? (
                      <Check className="size-4 shrink-0 text-emerald-600" />
                    ) : null}
                  </DropdownMenuItem>
                );
              })
            )}

            <DropdownMenuSeparator />

            <DropdownMenuItem asChild className="cursor-pointer px-2 py-2">
              <Link href="/workspaces" onClick={onNavigate}>
                <LayoutGrid className="size-4 text-slate-500" />
                <span className="text-xs font-medium">
                  Xem tất cả Workspace
                </span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* RBAC-filtered Navigation Groups */}
      <nav
        aria-label="Điều hướng chính"
        className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4"
      >
        {navGroups.map((group) => (
          <div key={group.id} className="space-y-1">
            {!collapsed ? (
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.label}
              </p>
            ) : (
              <div className="mx-auto my-1 h-px w-6 bg-slate-200" />
            )}

            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const href = getWorkspaceHref(wsId, item.segment);
                const isActive = activeItem?.id === item.id;

                const linkElement = (
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group flex items-center rounded-lg text-sm font-medium transition-colors",
                      collapsed
                        ? "mx-auto size-10 justify-center"
                        : "gap-2.5 px-2.5 py-2",
                      isActive
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        isActive
                          ? "text-white"
                          : "text-slate-400 group-hover:text-slate-700"
                      )}
                    />
                    {!collapsed ? (
                      <span className="truncate">{item.label}</span>
                    ) : (
                      <span className="sr-only">{item.label}</span>
                    )}
                  </Link>
                );

                return (
                  <li key={item.id}>
                    {collapsed ? (
                      <Tooltip>
                        <TooltipTrigger asChild>{linkElement}</TooltipTrigger>
                        <TooltipContent side="right" sideOffset={8}>
                          {item.label}
                        </TooltipContent>
                      </Tooltip>
                    ) : (
                      linkElement
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer: Current Role Badge & AI Token Quota */}
      <div className="shrink-0 border-t border-slate-200 p-3">
        {collapsed ? (
          roleMeta ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex justify-center">
                  <span
                    className={cn(
                      "inline-flex h-7 min-w-11 items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-semibold",
                      roleMeta.badgeClass
                    )}
                  >
                    {roleMeta.shortLabel}
                  </span>
                </div>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={8}>
                Vai trò: {roleMeta.label}
              </TooltipContent>
            </Tooltip>
          ) : null
        ) : (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500">
                Vai trò hiện tại
              </span>
              {roleMeta ? (
                <span
                  data-testid="sidebar-role-badge"
                  className={cn(
                    "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                    roleMeta.badgeClass
                  )}
                >
                  {roleMeta.label}
                </span>
              ) : (
                <span className="text-[11px] font-medium text-slate-600">
                  Thành viên
                </span>
              )}
            </div>

            {hasTokenQuota ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Hạn mức AI Token</span>
                  <span className="font-mono font-medium text-slate-700">
                    {quotaPercent}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      quotaPercent >= 90
                        ? "bg-red-500"
                        : quotaPercent >= 70
                          ? "bg-amber-500"
                          : "bg-slate-900"
                    )}
                    style={{ width: `${quotaPercent}%` }}
                  />
                </div>
                <p className="font-mono text-[10px] text-slate-500">
                  {tokensUsed.toLocaleString("vi-VN")} /{" "}
                  {tokenQuota.toLocaleString("vi-VN")}
                </p>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
