"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AuthGuard } from "@/components/auth/auth-guard";
import { getActiveWorkspaceId } from "@/lib/auth-storage";

function DashboardRedirectContent() {
  const router = useRouter();

  useEffect(() => {
    const activeWsId = getActiveWorkspaceId();
    if (activeWsId) {
      router.replace(`/w/${encodeURIComponent(activeWsId)}/dashboard`);
    } else {
      router.replace("/workspaces");
    }
  }, [router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4">
      <Loader2 className="size-6 animate-spin text-slate-600" />
      <p className="text-sm text-slate-600">
        Đang điều hướng đến Workspace...
      </p>
    </div>
  );
}

export default function DashboardRedirectPage() {
  return (
    <AuthGuard>
      <DashboardRedirectContent />
    </AuthGuard>
  );
}
