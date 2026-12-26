"use client";

import Link from "next/link";
import {
  ArrowLeftRight,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { ROLE_META } from "@livingdocs/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { useWorkspace } from "@/providers/workspace-provider";
import { Breadcrumbs } from "./breadcrumbs";
import { NotificationBell } from "./notification-bell";

function getInitials(name: string | undefined): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

interface TopbarProps {
  sidebarCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobileDrawer: () => void;
}

export function Topbar({
  sidebarCollapsed,
  onToggleCollapse,
  onOpenMobileDrawer,
}: TopbarProps) {
  const { user, logout } = useAuth();
  const { currentRole } = useWorkspace();
  const roleMeta = currentRole ? ROLE_META[currentRole] : null;

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-xs sm:px-5">
      {/* Left: Sidebar toggles + Breadcrumbs */}
      <div className="flex min-w-0 items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Mở thanh điều hướng"
          onClick={onOpenMobileDrawer}
          className="size-9 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
        >
          <Menu className="size-5" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={
            sidebarCollapsed
              ? "Mở rộng thanh điều hướng"
              : "Thu gọn thanh điều hướng"
          }
          onClick={onToggleCollapse}
          className="hidden size-9 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="size-4" />
          ) : (
            <PanelLeftClose className="size-4" />
          )}
        </Button>

        <div className="hidden h-5 w-px bg-slate-200 sm:block" />

        <Breadcrumbs />
      </div>

      {/* Right: Notification Bell + User Menu */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <NotificationBell />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Mở menu tài khoản"
              className="flex items-center gap-2 rounded-lg p-1 pr-2 text-left transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              <Avatar className="size-8 border border-slate-200">
                {user?.avatarUrl ? (
                  <AvatarImage src={user.avatarUrl} alt={user.fullName} />
                ) : null}
                <AvatarFallback className="bg-slate-900 text-xs font-semibold text-white">
                  {getInitials(user?.fullName)}
                </AvatarFallback>
              </Avatar>

              <div className="hidden min-w-0 md:block">
                <p className="max-w-[140px] truncate text-xs font-semibold leading-tight text-slate-900">
                  {user?.fullName ?? "Người dùng"}
                </p>
                <p className="max-w-[140px] truncate text-[11px] leading-tight text-slate-500">
                  {roleMeta ? roleMeta.label : (user?.email ?? "")}
                </p>
              </div>
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" sideOffset={8} className="w-60 p-1.5">
            <DropdownMenuLabel className="space-y-1.5 px-2 py-2 font-normal">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {user?.fullName ?? "Người dùng"}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {user?.email ?? ""}
                </p>
              </div>
              {roleMeta ? (
                <span
                  className={cn(
                    "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                    roleMeta.badgeClass
                  )}
                >
                  {roleMeta.label}
                </span>
              ) : null}
            </DropdownMenuLabel>

            <DropdownMenuSeparator />

            <DropdownMenuItem asChild className="cursor-pointer px-2 py-2">
              <Link href="/workspaces">
                <ArrowLeftRight className="size-4 text-slate-500" />
                <span className="text-xs font-medium">Chuyển Workspace</span>
              </Link>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              variant="destructive"
              onSelect={logout}
              className="cursor-pointer px-2 py-2"
            >
              <LogOut className="size-4" />
              <span className="text-xs font-medium">Đăng xuất</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
