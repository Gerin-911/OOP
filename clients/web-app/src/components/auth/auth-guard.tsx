"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { clearAuthSession } from "@/lib/auth-storage";
import { useAuth } from "@/providers/auth-provider";

interface AuthGuardProps {
  children: ReactNode;
}

function AuthGuardFallback({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4">
      <Loader2 className="size-6 animate-spin text-slate-600" />
      <p className="text-sm text-slate-600">{message}</p>
    </div>
  );
}

function AuthGuardInner({ children }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading, isLoggingOut } = useAuth();

  useEffect(() => {
    if (isLoading || isAuthenticated || isLoggingOut) {
      return;
    }

    clearAuthSession();
    const search = typeof window !== "undefined" ? window.location.search : "";
    const nextPath = `${pathname || "/workspaces"}${search}`;
    router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
  }, [isAuthenticated, isLoading, isLoggingOut, pathname, router]);

  if (isLoading) {
    return <AuthGuardFallback message="Đang xác thực phiên đăng nhập..." />;
  }

  if (!isAuthenticated) {
    return (
      <AuthGuardFallback message="Đang chuyển hướng đến trang đăng nhập..." />
    );
  }

  return <>{children}</>;
}

export function AuthGuard({ children }: AuthGuardProps) {
  return (
    <Suspense
      fallback={<AuthGuardFallback message="Đang xác thực phiên đăng nhập..." />}
    >
      <AuthGuardInner>{children}</AuthGuardInner>
    </Suspense>
  );
}
