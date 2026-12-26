"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ROLE_META } from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
import { RoleGate } from "@/components/auth/role-gate";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  findNavItemBySegment,
  getWorkspaceHref,
  type WorkspaceNavSegment,
} from "@/config/navigation";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/providers/workspace-provider";

interface ModulePlaceholderPageProps {
  segment: WorkspaceNavSegment;
  plannedTicket?: string;
}

export function ModulePlaceholderPage({
  segment,
  plannedTicket,
}: ModulePlaceholderPageProps) {
  const { wsId, workspace } = useWorkspace();
  const item = findNavItemBySegment(segment);
  const Icon = item.icon;

  return (
    <RoleGate allowedRoles={item.allowedRoles} resourceLabel={item.label}>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-xs">
              <Icon className="size-5" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {item.label}
              </h1>
              <p className="mt-1 text-sm text-slate-600">{item.description}</p>
            </div>
          </div>

          <Button asChild variant="outline" size="sm" className="self-start">
            <Link href={getWorkspaceHref(wsId, "dashboard")}>
              <ArrowLeft className="mr-1.5 size-4" />
              Về Bảng điều khiển
            </Link>
          </Button>
        </div>

        <Card className="border-slate-200 bg-white">
          <CardHeader>
            <CardTitle className="text-base text-slate-900">
              Phạm vi phân quyền RBAC &amp; Điều hướng
            </CardTitle>
            <CardDescription>
              Route{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
                /w/{workspace?.slug ?? wsId}/{item.segment}
              </code>{" "}
              đã được bảo vệ bằng RoleGate và đồng bộ với Sidebar &amp;
              Breadcrumb.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500">
                Các vai trò được phép truy cập phân hệ này
              </p>
              <div className="flex flex-wrap gap-1.5">
                {item.allowedRoles.map((role) => {
                  const meta = ROLE_META[role];
                  return (
                    <span
                      key={role}
                      className={cn(
                        "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium",
                        meta.badgeClass
                      )}
                    >
                      {meta.label}
                    </span>
                  );
                })}
              </div>
            </div>

            <FormBanner variant="info" title="Trang đích cho LD-115">
              Giao diện nghiệp vụ chi tiết của phân hệ{" "}
              <span className="font-medium">{item.label}</span> sẽ được triển
              khai ở các ticket tiếp theo
              {plannedTicket ? ` (${plannedTicket})` : ""}.
            </FormBanner>
          </CardContent>
        </Card>
      </div>
    </RoleGate>
  );
}
