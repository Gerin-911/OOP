"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BookOpenCheck,
  CheckCircle2,
  Loader2,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { ROLE_META, isApiError } from "@livingdocs/shared";
import { AuthGuard } from "@/components/auth/auth-guard";
import { FormBanner } from "@/components/auth/form-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { services } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

function WorkspaceDashboardContent() {
  const params = useParams<{ wsId: string }>();
  const wsId = typeof params?.wsId === "string" ? params.wsId : "";
  const {
    user,
    activeWorkspace,
    setActiveWorkspace,
    clearActiveWorkspace,
    logout,
  } = useAuth();

  // Keep active workspace ID synchronized with the route segment immediately
  useEffect(() => {
    if (!wsId) {
      return;
    }
    if (activeWorkspace?.id !== wsId) {
      setActiveWorkspace({ id: wsId });
    }
  }, [activeWorkspace?.id, setActiveWorkspace, wsId]);

  const workspaceQuery = useQuery({
    queryKey: ["workspace", wsId],
    enabled: Boolean(wsId),
    queryFn: async () => {
      const response = await services.workspaces.getWorkspace(wsId);
      return response.data;
    },
  });

  const workspace = workspaceQuery.data;

  useEffect(() => {
    if (!workspace) {
      return;
    }
    if (
      activeWorkspace?.id !== workspace.id ||
      activeWorkspace?.name !== workspace.name ||
      activeWorkspace?.role !== workspace.role
    ) {
      setActiveWorkspace({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        planTier: workspace.planTier,
        role: workspace.role,
      });
    }
  }, [
    activeWorkspace?.id,
    activeWorkspace?.name,
    activeWorkspace?.role,
    setActiveWorkspace,
    workspace,
  ]);

  const effectiveRole = workspace?.role ?? activeWorkspace?.role;
  const roleMeta = effectiveRole ? ROLE_META[effectiveRole] : null;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <BookOpenCheck className="size-4" />
            </div>
            <div>
              <p className="text-sm font-semibold leading-none text-slate-900">
                LivingDocs
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {workspace?.name ?? activeWorkspace?.name ?? "Workspace Dashboard"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/workspaces">
                <ArrowLeftRight className="mr-1.5 size-3.5" />
                Chuyển Workspace
              </Link>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={logout}>
              <LogOut className="mr-1.5 size-3.5" />
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        {workspaceQuery.isPending ? (
          <Card className="border-slate-200">
            <CardContent className="flex flex-col items-center justify-center gap-3 py-14">
              <Loader2 className="size-6 animate-spin text-slate-600" />
              <p className="text-sm text-slate-600">
                Đang xác minh quyền truy cập Workspace...
              </p>
            </CardContent>
          </Card>
        ) : workspaceQuery.error ? (
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Không thể truy cập Workspace</CardTitle>
              <CardDescription>
                Workspace không tồn tại hoặc tài khoản của bạn không có quyền
                truy cập.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormBanner variant="error">
                {isApiError(workspaceQuery.error)
                  ? workspaceQuery.error.message
                  : "Lỗi khi tải thông tin Workspace."}
              </FormBanner>
              <div className="flex flex-wrap gap-2">
                <Button
                  asChild
                  onClick={() => {
                    clearActiveWorkspace();
                  }}
                >
                  <Link href="/workspaces">Quay lại chọn Workspace</Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void workspaceQuery.refetch()}
                >
                  <RefreshCw className="mr-1.5 size-4" />
                  Thử lại
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : workspace ? (
          <Card className="border-slate-200 bg-white">
            <CardHeader className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="size-3.5" />
                  Đã kích hoạt phiên Workspace
                </span>
                <div className="flex items-center gap-2">
                  {roleMeta ? (
                    <span
                      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${roleMeta.badgeClass}`}
                    >
                      {roleMeta.label}
                    </span>
                  ) : null}
                  <Badge variant="outline" className="font-mono text-xs">
                    {workspace.planTier}
                  </Badge>
                </div>
              </div>

              <CardTitle className="text-2xl text-slate-900">
                {workspace.name}
              </CardTitle>
              <CardDescription>
                Tenant đang hoạt động đã được lưu vào phiên làm việc của bạn.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Workspace ID
                  </p>
                  <p className="mt-0.5 break-all font-mono text-xs text-slate-800">
                    {workspace.id}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Slug</p>
                  <p className="mt-0.5 font-mono text-xs text-slate-800">
                    /{workspace.slug}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Tài khoản đăng nhập
                  </p>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {user?.fullName ?? "—"}
                  </p>
                  <p className="text-xs text-slate-500">{user?.email ?? ""}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Vai trò trong Workspace
                  </p>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {roleMeta ? roleMeta.label : "Thành viên"}
                  </p>
                  {roleMeta ? (
                    <p className="text-xs text-slate-500">
                      {roleMeta.description}
                    </p>
                  ) : null}
                </div>
              </div>

              <Separator />

              <FormBanner variant="info" title="Phạm vi ticket LD-114">
                Đây là trang Dashboard đích xác nhận luồng Đăng nhập &amp; Chọn
                Workspace. App Shell, Sidebar phân quyền 5 vai trò và các màn
                hình nghiệp vụ sẽ được xây dựng ở ticket tiếp theo (LD-115).
              </FormBanner>

              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <Link href="/workspaces">
                    <ArrowLeftRight className="mr-1.5 size-4" />
                    Chuyển Workspace
                  </Link>
                </Button>
                <Button type="button" variant="destructive" onClick={logout}>
                  <LogOut className="mr-1.5 size-4" />
                  Đăng xuất
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </main>
    </div>
  );
}

export default function WorkspaceDashboardPage() {
  return (
    <AuthGuard>
      <WorkspaceDashboardContent />
    </AuthGuard>
  );
}
