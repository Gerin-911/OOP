"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { ROLES, ROLE_META } from "@livingdocs/shared";
import { RoleGate } from "@/components/auth/role-gate";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getNavigationForRole,
  getWorkspaceHref,
} from "@/config/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { useWorkspace } from "@/providers/workspace-provider";

export default function WorkspaceDashboardPage() {
  const { user } = useAuth();
  const { wsId, workspace, currentRole } = useWorkspace();

  const roleMeta = currentRole ? ROLE_META[currentRole] : null;
  const accessibleGroups = getNavigationForRole(currentRole);
  const shortcutItems = accessibleGroups
    .flatMap((group) => group.items)
    .filter((item) => item.segment !== "dashboard");

  return (
    <RoleGate allowedRoles={ROLES} resourceLabel="Bảng điều khiển">
      <div className="space-y-6">
        {/* Welcome & Workspace Summary */}
        <Card className="border-slate-200 bg-white">
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="size-3.5" />
                Workspace đang hoạt động
              </span>
              <div className="flex items-center gap-2">
                {roleMeta ? (
                  <span
                    className={cn(
                      "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium",
                      roleMeta.badgeClass
                    )}
                  >
                    {roleMeta.label}
                  </span>
                ) : null}
                {workspace?.planTier ? (
                  <Badge variant="outline" className="font-mono text-xs">
                    {workspace.planTier}
                  </Badge>
                ) : null}
              </div>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {workspace?.name ?? "Workspace"}
            </h1>
            <CardDescription>
              Xin chào {user?.fullName ?? "bạn"} — toàn bộ điều hướng và quyền
              truy cập trong Workspace này đang áp dụng theo vai trò{" "}
              <span className="font-medium text-slate-800">
                {roleMeta?.label ?? "Thành viên"}
              </span>
              .
            </CardDescription>
          </CardHeader>

          <CardContent>
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Workspace Slug
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-800">
                  /{workspace?.slug ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Workspace ID
                </p>
                <p className="mt-0.5 truncate font-mono text-xs text-slate-800">
                  {workspace?.id ?? wsId}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Phạm vi quyền hạn
                </p>
                <p className="mt-0.5 text-xs text-slate-700">
                  {roleMeta?.description ?? "Truy cập Workspace"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Role-aware Quick Shortcuts */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Phân hệ khả dụng cho vai trò của bạn ({shortcutItems.length})
            </h2>
            <p className="text-xs text-slate-500">
              Danh sách lối tắt tự động lọc theo ma trận RBAC của vai trò hiện
              tại.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shortcutItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  href={getWorkspaceHref(wsId, item.segment)}
                  className="group block focus-visible:outline-none"
                >
                  <Card className="flex h-full flex-col justify-between border-slate-200 bg-white transition-all group-hover:border-slate-300 group-hover:shadow-xs group-focus-visible:ring-2 group-focus-visible:ring-slate-400">
                    <CardHeader className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition-colors group-hover:bg-slate-900 group-hover:text-white">
                          <Icon className="size-4" />
                        </div>
                        <ArrowRight className="size-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700" />
                      </div>
                      <CardTitle className="text-sm font-semibold text-slate-900">
                        {item.label}
                      </CardTitle>
                      <CardDescription className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {item.description}
                      </CardDescription>
                    </CardHeader>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </RoleGate>
  );
}
