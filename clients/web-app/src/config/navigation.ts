import {
  AlertTriangle,
  ClipboardCheck,
  FileCode2,
  FileText,
  GitBranch,
  LayoutDashboard,
  Search,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ROLES, hasRequiredRole, type Role } from "@livingdocs/shared";

export type WorkspaceNavSegment =
  | "dashboard"
  | "docs"
  | "search"
  | "drifts"
  | "repositories"
  | "reviews"
  | "templates"
  | "audit"
  | "members"
  | "settings";

export interface WorkspaceNavItem {
  id: WorkspaceNavSegment;
  segment: WorkspaceNavSegment;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  allowedRoles: readonly Role[];
}

export interface WorkspaceNavGroup {
  id: string;
  label: string;
  items: readonly WorkspaceNavItem[];
}

/**
 * RBAC navigation matrix aligned with `@livingdocs/shared` ROLES
 * (DEVELOPER, STAFF, MANAGER, TECH_LEAD, ADMIN) and OpenAPI v1.0.0 endpoint permissions.
 */
export const WORKSPACE_NAV_GROUPS: readonly WorkspaceNavGroup[] = [
  {
    id: "overview",
    label: "Tổng quan",
    items: [
      {
        id: "dashboard",
        segment: "dashboard",
        label: "Bảng điều khiển",
        shortLabel: "Tổng quan",
        description:
          "Tổng hợp trạng thái Workspace, vai trò đang hoạt động và lối tắt tác nghiệp theo quyền hạn.",
        icon: LayoutDashboard,
        allowedRoles: ROLES,
      },
      {
        id: "docs",
        segment: "docs",
        label: "Tài liệu",
        shortLabel: "Tài liệu",
        description:
          "Quản lý tài liệu kỹ thuật, bản nháp AI sinh tự động, lịch sử phiên bản và vòng đời xuất bản.",
        icon: FileText,
        allowedRoles: ROLES,
      },
      {
        id: "search",
        segment: "search",
        label: "Tìm kiếm & Tri thức",
        shortLabel: "Tìm kiếm",
        description:
          "Tìm kiếm toàn văn dưới 1 giây và tra cứu liên kết giữa tài liệu với thực thể mã nguồn.",
        icon: Search,
        allowedRoles: ROLES,
      },
    ],
  },
  {
    id: "engineering",
    label: "Kỹ thuật & Quy trình",
    items: [
      {
        id: "drifts",
        segment: "drifts",
        label: "Hàng đợi Drift",
        shortLabel: "Drift",
        description:
          "Theo dõi cảnh báo lệch giữa mã nguồn và tài liệu (Referential, Signature, Semantic) kèm code diff.",
        icon: AlertTriangle,
        allowedRoles: ["DEVELOPER", "STAFF", "TECH_LEAD"],
      },
      {
        id: "repositories",
        segment: "repositories",
        label: "Kho mã nguồn",
        shortLabel: "Repos",
        description:
          "Kết nối GitHub repository, cấu hình tự động cập nhật, chính sách merge và kích hoạt đồng bộ.",
        icon: GitBranch,
        allowedRoles: ["DEVELOPER", "TECH_LEAD", "ADMIN"],
      },
      {
        id: "reviews",
        segment: "reviews",
        label: "Hàng đợi Kiểm duyệt",
        shortLabel: "Kiểm duyệt",
        description:
          "Kiểm duyệt cấp 1 (Staff) và phê duyệt cuối trước khi tự động commit lên GitHub (Manager).",
        icon: ClipboardCheck,
        allowedRoles: ["STAFF", "MANAGER"],
      },
      {
        id: "templates",
        segment: "templates",
        label: "Mẫu tài liệu",
        shortLabel: "Templates",
        description:
          "Quản trị thư viện template chuẩn (API Reference, README, Module Guide, Onboarding, ADR) và quy tắc định dạng AI.",
        icon: FileCode2,
        allowedRoles: ["TECH_LEAD", "ADMIN"],
      },
      {
        id: "audit",
        segment: "audit",
        label: "Kiểm toán & Hash Chain",
        shortLabel: "Kiểm toán",
        description:
          "Xác minh tính toàn vẹn chuỗi băm SHA-256 phiên bản tài liệu, lịch sử phê duyệt và khôi phục phiên bản.",
        icon: ShieldCheck,
        allowedRoles: ["MANAGER", "TECH_LEAD", "ADMIN"],
      },
    ],
  },
  {
    id: "administration",
    label: "Quản trị Workspace",
    items: [
      {
        id: "members",
        segment: "members",
        label: "Thành viên & Phân quyền",
        shortLabel: "Thành viên",
        description:
          "Xem danh sách thành viên Workspace, vai trò RBAC và thiết lập ủy quyền phê duyệt.",
        icon: Users,
        allowedRoles: ["TECH_LEAD", "ADMIN"],
      },
      {
        id: "settings",
        segment: "settings",
        label: "Cài đặt & Hạn mức",
        shortLabel: "Cài đặt",
        description:
          "Quản trị gói dịch vụ, hạn mức AI token hàng tháng, cấu hình tích hợp và chính sách hệ thống.",
        icon: Settings,
        allowedRoles: ["ADMIN"],
      },
    ],
  },
] as const;

export const WORKSPACE_NAV_ITEMS: readonly WorkspaceNavItem[] =
  WORKSPACE_NAV_GROUPS.flatMap((group) => group.items);

export function getWorkspaceHref(
  wsId: string,
  segment: WorkspaceNavSegment
): string {
  return `/w/${encodeURIComponent(wsId)}/${segment}`;
}

export function findNavItemBySegment(
  segment: WorkspaceNavSegment
): WorkspaceNavItem {
  const found = WORKSPACE_NAV_ITEMS.find((item) => item.segment === segment);
  if (!found) {
    throw new Error(`Unknown workspace navigation segment: ${segment}`);
  }
  return found;
}

/**
 * Extracts the top-level workspace module segment from a pathname like `/w/<wsId>/<segment>/...`.
 */
export function extractWorkspaceSegment(pathname: string): string | null {
  const match = pathname.match(/^\/w\/[^/]+\/([^/?#]+)/);
  return match?.[1] ?? null;
}

export function findNavItemByPathname(
  pathname: string
): WorkspaceNavItem | null {
  const segment = extractWorkspaceSegment(pathname);
  if (!segment) {
    return null;
  }
  return WORKSPACE_NAV_ITEMS.find((item) => item.segment === segment) ?? null;
}

/**
 * Returns only groups and items accessible to the given Role.
 * Automatically omits empty groups.
 */
export function getNavigationForRole(
  role: Role | null | undefined
): WorkspaceNavGroup[] {
  if (!role) {
    return [];
  }

  return WORKSPACE_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      hasRequiredRole(role, item.allowedRoles)
    ),
  })).filter((group) => group.items.length > 0);
}

/**
 * Checks whether a user with `role` is allowed to access `pathname`.
 * Uses the same Single Source of Truth as the Sidebar navigation.
 */
export function canAccessPath(
  pathname: string,
  role: Role | null | undefined
): boolean {
  const item = findNavItemByPathname(pathname);
  if (!item) {
    return true;
  }
  return hasRequiredRole(role, item.allowedRoles);
}
