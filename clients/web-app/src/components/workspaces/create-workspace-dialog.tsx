"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  isApiError,
  type CreateWorkspaceRequest,
  type Workspace,
} from "@livingdocs/shared";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { services } from "@/lib/api-client";

const SLUG_REGEX = /^[a-z0-9-]{3,100}$/;

const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên Workspace cần ít nhất 2 ký tự")
    .max(100, "Tên Workspace tối đa 100 ký tự"),
  slug: z
    .string()
    .trim()
    .regex(
      SLUG_REGEX,
      "Slug chỉ gồm chữ thường a-z, số 0-9 và dấu gạch ngang (-), dài 3–100 ký tự"
    ),
});

type CreateWorkspaceFormValues = z.infer<typeof createWorkspaceSchema>;

function slugifyName(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (workspace: Workspace) => void;
}

export function CreateWorkspaceDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateWorkspaceDialogProps) {
  const queryClient = useQueryClient();
  const [slugTouched, setSlugTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<CreateWorkspaceFormValues>({
    resolver: zodResolver(createWorkspaceSchema),
    defaultValues: {
      name: "",
      slug: "",
    },
  });

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors },
  } = form;

  const mutation = useMutation({
    mutationFn: async (payload: CreateWorkspaceRequest) => {
      const response = await services.workspaces.createWorkspace(payload);
      return response.data;
    },
    onSuccess: async (workspace) => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      toast.success(`Đã tạo Workspace "${workspace.name}"`);
      reset();
      setSlugTouched(false);
      setServerError(null);
      onOpenChange(false);
      onCreated?.(workspace);
    },
    onError: (error: unknown) => {
      if (isApiError(error)) {
        if (error.details && error.details.length > 0) {
          for (const detail of error.details) {
            if (detail.field === "name" || detail.field === "slug") {
              setError(detail.field, {
                type: "server",
                message: detail.message || error.message,
              });
            }
          }
        }
        setServerError(error.message);
      } else {
        setServerError("Không thể tạo Workspace. Vui lòng thử lại.");
      }
    },
  });

  const handleCloseChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset();
      setSlugTouched(false);
      setServerError(null);
    }
    onOpenChange(nextOpen);
  };

  const nameField = register("name", {
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      if (!slugTouched) {
        setValue("slug", slugifyName(event.target.value), {
          shouldValidate: false,
        });
      }
    },
  });

  const slugField = register("slug", {
    onChange: () => {
      setSlugTouched(true);
    },
  });

  const onSubmit = (values: CreateWorkspaceFormValues) => {
    setServerError(null);
    mutation.mutate({
      name: values.name.trim(),
      slug: values.slug.trim(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleCloseChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tạo Workspace mới</DialogTitle>
          <DialogDescription>
            Mỗi Workspace cô lập dữ liệu tài liệu, repository và thành viên theo
            từng đội ngũ (schema tenant riêng).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? (
            <FormBanner variant="error" title="Không thể tạo Workspace">
              {serverError}
            </FormBanner>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="ws-name">Tên Workspace</Label>
            <Input
              id="ws-name"
              placeholder="Core Engineering"
              aria-invalid={Boolean(errors.name)}
              disabled={mutation.isPending}
              {...nameField}
            />
            {errors.name ? (
              <p className="text-xs text-red-600">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ws-slug">Slug định danh</Label>
            <Input
              id="ws-slug"
              placeholder="core-engineering"
              aria-invalid={Boolean(errors.slug)}
              disabled={mutation.isPending}
              {...slugField}
            />
            <p className="text-xs text-slate-500">
              Chỉ gồm chữ thường, số và dấu gạch ngang (3–100 ký tự).
            </p>
            {errors.slug ? (
              <p className="text-xs text-red-600">{errors.slug.message}</p>
            ) : null}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => handleCloseChange(false)}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Đang tạo...
                </>
              ) : (
                "Tạo & truy cập"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
