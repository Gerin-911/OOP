"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { isApiError } from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { useWorkspace } from "@/providers/workspace-provider";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

const SIDEBAR_COLLAPSED_STORAGE_KEY = "ld_sidebar_collapsed";
const SIDEBAR_COLLAPSED_EVENT = "livingdocs:sidebar-collapsed-changed";

function subscribeSidebarCollapsed(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_COLLAPSED_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener(SIDEBAR_COLLAPSED_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SIDEBAR_COLLAPSED_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getSidebarCollapsedServerSnapshot(): boolean {
  return false;
}

function WorkspaceLoadingShell() {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-4 lg:block">
        <Skeleton className="h-9 w-full rounded-lg" />
        <div className="mt-6 space-y-2.5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
      </aside>
      <div className="flex flex-1 flex-col">
        <div className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-5">
          <Skeleton className="h-5 w-48" />
          <div className="flex items-center gap-2">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="size-8 rounded-full" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-6xl space-y-4 p-6">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full rounded-xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { clearActiveWorkspace } = useAuth();
  const { workspace, isLoading, error, refetchWorkspace } = useWorkspace();

  const collapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    getSidebarCollapsedSnapshot,
    getSidebarCollapsedServerSnapshot
  );

  // Store the pathname on which the mobile drawer was opened so navigation auto-closes it
  const [mobileOpenPathname, setMobileOpenPathname] = useState<string | null>(
    null
  );
  const mobileOpen = mobileOpenPathname === pathname;

  const handleToggleCollapse = () => {
    const next = !collapsed;
    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_STORAGE_KEY,
        next ? "1" : "0"
      );
      window.dispatchEvent(new CustomEvent(SIDEBAR_COLLAPSED_EVENT));
    } catch {
      // Ignore storage access issues
    }
  };

  if (isLoading && !workspace) {
    return <WorkspaceLoadingShell />;
  }

  if (error && !workspace) {
    const errorMessage = isApiError(error)
      ? error.message
      : "Không thể tải thông tin Workspace.";

    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
        <Card className="w-full max-w-lg border-slate-200 bg-white">
          <CardHeader>
            <CardTitle>Không thể truy cập Workspace</CardTitle>
            <CardDescription>
              Workspace không tồn tại hoặc tài khoản của bạn không có quyền truy
              cập.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormBanner variant="error">{errorMessage}</FormBanner>
            <div className="flex flex-wrap gap-2">
              <Button asChild onClick={() => clearActiveWorkspace()}>
                <Link href="/workspaces">Quay lại chọn Workspace</Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void refetchWorkspace()}
              >
                <RefreshCw className="mr-1.5 size-4" />
                Thử lại
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar (>= 1024px) */}
      <aside
        data-testid="desktop-sidebar"
        data-collapsed={collapsed ? "true" : "false"}
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r border-slate-200 bg-white transition-[width] duration-200 ease-in-out lg:block",
          collapsed ? "w-[72px]" : "w-64"
        )}
      >
        <Sidebar collapsed={collapsed} />
      </aside>

      {/* Tablet & Mobile Drawer (< 1024px) */}
      <Sheet
        open={mobileOpen}
        onOpenChange={(nextOpen) =>
          setMobileOpenPathname(nextOpen ? pathname : null)
        }
      >
        <SheetContent
          side="left"
          showCloseButton={true}
          className="w-72 max-w-[85vw] p-0"
        >
          <SheetTitle className="sr-only">Thanh điều hướng Workspace</SheetTitle>
          <SheetDescription className="sr-only">
            Chọn Workspace hoặc phân hệ nghiệp vụ của LivingDocs
          </SheetDescription>
          <Sidebar
            collapsed={false}
            inDrawer={true}
            onNavigate={() => setMobileOpenPathname(null)}
          />
        </SheetContent>
      </Sheet>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          sidebarCollapsed={collapsed}
          onToggleCollapse={handleToggleCollapse}
          onOpenMobileDrawer={() => setMobileOpenPathname(pathname)}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
