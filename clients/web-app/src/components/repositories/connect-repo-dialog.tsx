"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Loader2,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  isApiError,
  type ConnectRepoRequest,
  type Repository,
} from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { services } from "@/lib/api-client";
import { resolveGithubAppInstallUrl } from "@/lib/env";
import { saveRepoAutoUpdateConfig } from "@/lib/repo-settings-storage";
import { MERGE_POLICY_META, type MergePolicy } from "@/lib/repo-status";

const connectRepoSchema = z.object({
  installationId: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập GitHub App Installation ID")
    .max(64, "Installation ID quá dài"),
  externalRepoId: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập External Repository ID hoặc org/repo")
    .max(200, "Định danh repository quá dài"),
});

type ConnectRepoFormValues = z.infer<typeof connectRepoSchema>;

interface ConnectRepoDialogProps {
  wsId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connectedRepos: readonly Repository[];
  onConnected?: (repo: Repository) => void;
}

export function ConnectRepoDialog({
  wsId,
  open,
  onOpenChange,
  connectedRepos,
  onConnected,
}: ConnectRepoDialogProps) {
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const [installNotice, setInstallNotice] = useState<string | null>(null);
  const [existingSearch, setExistingSearch] = useState("");
  const [initialAutoUpdate, setInitialAutoUpdate] = useState(true);
  const [initialMergePolicy, setInitialMergePolicy] =
    useState<MergePolicy>("WARN");

  const githubAppInstallUrl = resolveGithubAppInstallUrl();

  const form = useForm<ConnectRepoFormValues>({
    resolver: zodResolver(connectRepoSchema),
    defaultValues: {
      installationId: "",
      externalRepoId: "",
    },
  });

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = form;

  const filteredConnected = useMemo(() => {
    const q = existingSearch.trim().toLowerCase();
    if (!q) {
      return connectedRepos;
    }
    return connectedRepos.filter(
      (repo) =>
        repo.fullName.toLowerCase().includes(q) ||
        repo.defaultBranch.toLowerCase().includes(q)
    );
  }, [connectedRepos, existingSearch]);

  const connectMutation = useMutation({
    mutationFn: async (payload: ConnectRepoRequest) => {
      const response = await services.repos.connectRepo(wsId, payload);
      return response.data;
    },
    onSuccess: async (createdRepo) => {
      saveRepoAutoUpdateConfig(wsId, createdRepo.id, {
        autoUpdateEnabled:
          createdRepo.autoUpdateEnabled ?? initialAutoUpdate,
        mergePolicy: createdRepo.mergePolicy ?? initialMergePolicy,
        moduleRules: [],
        updatedAt: new Date().toISOString(),
      });

      await queryClient.invalidateQueries({ queryKey: ["repos", wsId] });
      toast.success(
        `Đã kết nối repository ${createdRepo.fullName} và kích hoạt đồng bộ`
      );
      reset();
      setServerError(null);
      setInstallNotice(null);
      setExistingSearch("");
      onOpenChange(false);
      onConnected?.(createdRepo);
    },
    onError: (error: unknown) => {
      if (isApiError(error)) {
        if (error.details && error.details.length > 0) {
          for (const detail of error.details) {
            if (
              detail.field === "installationId" ||
              detail.field === "externalRepoId"
            ) {
              setError(detail.field, {
                type: "server",
                message: detail.message || error.message,
              });
            }
          }
        }
        setServerError(error.message);
      } else {
        setServerError("Không thể kết nối repository. Vui lòng thử lại.");
      }
    },
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset();
      setServerError(null);
      setInstallNotice(null);
      setExistingSearch("");
      setInitialAutoUpdate(true);
      setInitialMergePolicy("WARN");
    }
    onOpenChange(nextOpen);
  };

  const handleOpenGithubAppInstall = () => {
    if (githubAppInstallUrl) {
      window.open(githubAppInstallUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setInstallNotice(
      "Chưa cấu hình NEXT_PUBLIC_GITHUB_APP_SLUG trong clients/web-app/.env.local. Bạn có thể cài GitHub App trực tiếp trên GitHub rồi dán Installation ID & External Repo ID vào form bên dưới."
    );
  };

  const onSubmit = (values: ConnectRepoFormValues) => {
    setServerError(null);
    connectMutation.mutate({
      installationId: values.installationId.trim(),
      externalRepoId: values.externalRepoId.trim(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Kết nối GitHub App &amp; Thêm Repository</DialogTitle>
          <DialogDescription>
            Gắn repository từ GitHub App vào Workspace hiện tại để kích hoạt
            đồng bộ AST và phát hiện Drift tự động.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Step 1: GitHub App installation link */}
          <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-900">
                Bước 1 — Cài đặt GitHub App cho tổ chức / tài khoản
              </p>
              <p className="text-xs text-slate-600">
                Cấp quyền đọc mã nguồn và Pull Request cho LivingDocs GitHub
                App.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenGithubAppInstall}
              className="shrink-0 bg-white"
            >
              Mở GitHub App
              <ExternalLink className="ml-1.5 size-3.5" />
            </Button>
          </div>

          {installNotice ? (
            <FormBanner variant="warning" title="Hướng dẫn cấu hình GitHub App">
              {installNotice}
            </FormBanner>
          ) : null}

          {/* Step 2: Connect form matching ConnectRepoRequest */}
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            {serverError ? (
              <FormBanner variant="error" title="Kết nối repository thất bại">
                {serverError}
              </FormBanner>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="repo-installation-id">
                  GitHub Installation ID
                </Label>
                <Input
                  id="repo-installation-id"
                  placeholder="vd: 54218903"
                  className="font-mono text-xs"
                  aria-invalid={Boolean(errors.installationId)}
                  disabled={connectMutation.isPending}
                  {...register("installationId")}
                />
                {errors.installationId ? (
                  <p className="text-xs text-red-600">
                    {errors.installationId.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="repo-external-id">External Repo ID</Label>
                <Input
                  id="repo-external-id"
                  placeholder="vd: 819204112 hoặc org/repo"
                  className="font-mono text-xs"
                  aria-invalid={Boolean(errors.externalRepoId)}
                  disabled={connectMutation.isPending}
                  {...register("externalRepoId")}
                />
                {errors.externalRepoId ? (
                  <p className="text-xs text-red-600">
                    {errors.externalRepoId.message}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Initial Auto-Update & Merge Policy preferences */}
            <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="connect-auto-update"
                    className="text-xs font-semibold text-slate-900"
                  >
                    Bật Auto-Update ngay khi kết nối
                  </Label>
                  <p className="text-xs text-slate-500">
                    Tự động sinh bản nháp cập nhật tài liệu khi phát hiện thay
                    đổi mã nguồn trên PR.
                  </p>
                </div>
                <Switch
                  id="connect-auto-update"
                  checked={initialAutoUpdate}
                  onCheckedChange={setInitialAutoUpdate}
                  disabled={connectMutation.isPending}
                />
              </div>

              <Separator />

              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Chính sách Merge PR mặc định
                  </p>
                  <p className="text-xs text-slate-500">
                    {MERGE_POLICY_META[initialMergePolicy].description}
                  </p>
                </div>
                <Select
                  value={initialMergePolicy}
                  onValueChange={(value) =>
                    setInitialMergePolicy(value as MergePolicy)
                  }
                  disabled={connectMutation.isPending}
                >
                  <SelectTrigger className="w-full sm:w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Không chặn PR (NONE)</SelectItem>
                    <SelectItem value="WARN">Cảnh báo PR (WARN)</SelectItem>
                    <SelectItem value="BLOCK">Chặn merge (BLOCK)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Connected repos quick reference to avoid duplicate connect */}
            {connectedRepos.length > 0 ? (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Đã kết nối trong Workspace ({connectedRepos.length})
                  </p>
                  <div className="relative w-44">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={existingSearch}
                      onChange={(event) =>
                        setExistingSearch(event.target.value)
                      }
                      placeholder="Tìm repo..."
                      className="h-7 bg-white pl-8 text-xs"
                    />
                  </div>
                </div>
                <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                  {filteredConnected.length === 0 ? (
                    <p className="py-1.5 text-center text-xs text-slate-500">
                      Không trùng với repository nào đã kết nối.
                    </p>
                  ) : (
                    filteredConnected.map((repo) => (
                      <div
                        key={repo.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <GitBranch className="size-3.5 shrink-0 text-slate-400" />
                          <span className="truncate font-mono text-slate-800">
                            {repo.fullName}
                          </span>
                        </div>
                        <Badge
                          variant="secondary"
                          className="shrink-0 gap-1 bg-emerald-50 text-[11px] font-medium text-emerald-700"
                        >
                          <CheckCircle2 className="size-3" />
                          Đã kết nối
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}

            <DialogFooter className="pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={connectMutation.isPending}
                onClick={() => handleOpenChange(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={connectMutation.isPending}>
                {connectMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Đang kết nối...
                  </>
                ) : (
                  "Kết nối & Đồng bộ"
                )}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
