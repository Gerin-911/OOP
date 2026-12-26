"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  LogOut,
  Plus,
  RefreshCw,
} from "lucide-react";
import {
  ROLE_META,
  isApiError,
  type Workspace,
} from "@livingdocs/shared";
import { AuthGuard } from "@/components/auth/auth-guard";
import { FormBanner } from "@/components/auth/form-banner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateWorkspaceDialog } from "@/components/workspaces/create-workspace-dialog";
import { services } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

function getInitials(name: string | undefined): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function formatDate(iso: string | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("vi-VN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function WorkspacesContent() {
  const router = useRouter();
  const { user, activeWorkspaceId, setActiveWorkspace, logout } = useAuth();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const workspacesQuery = useQuery({
    queryKey: ["workspaces"],
    queryFn: async () => {
      const response = await services.workspaces.listWorkspaces();
      return response.data;
    },
  });

  const handleSelectWorkspace = (workspace: Workspace) => {
    setActiveWorkspace({
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      planTier: workspace.planTier,
      role: workspace.role,
    });
    router.push(`/w/${encodeURIComponent(workspace.id)}/dashboard`);
  };

  const workspaces = workspacesQuery.data ?? [];
  const errorMessage = workspacesQuery.error
    ? isApiError(workspacesQuery.error)
      ? workspacesQuery.error.message
      : "Không thể tải danh sách Workspace."
    : null;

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
                Chọn Workspace làm việc
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <div className="hidden items-center gap-2.5 sm:flex">
                <Avatar className="size-8 border border-slate-200">
                  {user.avatarUrl ? (
                    <AvatarImage src={user.avatarUrl} alt={user.fullName} />
                  ) : null}
                  <AvatarFallback className="bg-slate-100 text-xs font-medium text-slate-700">
                    {getInitials(user.fullName)}
                  </AvatarFallback>
                </Avatar>
                <div className="text-right">
                  <p className="text-sm font-medium leading-none text-slate-900">
                    {user.fullName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{user.email}</p>
                </div>
              </div>
            ) : null}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={logout}
            >
              <LogOut className="mr-1.5 size-3.5" />
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Workspace của bạn
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Chọn Workspace để tiếp tục vào bảng điều khiển hoặc tạo Workspace
              mới cho đội ngũ của bạn.
            </p>
          </div>

          <Button
            type="button"
            onClick={() => setCreateDialogOpen(true)}
            className="self-start sm:self-auto"
          >
            <Plus className="mr-1.5 size-4" />
            Tạo Workspace mới
          </Button>
        </div>

        {workspacesQuery.isPending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <Card key={item} className="border-slate-200">
                <CardHeader className="space-y-2">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-4 w-3/4" />
                </CardContent>
                <CardFooter>
                  <Skeleton className="h-9 w-full" />
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : errorMessage ? (
          <div className="space-y-4">
            <FormBanner variant="error" title="Tải danh sách Workspace thất bại">
              {errorMessage}
            </FormBanner>
            <Button
              type="button"
              variant="outline"
              onClick={() => void workspacesQuery.refetch()}
            >
              <RefreshCw className="mr-2 size-4" />
              Thử lại
            </Button>
          </div>
        ) : workspaces.length === 0 ? (
          <Card className="border-dashed border-slate-300 bg-white">
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                <Building2 className="size-6" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Bạn chưa tham gia Workspace nào
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-600">
                Tạo Workspace đầu tiên để kết nối GitHub repository, quản lý
                template và kích hoạt phát hiện documentation drift.
              </p>
              <Button
                type="button"
                className="mt-5"
                onClick={() => setCreateDialogOpen(true)}
              >
                <Plus className="mr-1.5 size-4" />
                Tạo Workspace đầu tiên
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workspaces.map((workspace) => {
              const isActive = workspace.id === activeWorkspaceId;
              const roleMeta = workspace.role
                ? ROLE_META[workspace.role]
                : null;
              const createdDate = formatDate(workspace.createdAt);

              return (
                <Card
                  key={workspace.id}
                  className={
                    isActive
                      ? "flex flex-col justify-between border-slate-900 ring-1 ring-slate-900/10"
                      : "flex flex-col justify-between border-slate-200 transition-colors hover:border-slate-300"
                  }
                >
                  <CardHeader className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="line-clamp-1 text-base text-slate-900">
                        {workspace.name}
                      </CardTitle>
                      {isActive ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                          <CheckCircle2 className="size-3" />
                          Đang chọn
                        </span>
                      ) : null}
                    </div>
                    <CardDescription className="font-mono text-xs text-slate-500">
                      /{workspace.slug}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-3 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {roleMeta ? (
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.label}
                        </span>
                      ) : (
                        <Badge variant="secondary">Thành viên</Badge>
                      )}
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {workspace.planTier}
                      </Badge>
                    </div>

                    {typeof workspace.monthlyTokenQuota === "number" ? (
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>AI Token</span>
                        <span className="font-mono text-slate-700">
                          {(workspace.tokensUsed ?? 0).toLocaleString("vi-VN")}{" "}
                          / {workspace.monthlyTokenQuota.toLocaleString("vi-VN")}
                        </span>
                      </div>
                    ) : null}

                    {createdDate ? (
                      <p className="text-[11px] text-slate-400">
                        Tạo ngày {createdDate}
                      </p>
                    ) : null}
                  </CardContent>

                  <CardFooter>
                    <Button
                      type="button"
                      variant={isActive ? "default" : "outline"}
                      className="w-full"
                      onClick={() => handleSelectWorkspace(workspace)}
                    >
                      {isActive ? "Vào Workspace" : "Chuyển sang Workspace này"}
                      <ArrowRight className="ml-1.5 size-4" />
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <CreateWorkspaceDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onCreated={handleSelectWorkspace}
      />
    </div>
  );
}

export default function WorkspacesPage() {
  return (
    <AuthGuard>
      <WorkspacesContent />
    </AuthGuard>
  );
}
