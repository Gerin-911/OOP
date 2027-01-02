"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  CheckCircle2,
  FileCode2,
  FilePlus2,
  FolderTree,
  GitBranch,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  isApiError,
  type GenerateDocRequest,
  type JobAccepted,
  type Repository,
  type Template,
  type TemplateDocType,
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
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { services } from "@/lib/api-client";
import { TEMPLATE_DOC_TYPE_META } from "@/lib/doc-helpers";
import { cn } from "@/lib/utils";

export interface AutoDocPrefill {
  id: string;
  repositoryId?: string;
  scope?: GenerateDocRequest["scope"];
  path?: string;
  suggestedDocType?: TemplateDocType;
  label?: string;
}

interface AiAutoDocDialogProps {
  wsId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  repos: readonly Repository[];
  prefill?: AutoDocPrefill | null;
  onJobAccepted?: (job: JobAccepted, payload: GenerateDocRequest) => void;
}

const generateSchema = z.object({
  repositoryId: z.string().min(1, "Vui lòng chọn Repository nguồn"),
  templateId: z.string().min(1, "Vui lòng chọn Template tài liệu"),
  scope: z.enum(["FILE", "MODULE", "REPOSITORY"]),
  path: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập đường dẫn file, module hoặc '/' cho toàn repo"),
});

type GenerateFormValues = z.infer<typeof generateSchema>;

const manualCreateSchema = z.object({
  repositoryId: z.string().min(1, "Vui lòng chọn Repository"),
  templateId: z.string().min(1, "Vui lòng chọn Template tài liệu"),
  title: z
    .string()
    .trim()
    .min(3, "Tiêu đề cần tối thiểu 3 ký tự")
    .max(160, "Tiêu đề tối đa 160 ký tự"),
  filePath: z
    .string()
    .trim()
    .min(3, "Vui lòng nhập đường dẫn lưu tệp tài liệu (vd: docs/api/user.md)")
    .refine(
      (val) => !val.startsWith("/") && !val.includes(".."),
      "Đường dẫn phải là đường dẫn tương đối an toàn trong repository"
    ),
});

type ManualCreateFormValues = z.infer<typeof manualCreateSchema>;

const SCOPE_OPTIONS: Array<{
  value: GenerateDocRequest["scope"];
  label: string;
  hint: string;
  Icon: typeof FileCode2;
}> = [
  {
    value: "FILE",
    label: "1 File nguồn",
    hint: "Phân tích AST chi tiết một tệp mã nguồn cụ thể",
    Icon: FileCode2,
  },
  {
    value: "MODULE",
    label: "1 Module / Thư mục",
    hint: "Tổng hợp tài liệu cho cả thư mục dịch vụ hoặc package",
    Icon: FolderTree,
  },
  {
    value: "REPOSITORY",
    label: "Toàn Repository",
    hint: "Sinh README tổng quan hoặc tài liệu cấp hệ thống (path: /)",
    Icon: GitBranch,
  },
];

function buildInitialMarkdownFromTemplate(
  title: string,
  template: Template | undefined
): string {
  const lines: string[] = [`# ${title}`, ""];
  if (template?.sections?.length) {
    for (const section of template.sections) {
      lines.push(`## ${section.heading}`, "");
      lines.push(
        section.placeholder?.trim()
          ? section.placeholder.trim()
          : `_Nội dung mục ${section.heading}..._`
      );
      lines.push("");
    }
  } else {
    lines.push("## Tổng quan", "", "_Mô tả ngắn gọn mục đích của tài liệu._", "");
  }
  return lines.join("\n");
}

function pickDefaultTemplateId(
  templates: readonly Template[],
  suggestedDocType?: TemplateDocType
): string {
  if (templates.length === 0) {
    return "";
  }
  if (suggestedDocType) {
    const exactDefault = templates.find(
      (tpl) => tpl.docType === suggestedDocType && tpl.isDefault
    );
    if (exactDefault) return exactDefault.id;
    const exactAny = templates.find((tpl) => tpl.docType === suggestedDocType);
    if (exactAny) return exactAny.id;
  }
  const anyDefault = templates.find((tpl) => tpl.isDefault);
  return anyDefault?.id ?? templates[0]?.id ?? "";
}

interface InnerDialogFormsProps {
  wsId: string;
  repos: readonly Repository[];
  templates: readonly Template[];
  templatesLoading: boolean;
  templatesError: unknown;
  onRetryTemplates: () => void;
  prefill?: AutoDocPrefill | null;
  onClose: () => void;
  onJobAccepted?: (job: JobAccepted, payload: GenerateDocRequest) => void;
}

function InnerAutoDocForms({
  wsId,
  repos,
  templates,
  templatesLoading,
  templatesError,
  onRetryTemplates,
  prefill,
  onClose,
  onJobAccepted,
}: InnerDialogFormsProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"ai" | "manual">("ai");
  const [acceptedJob, setAcceptedJob] = useState<{
    job: JobAccepted;
    payload: GenerateDocRequest;
  } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);

  const defaultRepoId = prefill?.repositoryId ?? repos[0]?.id ?? "";
  const defaultTemplateId = useMemo(
    () => pickDefaultTemplateId(templates, prefill?.suggestedDocType),
    [prefill?.suggestedDocType, templates]
  );

  const aiForm = useForm<GenerateFormValues>({
    resolver: zodResolver(generateSchema),
    defaultValues: {
      repositoryId: defaultRepoId,
      templateId: defaultTemplateId,
      scope: prefill?.scope ?? "FILE",
      path: prefill?.path ?? (prefill?.scope === "REPOSITORY" ? "/" : ""),
    },
  });

  const manualForm = useForm<ManualCreateFormValues>({
    resolver: zodResolver(manualCreateSchema),
    defaultValues: {
      repositoryId: defaultRepoId,
      templateId: defaultTemplateId,
      title: prefill?.label ? prefill.label : "",
      filePath:
        prefill?.suggestedDocType === "README"
          ? "README.md"
          : "docs/api/new-document.md",
    },
  });

  const watchedAiRepoId = useWatch({
    control: aiForm.control,
    name: "repositoryId",
  });
  const watchedAiTemplateId = useWatch({
    control: aiForm.control,
    name: "templateId",
  });
  const watchedAiScope = useWatch({
    control: aiForm.control,
    name: "scope",
  });

  const watchedManualRepoId = useWatch({
    control: manualForm.control,
    name: "repositoryId",
  });
  const watchedManualTemplateId = useWatch({
    control: manualForm.control,
    name: "templateId",
  });

  // Ensure a valid templateId is selected once templates finish loading
  const effectiveAiTemplateId = watchedAiTemplateId || defaultTemplateId;
  const effectiveManualTemplateId =
    watchedManualTemplateId || defaultTemplateId;

  const generateMutation = useMutation({
    mutationFn: async (payload: GenerateDocRequest) => {
      const response = await services.docs.generateDocs(wsId, payload);
      return { job: response.data, payload };
    },
    onSuccess: async ({ job, payload }) => {
      setAiError(null);
      setAcceptedJob({ job, payload });
      toast.success(
        job.message
          ? job.message
          : `AI đang sinh tài liệu (Job ${job.jobId.slice(0, 8)}). Bản nháp sẽ tự xuất hiện khi hoàn tất.`
      );
      onJobAccepted?.(job, payload);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["docs", wsId] }),
        queryClient.invalidateQueries({
          queryKey: ["workspace-docs-summary", wsId],
        }),
      ]);
    },
    onError: (error: unknown) => {
      if (isApiError(error)) {
        setAiError(error.message);
        if (error.details?.length) {
          for (const detail of error.details) {
            if (
              detail.field === "repositoryId" ||
              detail.field === "templateId" ||
              detail.field === "scope" ||
              detail.field === "path"
            ) {
              aiForm.setError(detail.field, {
                message: detail.message ?? error.message,
              });
            }
          }
        }
        return;
      }
      setAiError("Không thể gửi yêu cầu sinh tài liệu tới AI Engine.");
    },
  });

  const createManualMutation = useMutation({
    mutationFn: async (values: ManualCreateFormValues) => {
      const chosenTemplate = templates.find((t) => t.id === values.templateId);
      const response = await services.docs.createDoc(wsId, {
        repositoryId: values.repositoryId,
        templateId: values.templateId,
        title: values.title,
        filePath: values.filePath,
        content: buildInitialMarkdownFromTemplate(values.title, chosenTemplate),
      });
      return response.data;
    },
    onSuccess: async (createdDoc) => {
      setManualError(null);
      toast.success(`Đã tạo bản nháp "${createdDoc.title}"`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["docs", wsId] }),
        queryClient.invalidateQueries({
          queryKey: ["workspace-docs-summary", wsId],
        }),
      ]);
      onClose();
      router.push(
        `/w/${encodeURIComponent(wsId)}/docs/${encodeURIComponent(createdDoc.id)}`
      );
    },
    onError: (error: unknown) => {
      if (isApiError(error)) {
        setManualError(error.message);
        if (error.details?.length) {
          for (const detail of error.details) {
            if (
              detail.field === "repositoryId" ||
              detail.field === "templateId" ||
              detail.field === "title" ||
              detail.field === "filePath"
            ) {
              manualForm.setError(detail.field, {
                message: detail.message ?? error.message,
              });
            }
          }
        }
        return;
      }
      setManualError("Không thể tạo bản nháp tài liệu.");
    },
  });

  const handleAiSubmit = aiForm.handleSubmit((values) => {
    setAiError(null);
    const resolvedTemplateId = values.templateId || defaultTemplateId;
    if (!resolvedTemplateId) {
      aiForm.setError("templateId", {
        message: "Vui lòng chọn Template tài liệu",
      });
      return;
    }
    generateMutation.mutate({
      repositoryId: values.repositoryId,
      templateId: resolvedTemplateId,
      scope: values.scope,
      path: values.path.trim(),
    });
  });

  const handleManualSubmit = manualForm.handleSubmit((values) => {
    setManualError(null);
    const resolvedTemplateId = values.templateId || defaultTemplateId;
    if (!resolvedTemplateId) {
      manualForm.setError("templateId", {
        message: "Vui lòng chọn Template tài liệu",
      });
      return;
    }
    createManualMutation.mutate({
      ...values,
      templateId: resolvedTemplateId,
    });
  });

  const renderTemplatePicker = (
    selectedId: string,
    onSelect: (id: string) => void,
    errorMessage?: string
  ) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium text-slate-700">
          Template tài liệu <span className="text-red-500">*</span>
        </Label>
        <span className="text-[11px] text-slate-400">
          {templates.length} mẫu khả dụng
        </span>
      </div>

      {templatesLoading ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
      ) : templatesError ? (
        <div className="space-y-2">
          <FormBanner variant="error">
            {isApiError(templatesError)
              ? templatesError.message
              : "Không thể tải danh sách Template."}
          </FormBanner>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetryTemplates}
          >
            Thử tải lại Template
          </Button>
        </div>
      ) : templates.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
          Workspace chưa có Template nào. Tech Lead hoặc Admin cần tạo ít nhất
          một Template trước khi sinh tài liệu.
        </div>
      ) : (
        <div
          role="radiogroup"
          aria-label="Chọn Template tài liệu"
          className="grid max-h-52 gap-2 overflow-y-auto pr-1 sm:grid-cols-2"
        >
          {templates.map((tpl) => {
            const typeMeta = TEMPLATE_DOC_TYPE_META[tpl.docType];
            const isSelected = selectedId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`template-option-${tpl.id}`}
                onClick={() => onSelect(tpl.id)}
                className={cn(
                  "flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400",
                  isSelected
                    ? "border-slate-900 bg-slate-50/90 ring-1 ring-slate-900/10"
                    : "border-slate-200 bg-white hover:border-slate-300"
                )}
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <span
                    className={cn(
                      "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium",
                      typeMeta.badgeClass
                    )}
                  >
                    {typeMeta.shortLabel}
                  </span>
                  {tpl.isDefault ? (
                    <Badge
                      variant="outline"
                      className="h-4 border-slate-200 px-1 text-[9px] text-slate-500"
                    >
                      Mặc định
                    </Badge>
                  ) : null}
                </div>
                <p className="line-clamp-1 text-xs font-semibold text-slate-900">
                  {tpl.name}
                </p>
                <p className="line-clamp-2 text-[11px] leading-snug text-slate-500">
                  {tpl.sections.length > 0
                    ? `${tpl.sections.length} mục: ${tpl.sections
                        .slice(0, 3)
                        .map((s) => s.heading)
                        .join(", ")}`
                    : typeMeta.description}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {errorMessage ? (
        <p className="text-xs text-red-600">{errorMessage}</p>
      ) : null}
    </div>
  );

  if (acceptedJob) {
    const targetRepo = repos.find(
      (r) => r.id === acceptedJob.payload.repositoryId
    );
    return (
      <div className="space-y-4 py-2">
        <div
          data-testid="autodoc-job-accepted"
          className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
            <div className="min-w-0 space-y-1.5">
              <p className="text-sm font-semibold text-emerald-950">
                Đã tiếp nhận yêu cầu AI Auto-Doc (202 Accepted)
              </p>
              <p className="text-xs leading-relaxed text-emerald-900">
                {acceptedJob.job.message ??
                  "AI Engine đang phân tích AST và sinh bản nháp tài liệu chạy nền qua Kafka. Bản nháp sẽ xuất hiện trong danh sách Tài liệu ngay khi hoàn tất."}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-900 ring-1 ring-emerald-200">
                  Job ID: {acceptedJob.job.jobId}
                </span>
                {targetRepo ? (
                  <span className="font-mono text-[11px] text-emerald-800">
                    {targetRepo.fullName} · {acceptedJob.payload.path}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setAcceptedJob(null)}
          >
            Sinh thêm tài liệu khác
          </Button>
          <Button type="button" onClick={onClose}>
            Quay về danh sách tài liệu
          </Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <Tabs
      value={mode}
      onValueChange={(value) => setMode(value as "ai" | "manual")}
      className="space-y-4"
    >
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="ai" className="gap-1.5 text-xs">
          <Sparkles className="size-3.5" />
          Sinh tự động bằng AI
        </TabsTrigger>
        <TabsTrigger value="manual" className="gap-1.5 text-xs">
          <FilePlus2 className="size-3.5" />
          Tạo bản nháp thủ công
        </TabsTrigger>
      </TabsList>

      {/* AI Auto-Doc Tab (POST /docs/generate -> 202 JobAccepted) */}
      <TabsContent value="ai" className="mt-0">
        <form onSubmit={handleAiSubmit} className="space-y-4" noValidate>
          {prefill?.label ? (
            <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-sky-900">
              <span className="font-medium">Điền sẵn từ Coverage Gap:</span>{" "}
              <span>{prefill.label}</span>
            </div>
          ) : null}

          {aiError ? <FormBanner variant="error">{aiError}</FormBanner> : null}

          {/* Repository Selector */}
          <div className="space-y-1.5">
            <Label
              htmlFor="autodoc-repo"
              className="text-xs font-medium text-slate-700"
            >
              Repository nguồn <span className="text-red-500">*</span>
            </Label>
            <Select
              value={watchedAiRepoId}
              onValueChange={(value) =>
                aiForm.setValue("repositoryId", value, { shouldValidate: true })
              }
            >
              <SelectTrigger
                id="autodoc-repo"
                data-testid="autodoc-repo-select"
                className="h-9 w-full font-mono text-xs"
              >
                <SelectValue placeholder="Chọn repository đã kết nối" />
              </SelectTrigger>
              <SelectContent>
                {repos.map((repo) => (
                  <SelectItem
                    key={repo.id}
                    value={repo.id}
                    className="font-mono text-xs"
                  >
                    {repo.fullName} ({repo.defaultBranch})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {aiForm.formState.errors.repositoryId ? (
              <p className="text-xs text-red-600">
                {aiForm.formState.errors.repositoryId.message}
              </p>
            ) : null}
          </div>

          {/* Scope Selector */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-700">
              Phạm vi phân tích (Scope) <span className="text-red-500">*</span>
            </Label>
            <div className="grid gap-2 sm:grid-cols-3">
              {SCOPE_OPTIONS.map((option) => {
                const Icon = option.Icon;
                const active = watchedAiScope === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    data-testid={`autodoc-scope-${option.value}`}
                    onClick={() => {
                      aiForm.setValue("scope", option.value, {
                        shouldValidate: true,
                      });
                      if (
                        option.value === "REPOSITORY" &&
                        !aiForm.getValues("path")
                      ) {
                        aiForm.setValue("path", "/", { shouldValidate: true });
                      }
                    }}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-all",
                      active
                        ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900/10"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <Icon className="size-3.5 text-slate-600" />
                      <span>{option.label}</span>
                    </div>
                    <p className="text-[11px] leading-snug text-slate-500">
                      {option.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Source Path */}
          <div className="space-y-1.5">
            <Label
              htmlFor="autodoc-path"
              className="text-xs font-medium text-slate-700"
            >
              Đường dẫn nguồn trong Repository{" "}
              <span className="text-red-500">*</span>
            </Label>
            <Input
              id="autodoc-path"
              data-testid="autodoc-path-input"
              placeholder={
                watchedAiScope === "REPOSITORY"
                  ? "/"
                  : watchedAiScope === "MODULE"
                    ? "src/main/java/com/demo/payment"
                    : "src/main/java/com/demo/UserService.java"
              }
              className="h-9 font-mono text-xs"
              {...aiForm.register("path")}
            />
            {aiForm.formState.errors.path ? (
              <p className="text-xs text-red-600">
                {aiForm.formState.errors.path.message}
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">
                Nhập đường dẫn file hoặc module; dùng{" "}
                <code className="font-mono text-slate-700">/</code> cho toàn bộ
                repository.
              </p>
            )}
          </div>

          {/* Template Picker */}
          {renderTemplatePicker(
            effectiveAiTemplateId,
            (id) => aiForm.setValue("templateId", id, { shouldValidate: true }),
            aiForm.formState.errors.templateId?.message
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={generateMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              data-testid="autodoc-submit-button"
              disabled={
                generateMutation.isPending ||
                repos.length === 0 ||
                templates.length === 0
              }
            >
              {generateMutation.isPending ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                  Đang gửi yêu cầu AI...
                </>
              ) : (
                <>
                  <Sparkles className="mr-1.5 size-4" />
                  Kích hoạt AI Auto-Doc
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </TabsContent>

      {/* Manual Draft Creation Tab (POST /docs -> 201 DocumentDetail) */}
      <TabsContent value="manual" className="mt-0">
        <form onSubmit={handleManualSubmit} className="space-y-4" noValidate>
          {manualError ? (
            <FormBanner variant="error">{manualError}</FormBanner>
          ) : null}

          <div className="space-y-1.5">
            <Label
              htmlFor="manual-repo"
              className="text-xs font-medium text-slate-700"
            >
              Repository <span className="text-red-500">*</span>
            </Label>
            <Select
              value={watchedManualRepoId}
              onValueChange={(value) =>
                manualForm.setValue("repositoryId", value, {
                  shouldValidate: true,
                })
              }
            >
              <SelectTrigger
                id="manual-repo"
                className="h-9 w-full font-mono text-xs"
              >
                <SelectValue placeholder="Chọn repository" />
              </SelectTrigger>
              <SelectContent>
                {repos.map((repo) => (
                  <SelectItem
                    key={repo.id}
                    value={repo.id}
                    className="font-mono text-xs"
                  >
                    {repo.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label
                htmlFor="manual-title"
                className="text-xs font-medium text-slate-700"
              >
                Tiêu đề tài liệu <span className="text-red-500">*</span>
              </Label>
              <Input
                id="manual-title"
                placeholder="VD: PaymentService API Reference"
                className="h-9 text-xs"
                {...manualForm.register("title")}
              />
              {manualForm.formState.errors.title ? (
                <p className="text-xs text-red-600">
                  {manualForm.formState.errors.title.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="manual-filepath"
                className="text-xs font-medium text-slate-700"
              >
                Đường dẫn lưu file đích <span className="text-red-500">*</span>
              </Label>
              <Input
                id="manual-filepath"
                placeholder="docs/api/payment-service.md"
                className="h-9 font-mono text-xs"
                {...manualForm.register("filePath")}
              />
              {manualForm.formState.errors.filePath ? (
                <p className="text-xs text-red-600">
                  {manualForm.formState.errors.filePath.message}
                </p>
              ) : null}
            </div>
          </div>

          {renderTemplatePicker(
            effectiveManualTemplateId,
            (id) =>
              manualForm.setValue("templateId", id, { shouldValidate: true }),
            manualForm.formState.errors.templateId?.message
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={createManualMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              disabled={
                createManualMutation.isPending ||
                repos.length === 0 ||
                templates.length === 0
              }
            >
              {createManualMutation.isPending ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                  Đang tạo bản nháp...
                </>
              ) : (
                <>
                  <FilePlus2 className="mr-1.5 size-4" />
                  Tạo bản nháp &amp; Mở trình soạn thảo
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </TabsContent>
    </Tabs>
  );
}

export function AiAutoDocDialog({
  wsId,
  open,
  onOpenChange,
  repos,
  prefill,
  onJobAccepted,
}: AiAutoDocDialogProps) {
  const templatesQuery = useQuery({
    queryKey: ["templates", wsId],
    enabled: Boolean(wsId && open),
    queryFn: async () => {
      const response = await services.templates.listTemplates(wsId, {
        page: 1,
        size: 50,
      });
      return response.data;
    },
  });

  const templates = useMemo(
    () => templatesQuery.data ?? [],
    [templatesQuery.data]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-slate-900" />
            AI Auto-Doc &amp; Khởi tạo tài liệu
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Chọn Template chuẩn và phạm vi mã nguồn để AI tự động đọc AST, trích
            xuất bằng chứng căn cứ và tạo bản nháp Markdown.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <InnerAutoDocForms
            key={`${prefill?.id ?? "blank"}-${repos[0]?.id ?? "none"}-${templates[0]?.id ?? "loading"}`}
            wsId={wsId}
            repos={repos}
            templates={templates}
            templatesLoading={templatesQuery.isPending}
            templatesError={templatesQuery.error}
            onRetryTemplates={() => void templatesQuery.refetch()}
            prefill={prefill}
            onClose={() => onOpenChange(false)}
            onJobAccepted={onJobAccepted}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
