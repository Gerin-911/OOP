import {
  hasRequiredRole,
  type Document,
  type DocumentStatus,
  type Role,
  type TemplateDocType,
} from "@livingdocs/shared";

export interface TemplateDocTypeMeta {
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  defaultPathPrefix: string;
}

export const TEMPLATE_DOC_TYPE_META: Record<
  TemplateDocType,
  TemplateDocTypeMeta
> = {
  API_REF: {
    label: "API Reference",
    shortLabel: "API Ref",
    description: "Tài liệu endpoint, tham số, schema request/response và mã lỗi.",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    defaultPathPrefix: "docs/api",
  },
  README: {
    label: "README",
    shortLabel: "README",
    description: "Tổng quan repository, kiến trúc tổng thể và hướng dẫn cài đặt.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    defaultPathPrefix: "README.md",
  },
  MODULE_GUIDE: {
    label: "Module Guide",
    shortLabel: "Module",
    description: "Hướng dẫn thiết kế chi tiết cho module, service và luồng xử lý.",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
    defaultPathPrefix: "docs/modules",
  },
  ONBOARDING: {
    label: "Onboarding Guide",
    shortLabel: "Onboarding",
    description: "Cẩm nang nhập môn cho kỹ sư mới tham gia hệ thống.",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    defaultPathPrefix: "docs/onboarding",
  },
  ADR: {
    label: "Architecture Decision (ADR)",
    shortLabel: "ADR",
    description: "Ghi chép quyết định kiến trúc, ngữ cảnh và các phương án đánh đổi.",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    defaultPathPrefix: "docs/adr",
  },
};

export const DOCUMENT_STATUS_ORDER: readonly DocumentStatus[] = [
  "DRAFT",
  "IN_REVIEW",
  "PENDING_MANAGER",
  "APPROVED",
  "REJECTED",
  "PUBLISHED",
] as const;

/**
 * RBAC check for creating drafts (`POST /docs`) and triggering AI Auto-Doc (`POST /docs/generate`).
 * OpenAPI v1.0.0: DEVELOPER, TECH_LEAD.
 */
export function canGenerateOrCreateDoc(role: Role | null | undefined): boolean {
  return hasRequiredRole(role, ["DEVELOPER", "TECH_LEAD"]);
}

/**
 * RBAC check for editing document content (`PUT /docs/{docId}`).
 * OpenAPI v1.0.0:
 * - DRAFT: DEVELOPER (owner), TECH_LEAD
 * - IN_REVIEW: STAFF (minor edits)
 * - REJECTED / PENDING_MANAGER / APPROVED / PUBLISHED: locked
 */
export function canEditDocument(
  role: Role | null | undefined,
  userId: string | null | undefined,
  doc: Pick<Document, "status" | "ownerId">
): boolean {
  if (!role) {
    return false;
  }
  if (doc.status === "DRAFT") {
    if (role === "TECH_LEAD") {
      return true;
    }
    if (role === "DEVELOPER") {
      return Boolean(userId && doc.ownerId === userId);
    }
    return false;
  }
  if (doc.status === "IN_REVIEW") {
    return role === "STAFF";
  }
  return false;
}

/**
 * RBAC check for submitting a draft for Staff review (`POST /docs/{docId}/submit`).
 * OpenAPI v1.0.0: DEVELOPER (owner), only when DRAFT.
 */
export function canSubmitDocument(
  role: Role | null | undefined,
  userId: string | null | undefined,
  doc: Pick<Document, "status" | "ownerId">
): boolean {
  return (
    doc.status === "DRAFT" &&
    role === "DEVELOPER" &&
    Boolean(userId && doc.ownerId === userId)
  );
}

/**
 * RBAC check for reopening a rejected document (`POST /docs/{docId}/revise`).
 * OpenAPI v1.0.0: DEVELOPER (owner), only when REJECTED.
 */
export function canReviseDocument(
  role: Role | null | undefined,
  userId: string | null | undefined,
  doc: Pick<Document, "status" | "ownerId">
): boolean {
  return (
    doc.status === "REJECTED" &&
    role === "DEVELOPER" &&
    Boolean(userId && doc.ownerId === userId)
  );
}

/**
 * Explains why editing is locked for the current user & document state.
 */
export function getReadOnlyReason(
  role: Role | null | undefined,
  userId: string | null | undefined,
  doc: Pick<Document, "status" | "ownerId" | "ownerName">
): string | null {
  if (canEditDocument(role, userId, doc)) {
    return null;
  }
  if (doc.status === "REJECTED") {
    if (role === "DEVELOPER" && userId && doc.ownerId === userId) {
      return "Tài liệu bị từ chối. Hãy bấm \"Mở lại bản nháp (Revise)\" để đưa về trạng thái DRAFT trước khi chỉnh sửa.";
    }
    return "Tài liệu đang ở trạng thái Rejected. Chủ sở hữu cần mở lại bản nháp trước khi chỉnh sửa.";
  }
  if (doc.status === "IN_REVIEW") {
    return "Tài liệu đang trong hàng đợi kiểm duyệt cấp 1 (In Review). Chỉ Staff Reviewer được chỉnh sửa nhỏ.";
  }
  if (doc.status === "PENDING_MANAGER") {
    return "Tài liệu đang chờ Manager phê duyệt cuối (Pending Manager) và đã khóa chỉnh sửa.";
  }
  if (doc.status === "APPROVED") {
    return "Tài liệu đã được phê duyệt (Approved) và đang chờ hệ thống tự động commit lên GitHub.";
  }
  if (doc.status === "PUBLISHED") {
    return "Tài liệu đã xuất bản (Published). Mọi cập nhật mới phải đi qua đề xuất Drift hoặc tạo bản nháp mới.";
  }
  if (role === "DEVELOPER" && userId && doc.ownerId !== userId) {
    return `Chế độ chỉ đọc: chỉ chủ sở hữu (${doc.ownerName}) hoặc Tech Lead mới có thể chỉnh sửa bản nháp này.`;
  }
  return "Chế độ chỉ đọc: vai trò hiện tại của bạn chỉ có quyền xem nội dung và kiểm tra bằng chứng căn cứ.";
}

/**
 * Explains why Submit for Review is disabled for the current user & document state.
 */
export function getSubmitDisabledReason(
  role: Role | null | undefined,
  userId: string | null | undefined,
  doc: Pick<Document, "status" | "ownerId" | "ownerName">
): string | null {
  if (canSubmitDocument(role, userId, doc)) {
    return null;
  }
  if (doc.status !== "DRAFT") {
    return `Chỉ tài liệu ở trạng thái DRAFT mới có thể gửi duyệt (hiện tại: ${doc.status}).`;
  }
  if (role !== "DEVELOPER") {
    return "Theo OpenAPI v1.0.0, chỉ Developer chủ sở hữu bản nháp mới có quyền Submit for Review.";
  }
  if (!userId || doc.ownerId !== userId) {
    return `Chỉ chủ sở hữu tài liệu (${doc.ownerName}) mới có thể gửi duyệt bản nháp này.`;
  }
  return "Không đủ quyền gửi duyệt tài liệu này.";
}

/**
 * Validates that a URL is safe to render as an interactive anchor href.
 */
export function isSafeHref(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) {
    return false;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

export function formatConfidencePercent(
  score: number | null | undefined
): string | null {
  if (typeof score !== "number" || Number.isNaN(score)) {
    return null;
  }
  const normalized = score <= 1 ? Math.round(score * 100) : Math.round(score);
  return `${Math.max(0, Math.min(100, normalized))}%`;
}
