"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Unplug } from "lucide-react";
import { toast } from "sonner";
import { isApiError, type Repository } from "@livingdocs/shared";
import { FormBanner } from "@/components/auth/form-banner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { services } from "@/lib/api-client";
import { removeRepoAutoUpdateConfig } from "@/lib/repo-settings-storage";

interface DisconnectRepoDialogProps {
  wsId: string;
  repo: Repository | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDisconnected?: (repoId: string) => void;
}

export function DisconnectRepoDialog({
  wsId,
  repo,
  open,
  onOpenChange,
  onDisconnected,
}: DisconnectRepoDialogProps) {
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const disconnectMutation = useMutation({
    mutationFn: async (repoId: string) => {
      await services.repos.disconnectRepo(wsId, repoId);
      return repoId;
    },
    onSuccess: async (repoId) => {
      removeRepoAutoUpdateConfig(wsId, repoId);
      await queryClient.invalidateQueries({ queryKey: ["repos", wsId] });
      toast.success(
        `Đã ngắt kết nối repository ${repo?.fullName ?? ""}`.trim()
      );
      setErrorMessage(null);
      onOpenChange(false);
      onDisconnected?.(repoId);
    },
    onError: (error: unknown) => {
      setErrorMessage(
        isApiError(error)
          ? error.message
          : "Không thể ngắt kết nối repository. Vui lòng thử lại."
      );
    },
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setErrorMessage(null);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Unplug className="size-4 text-red-600" />
            Ngắt kết nối Repository
          </DialogTitle>
          <DialogDescription>
            Hệ thống sẽ ngừng lắng nghe webhook PR/Commit từ{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-900">
              {repo?.fullName}
            </code>
            . Tài liệu đã xuất bản trong Workspace vẫn được giữ lại.
          </DialogDescription>
        </DialogHeader>

        {errorMessage ? (
          <FormBanner variant="error" title="Thao tác thất bại">
            {errorMessage}
          </FormBanner>
        ) : null}

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={disconnectMutation.isPending}
            onClick={() => handleOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={disconnectMutation.isPending || !repo}
            onClick={() => {
              if (repo) {
                setErrorMessage(null);
                disconnectMutation.mutate(repo.id);
              }
            }}
          >
            {disconnectMutation.isPending ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Đang ngắt kết nối...
              </>
            ) : (
              "Xác nhận ngắt kết nối"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
