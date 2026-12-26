"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { isApiError, type GithubCallbackRequest } from "@livingdocs/shared";
import { AuthShell } from "@/components/auth/auth-shell";
import { FormBanner } from "@/components/auth/form-banner";
import { Button } from "@/components/ui/button";
import { services } from "@/lib/api-client";
import {
  clearGithubOAuthContext,
  getActiveWorkspaceId,
  readGithubOAuthContext,
} from "@/lib/auth-storage";
import { resolveGithubRedirectUri } from "@/lib/env";
import { sanitizeNextPath } from "@/lib/redirect";
import { useAuth } from "@/providers/auth-provider";

function GithubCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loginWithTokens } = useAuth();

  // Guard against double-execution under React StrictMode because GitHub OAuth `code` is single-use
  const hasProcessedRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (hasProcessedRef.current) {
      return;
    }
    hasProcessedRef.current = true;

    const oauthError = searchParams.get("error");
    const oauthErrorDescription = searchParams.get("error_description");
    const code = searchParams.get("code");
    const returnedState = searchParams.get("state");

    const { state: expectedState, nextPath } = readGithubOAuthContext();

    async function completeGithubAuth() {
      if (oauthError) {
        clearGithubOAuthContext();
        setErrorMessage(
          oauthErrorDescription
            ? `GitHub từ chối xác thực: ${oauthErrorDescription}`
            : `GitHub trả về lỗi xác thực (${oauthError}).`
        );
        return;
      }

      if (!code || code.trim().length === 0) {
        clearGithubOAuthContext();
        setErrorMessage(
          "Thiếu mã xác thực (code) từ GitHub. Vui lòng thực hiện đăng nhập lại."
        );
        return;
      }

      if (expectedState && returnedState !== expectedState) {
        clearGithubOAuthContext();
        setErrorMessage(
          "Mã xác thực phiên OAuth (state) không khớp hoặc đã hết hạn. Vui lòng thử lại."
        );
        return;
      }

      const payload: GithubCallbackRequest = {
        code: code.trim(),
        redirectUri: resolveGithubRedirectUri(),
      };

      try {
        const response = await services.auth.githubCallback(payload);
        clearGithubOAuthContext();
        await loginWithTokens(response.data);

        const safeNext = sanitizeNextPath(nextPath, "");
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
        clearGithubOAuthContext();
        if (isApiError(error)) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage(
            "Không thể hoàn tất đăng nhập GitHub. Vui lòng thử lại."
          );
        }
      }
    }

    void completeGithubAuth();
  }, [loginWithTokens, router, searchParams]);

  return (
    <AuthShell
      title="Xác thực GitHub"
      subtitle="Đang hoàn tất đăng nhập với tài khoản GitHub của bạn"
    >
      {errorMessage ? (
        <div className="space-y-4">
          <FormBanner variant="error" title="Xác thực GitHub thất bại">
            {errorMessage}
          </FormBanner>
          <Button asChild className="w-full">
            <Link href="/login">Quay lại trang đăng nhập</Link>
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
          <Loader2 className="size-7 animate-spin text-slate-700" />
          <p className="text-sm font-medium text-slate-800">
            Đang trao đổi mã xác thực với LivingDocs...
          </p>
          <p className="text-xs text-slate-500">
            Vui lòng không đóng cửa sổ này trong giây lát.
          </p>
        </div>
      )}
    </AuthShell>
  );
}

export default function GithubCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <Loader2 className="size-6 animate-spin text-slate-600" />
        </div>
      }
    >
      <GithubCallbackContent />
    </Suspense>
  );
}
