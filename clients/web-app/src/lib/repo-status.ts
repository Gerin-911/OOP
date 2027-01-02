import type { Repository } from "@livingdocs/shared";

export type NormalizedRepoSyncState =
  | "SYNCED"
  | "SYNCING"
  | "PENDING"
  | "FAILED"
  | "DISCONNECTED";

export interface RepoSyncStatusMeta {
  state: NormalizedRepoSyncState;
  label: string;
  badgeClass: string;
  dotClass: string;
  isSpinning?: boolean;
}

export function normalizeRepoSyncState(
  rawStatus: string | null | undefined
): NormalizedRepoSyncState {
  const upper = (rawStatus ?? "").trim().toUpperCase();
  if (upper === "SYNCING" || upper === "IN_PROGRESS" || upper === "RUNNING") {
    return "SYNCING";
  }
  if (upper === "PENDING" || upper === "QUEUED") {
    return "PENDING";
  }
  if (
    upper === "FAILED" ||
    upper === "ERROR" ||
    upper === "TOKEN_EXPIRED" ||
    upper === "WEBHOOK_INVALID"
  ) {
    return "FAILED";
  }
  if (upper === "DISCONNECTED" || upper === "REVOKED") {
    return "DISCONNECTED";
  }
  return "SYNCED";
}

export function getRepoSyncStatusMeta(
  rawStatus: string | null | undefined
): RepoSyncStatusMeta {
  const state = normalizeRepoSyncState(rawStatus);

  switch (state) {
    case "SYNCING":
      return {
        state,
        label: "Đang đồng bộ",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
        dotClass: "bg-sky-500",
        isSpinning: true,
      };
    case "PENDING":
      return {
        state,
        label: "Chờ đồng bộ",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
        dotClass: "bg-amber-500",
      };
    case "FAILED":
      return {
        state,
        label: "Lỗi đồng bộ",
        badgeClass: "bg-red-50 text-red-700 border-red-200",
        dotClass: "bg-red-500",
      };
    case "DISCONNECTED":
      return {
        state,
        label: "Ngắt kết nối",
        badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
        dotClass: "bg-slate-400",
      };
    case "SYNCED":
    default:
      return {
        state: "SYNCED",
        label: "Đã đồng bộ",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        dotClass: "bg-emerald-500",
      };
  }
}

export type MergePolicy = NonNullable<Repository["mergePolicy"]>;

export const MERGE_POLICY_META: Record<
  MergePolicy,
  { label: string; description: string; badgeClass: string }
> = {
  NONE: {
    label: "Không chặn PR",
    description: "Chỉ ghi nhận cảnh báo Drift trên dashboard, không tác động PR.",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  WARN: {
    label: "Cảnh báo trên PR",
    description: "Đăng nhận xét cảnh báo Drift trên Pull Request, vẫn cho phép merge.",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  BLOCK: {
    label: "Chặn merge khi có Drift nghiêm trọng",
    description: "Yêu cầu cập nhật tài liệu trước khi merge PR có Drift Critical/High.",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
};

export function formatRelativeDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return "Chưa đồng bộ";
  }
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) {
    return "Chưa đồng bộ";
  }
  const diffSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSeconds < 60) {
    return "Vừa xong";
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes} phút trước`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} giờ trước`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays} ngày trước`;
  }
  return new Date(ts).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatShortSha(sha: string | null | undefined): string {
  if (!sha) {
    return "—";
  }
  return sha.trim().slice(0, 7);
}
