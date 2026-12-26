"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowLeftRight, ShieldAlert } from "lucide-react";
import { ROLE_META, hasRequiredRole, type Role } from "@livingdocs/shared";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getWorkspaceHref } from "@/config/navigation";
import { useWorkspace } from "@/providers/workspace-provider";

interface RoleGateProps {
  allowedRoles: readonly Role[];
  resourceLabel?: string;
  children: ReactNode;
}

export function RoleGate({
  allowedRoles,
  resourceLabel,
  children,
}: RoleGateProps) {
  const { wsId, currentRole, isLoading } = useWorkspace();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    );
  }

  if (!hasRequiredRole(currentRole, allowedRoles)) {
    const currentRoleMeta = currentRole ? ROLE_META[currentRole] : null;

    return (
      <div className="mx-auto flex max-w-xl flex-col items-center justify-center py-10">
        <Card className="w-full border-slate-200 bg-white">
          <CardHeader className="justify-items-center text-center">
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-1 ring-rose-200">
              <ShieldAlert className="size-6" />
            </div>
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-rose-600">
              403 Forbidden
            </span>
            <CardTitle className="mt-1 text-xl text-slate-900">
              Không có quyền truy cập
            </CardTitle>
            <CardDescription className="max-w-md text-sm text-slate-600">
              {resourceLabel
                ? `Vai trò hiện tại của bạn không được phép truy cập mục "${resourceLabel}".`
                : "Vai trò hiện tại của bạn trong Workspace này không đủ quyền để mở trang này."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-500">
                  Vai trò hiện tại của bạn
                </span>
                {currentRoleMeta ? (
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 font-medium ${currentRoleMeta.badgeClass}`}
                  >
                    {currentRoleMeta.label}
                  </span>
                ) : (
                  <span className="font-medium text-slate-700">
                    Chưa xác định
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1.5 border-t border-slate-200 pt-3">
                <span className="font-medium text-slate-500">
                  Vai trò được phép truy cập
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {allowedRoles.map((role) => {
                    const meta = ROLE_META[role];
                    return (
                      <span
                        key={role}
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link href={getWorkspaceHref(wsId, "dashboard")}>
                  <ArrowLeft className="mr-1.5 size-4" />
                  Quay về Bảng điều khiển
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/workspaces">
                  <ArrowLeftRight className="mr-1.5 size-4" />
                  Chuyển Workspace
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
