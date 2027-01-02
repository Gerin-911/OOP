"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  FileCode2,
  FolderGit2,
  Info,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { Document, Repository } from "@livingdocs/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  resolveRepoAutoUpdateConfig,
  saveRepoAutoUpdateConfig,
  type RepoAutoUpdateConfig,
} from "@/lib/repo-settings-storage";
import { MERGE_POLICY_META, type MergePolicy } from "@/lib/repo-status";

interface RepoAutoUpdatePanelProps {
  wsId: string;
  repo: Repository;
  docs: readonly Document[];
  canEditPolicy: boolean;
}

export function RepoAutoUpdatePanel({
  wsId,
  repo,
  docs,
  canEditPolicy,
}: RepoAutoUpdatePanelProps) {
  const queryClient = useQueryClient();
  const [configVersion, setConfigVersion] = useState(0);
  const [newModulePath, setNewModulePath] = useState("");
  const [pathError, setPathError] = useState<string | null>(null);

  // Re-evaluate resolved config whenever repo/docs/local edits change
  void configVersion;
  const config = resolveRepoAutoUpdateConfig(wsId, repo, docs);

  const persistConfig = (
    next: RepoAutoUpdateConfig,
    toastMessage: string
  ) => {
    saveRepoAutoUpdateConfig(wsId, repo.id, next);

    // Optimistically reflect repo-level flags in TanStack Query cache
    queryClient.setQueryData<Repository[]>(["repos", wsId], (previous) =>
      previous?.map((item) =>
        item.id === repo.id
          ? {
              ...item,
              autoUpdateEnabled: next.autoUpdateEnabled,
              mergePolicy: next.mergePolicy,
            }
          : item
      )
    );

    setConfigVersion((v) => v + 1);
    toast.success(toastMessage);
  };

  const handleToggleRepoAutoUpdate = (checked: boolean) => {
    if (!canEditPolicy) return;
    persistConfig(
      {
        ...config,
        autoUpdateEnabled: checked,
        updatedAt: new Date().toISOString(),
      },
      checked
        ? `Đã bật Auto-Update cho ${repo.fullName}`
        : `Đã tắt Auto-Update cho ${repo.fullName}`
    );
  };

  const handleChangeMergePolicy = (policy: MergePolicy) => {
    if (!canEditPolicy) return;
    persistConfig(
      {
        ...config,
        mergePolicy: policy,
        updatedAt: new Date().toISOString(),
      },
      `Đã cập nhật chính sách Merge PR: ${MERGE_POLICY_META[policy].label}`
    );
  };

  const handleToggleModuleRule = (pathPattern: string, checked: boolean) => {
    if (!canEditPolicy) return;
    const nextRules = config.moduleRules.map((rule) =>
      rule.pathPattern === pathPattern
        ? { ...rule, autoUpdateEnabled: checked }
        : rule
    );
    persistConfig(
      {
        ...config,
        moduleRules: nextRules,
        updatedAt: new Date().toISOString(),
      },
      `${checked ? "Đã bật" : "Đã tắt"} Auto-Update cho module ${pathPattern}`
    );
  };

  const handleAddModuleRule = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canEditPolicy) return;

    const clean = newModulePath.trim().replace(/^\/+/, "");
    if (clean.length < 2) {
      setPathError("Nhập đường dẫn module hợp lệ (vd: services/auth/*)");
      return;
    }
    if (config.moduleRules.some((rule) => rule.pathPattern === clean)) {
      setPathError("Đường dẫn module này đã tồn tại trong danh sách");
      return;
    }

    setPathError(null);
    setNewModulePath("");
    persistConfig(
      {
        ...config,
        moduleRules: [
          ...config.moduleRules,
          {
            pathPattern: clean,
            autoUpdateEnabled: config.autoUpdateEnabled,
            docCount: 0,
            isCustom: true,
          },
        ],
        updatedAt: new Date().toISOString(),
      },
      `Đã thêm quy tắc Auto-Update cho ${clean}`
    );
  };

  const handleRemoveCustomRule = (pathPattern: string) => {
    if (!canEditPolicy) return;
    persistConfig(
      {
        ...config,
        moduleRules: config.moduleRules.filter(
          (rule) => rule.pathPattern !== pathPattern
        ),
        updatedAt: new Date().toISOString(),
      },
      `Đã xóa quy tắc module ${pathPattern}`
    );
  };

  const policyControl = (
    <Switch
      id={`repo-autoupdate-${repo.id}`}
      data-testid="repo-autoupdate-switch"
      aria-label="Bật/tắt Auto-Update cấp Repository"
      checked={config.autoUpdateEnabled}
      onCheckedChange={handleToggleRepoAutoUpdate}
      disabled={!canEditPolicy}
    />
  );

  return (
    <div className="space-y-4">
      {!canEditPolicy ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p>
            Bạn đang ở chế độ chỉ xem cấu hình. Chỉ vai trò{" "}
            <span className="font-semibold">Tech Lead</span> hoặc{" "}
            <span className="font-semibold">Administrator</span> mới được thay
            đổi chính sách Auto-Update &amp; Merge PR.
          </p>
        </div>
      ) : null}

      {/* Repository-level Auto-Update & Merge Policy */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-slate-900">
            Cấu hình cấp Repository
          </CardTitle>
          <CardDescription className="text-xs text-slate-500">
            Áp dụng mặc định cho toàn bộ nhánh{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">
              {repo.defaultBranch}
            </code>{" "}
            của{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">
              {repo.fullName}
            </code>
            .
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label
                htmlFor={`repo-autoupdate-${repo.id}`}
                className="text-sm font-medium text-slate-900"
              >
                Tự động cập nhật tài liệu (Auto-Update)
              </Label>
              <p className="text-xs text-slate-500">
                Khi PR hoặc commit làm thay đổi cấu trúc code, hệ thống tự sinh
                phiên bản tài liệu mới đưa vào hàng đợi duyệt.
              </p>
            </div>

            {canEditPolicy ? (
              policyControl
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex">{policyControl}</span>
                </TooltipTrigger>
                <TooltipContent>
                  Chỉ Tech Lead hoặc Administrator được thay đổi Auto-Update
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          <Separator />

          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-slate-900">
                Chính sách Merge PR (Merge Policy)
              </p>
              <p className="text-xs text-slate-500">
                {MERGE_POLICY_META[config.mergePolicy].description}
              </p>
            </div>

            <Select
              value={config.mergePolicy}
              onValueChange={(value) =>
                handleChangeMergePolicy(value as MergePolicy)
              }
              disabled={!canEditPolicy}
            >
              <SelectTrigger
                data-testid="repo-merge-policy-select"
                className="w-full sm:w-56"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Không chặn PR (NONE)</SelectItem>
                <SelectItem value="WARN">Cảnh báo trên PR (WARN)</SelectItem>
                <SelectItem value="BLOCK">Chặn merge (BLOCK)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Module-level Auto-Update Rules */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">
                Quy tắc Auto-Update theo Module
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Bật hoặc tắt tự động cập nhật chi tiết cho từng thư mục tài liệu
                / đường dẫn mã nguồn trong repository.
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-[11px]">
              {config.moduleRules.length} module
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {!config.autoUpdateEnabled ? (
            <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <Info className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
              <span>
                Auto-Update cấp Repository đang tắt. Các quy tắc theo Module sẽ
                có hiệu lực trở lại khi bạn bật công tắc cấp Repository.
              </span>
            </div>
          ) : null}

          {config.moduleRules.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center">
              <FolderGit2 className="mx-auto mb-2 size-6 text-slate-300" />
              <p className="text-xs font-medium text-slate-700">
                Chưa phát hiện module tài liệu nào cho repository này
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Bạn có thể thêm quy tắc đường dẫn (vd: <code className="font-mono">services/auth/*</code>)
                bên dưới để cấu hình trước.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {config.moduleRules.map((rule) => (
                <li
                  key={rule.pathPattern}
                  data-testid={`module-rule-${rule.pathPattern}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileCode2 className="size-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-medium text-slate-900">
                        {rule.pathPattern}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {rule.isCustom
                          ? "Quy tắc đường dẫn tùy chỉnh"
                          : `${rule.docCount ?? 0} tài liệu liên kết`}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {rule.isCustom && canEditPolicy ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Xóa quy tắc ${rule.pathPattern}`}
                        onClick={() => handleRemoveCustomRule(rule.pathPattern)}
                        className="size-7 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    ) : null}

                    <Switch
                      aria-label={`Auto-Update module ${rule.pathPattern}`}
                      checked={rule.autoUpdateEnabled}
                      onCheckedChange={(checked) =>
                        handleToggleModuleRule(rule.pathPattern, checked)
                      }
                      disabled={!canEditPolicy}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {canEditPolicy ? (
            <form
              onSubmit={handleAddModuleRule}
              className="space-y-1.5 pt-1"
              noValidate
            >
              <Label
                htmlFor="new-module-path"
                className="text-xs font-medium text-slate-700"
              >
                Thêm quy tắc đường dẫn module
              </Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="new-module-path"
                  value={newModulePath}
                  onChange={(event) => {
                    setNewModulePath(event.target.value);
                    if (pathError) setPathError(null);
                  }}
                  placeholder="vd: services/auth/* hoặc docs/api/*"
                  className="font-mono text-xs"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                >
                  <Plus className="mr-1.5 size-3.5" />
                  Thêm module
                </Button>
              </div>
              {pathError ? (
                <p className="text-xs text-red-600">{pathError}</p>
              ) : null}
            </form>
          ) : null}

          <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <Info className="size-3.5 shrink-0 text-slate-400" />
            Cấu hình khớp DTO <code className="font-mono">Repository.autoUpdateEnabled</code> &amp;{" "}
            <code className="font-mono">mergePolicy</code>; lưu cục bộ theo Workspace và sẵn sàng nối{" "}
            <code className="font-mono">PATCH /workspaces/&#123;wsId&#125;/repos/&#123;repoId&#125;</code>{" "}
            khi OpenAPI bổ sung endpoint cập nhật.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
