"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { isApiError, type LoginRequest } from "@livingdocs/shared";
import { AuthShell } from "@/components/auth/auth-shell";
import { FormBanner } from "@/components/auth/form-banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { services } from "@/lib/api-client";
import {
  getActiveWorkspaceId,
  saveGithubOAuthContext,
} from "@/lib/auth-storage";
import { env, resolveGithubRedirectUri } from "@/lib/env";
import { sanitizeNextPath } from "@/lib/redirect";
import { useAuth } from "@/providers/auth-provider";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập email")
    .email("Email không đúng định dạng"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function GithubMarkIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 0.5C5.648 0.5 0.5 5.648 0.5 12c0 5.084 3.292 9.395 7.865 10.916.575.106.785-.25.785-.556 0-.274-.01-1.001-.015-1.965-3.199.695-3.874-1.542-3.874-1.542-.523-1.328-1.277-1.682-1.277-1.682-1.044-.713.079-.699.079-.699 1.154.081 1.762 1.185 1.762 1.185 1.026 1.758 2.692 1.25 3.348.956.104-.743.402-1.25.731-1.538-2.554-.29-5.238-1.277-5.238-5.684 0-1.256.449-2.282 1.185-3.087-.119-.29-.513-1.46.112-3.044 0 0 .966-.309 3.164 1.179a11.02 11.02 0 0 1 2.88-.387c.977.005 1.961.132 2.88.387 2.196-1.488 3.161-1.179 3.161-1.179.627 1.584.233 2.754.114 3.044.738.805 1.183 1.831 1.183 3.087 0 4.418-2.688 5.391-5.25 5.676.413.356.781 1.057.781 2.13 0 1.538-.014 2.778-.014 3.156 0 .309.208.668.791.555C20.212 21.391 23.5 17.082 23.5 12 23.5 5.648 18.352 0.5 12 0.5Z" />
    </svg>
  );
}

function generateOAuthState(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loginWithTokens } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [githubWarning, setGithubWarning] = useState<string | null>(null);

  const rawNext = searchParams.get("next");
  const registeredSuccess = searchParams.get("registered") === "1";

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = form;

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setGithubWarning(null);

    const payload: LoginRequest = {
      email: values.email.trim(),
      password: values.password,
    };

    try {
      const response = await services.auth.login(payload);
      await loginWithTokens(response.data);

      const safeNext = sanitizeNextPath(rawNext, "");
      if (safeNext) {
        router.replace(safeNext);
        return;
      }

      const savedWorkspaceId = getActiveWorkspaceId();
      if (savedWorkspaceId) {
        router.replace(`/w/${encodeURIComponent(savedWorkspaceId)}/dashboard`);
        return;
      }

      router.replace("/workspaces");
    } catch (error: unknown) {
      if (isApiError(error)) {
        if (error.details && error.details.length > 0) {
          for (const detail of error.details) {
            if (
              detail.field === "email" ||
              detail.field === "password"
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
        setServerError("Đăng nhập thất bại. Vui lòng thử lại.");
      }
    }
  };

  const handleGithubLogin = () => {
    setServerError(null);
    setGithubWarning(null);

    if (!env.githubClientId) {
      setGithubWarning(
        "Chưa cấu hình NEXT_PUBLIC_GITHUB_CLIENT_ID trong clients/web-app/.env.local. Vui lòng thêm biến môi trường và khởi động lại dev server để dùng GitHub OAuth."
      );
      return;
    }

    const state = generateOAuthState();
    const safeNext = sanitizeNextPath(rawNext, "");
    saveGithubOAuthContext(state, safeNext || undefined);

    const redirectUri = resolveGithubRedirectUri();
    const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
    authorizeUrl.searchParams.set("client_id", env.githubClientId);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "read:user user:email");
    authorizeUrl.searchParams.set("state", state);

    window.location.assign(authorizeUrl.toString());
  };

  return (
    <AuthShell
      title="Đăng nhập LivingDocs"
      subtitle="Truy cập hệ thống tài liệu kỹ thuật tự cập nhật cùng đội ngũ của bạn"
      footer={
        <>
          Chưa có tài khoản?{" "}
          <Link
            href="/register"
            className="font-medium text-slate-900 underline underline-offset-4 hover:text-slate-700"
          >
            Đăng ký ngay
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        {registeredSuccess ? (
          <FormBanner variant="success" title="Đăng ký thành công">
            Tài khoản của bạn đã sẵn sàng. Vui lòng đăng nhập để tiếp tục.
          </FormBanner>
        ) : null}

        {serverError ? (
          <FormBanner variant="error" title="Không thể đăng nhập">
            {serverError}
          </FormBanner>
        ) : null}

        {githubWarning ? (
          <FormBanner variant="warning" title="Thiếu cấu hình GitHub OAuth">
            {githubWarning}
          </FormBanner>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              aria-invalid={Boolean(errors.email)}
              disabled={isSubmitting}
              {...register("email")}
            />
            {errors.email ? (
              <p className="text-xs text-red-600">{errors.email.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Mật khẩu</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Nhập mật khẩu"
                aria-invalid={Boolean(errors.password)}
                disabled={isSubmitting}
                className="pr-10"
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-800"
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
            {errors.password ? (
              <p className="text-xs text-red-600">{errors.password.message}</p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Đang đăng nhập...
              </>
            ) : (
              "Đăng nhập"
            )}
          </Button>
        </form>

        <div className="relative flex items-center py-1">
          <Separator className="flex-1" />
          <span className="px-3 text-xs uppercase tracking-wider text-slate-400">
            hoặc
          </span>
          <Separator className="flex-1" />
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isSubmitting}
          onClick={handleGithubLogin}
        >
          <GithubMarkIcon className="mr-2 size-4" />
          Tiếp tục với GitHub
        </Button>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <Loader2 className="size-6 animate-spin text-slate-600" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
