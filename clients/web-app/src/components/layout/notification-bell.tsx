"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  XCircle,
} from "lucide-react";
import type { Notification } from "@livingdocs/shared";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { services } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/providers/workspace-provider";

const NOTIFICATION_TYPE_META: Record<
  Notification["type"],
  { icon: typeof Bell; iconClass: string; bgClass: string }
> = {
  CRITICAL_DRIFT: {
    icon: AlertTriangle,
    iconClass: "text-red-600",
    bgClass: "bg-red-50",
  },
  REVIEW_REQUESTED: {
    icon: ClipboardCheck,
    iconClass: "text-sky-600",
    bgClass: "bg-sky-50",
  },
  DOCUMENT_PUBLISHED: {
    icon: CheckCircle2,
    iconClass: "text-emerald-600",
    bgClass: "bg-emerald-50",
  },
  DOCUMENT_REJECTED: {
    icon: XCircle,
    iconClass: "text-amber-600",
    bgClass: "bg-amber-50",
  },
};

function formatRelativeTime(iso: string): string {
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) {
    return "";
  }
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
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
  return new Date(timestamp).toLocaleDateString("vi-VN");
}

export function NotificationBell() {
  const { wsId } = useWorkspace();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const queryKey = ["notifications", wsId] as const;

  const notificationsQuery = useQuery({
    queryKey,
    enabled: Boolean(wsId),
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const response = await services.notifications.listNotifications(wsId, {
        page: 1,
        size: 15,
      });
      return response.data;
    },
  });

  const markReadMutation = useMutation({
    mutationFn: async (notifId: string) => {
      const response = await services.notifications.markNotificationRead(
        wsId,
        notifId
      );
      return response.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<Notification[]>(queryKey, (previous) =>
        previous?.map((item) => (item.id === updated.id ? updated : item))
      );
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async (unreadIds: string[]) => {
      await Promise.allSettled(
        unreadIds.map((notifId) =>
          services.notifications.markNotificationRead(wsId, notifId)
        )
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const notifications = notificationsQuery.data ?? [];
  const unreadNotifications = notifications.filter((item) => !item.isRead);
  const unreadCount = unreadNotifications.length;
  const badgeText = unreadCount > 9 ? "9+" : String(unreadCount);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Mở thông báo"
          className="relative size-9 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Bell className="size-4" />
          {unreadCount > 0 ? (
            <span
              data-testid="notification-unread-badge"
              className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white"
            >
              {badgeText}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-80 p-0 sm:w-96"
      >
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Thông báo</h3>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                {unreadCount} chưa đọc
              </span>
            ) : null}
          </div>

          {unreadCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={markAllReadMutation.isPending}
              onClick={() =>
                markAllReadMutation.mutate(
                  unreadNotifications.map((item) => item.id)
                )
              }
              className="h-7 px-2 text-xs text-slate-600 hover:text-slate-900"
            >
              {markAllReadMutation.isPending ? (
                <Loader2 className="mr-1 size-3 animate-spin" />
              ) : (
                <CheckCheck className="mr-1 size-3.5" />
              )}
              Đánh dấu tất cả đã đọc
            </Button>
          ) : null}
        </div>

        <Separator />

        <div className="max-h-80 overflow-y-auto">
          {notificationsQuery.isPending ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
              <Loader2 className="size-4 animate-spin" />
              Đang tải thông báo...
            </div>
          ) : notificationsQuery.isError ? (
            <div className="px-4 py-8 text-center">
              <p className="text-xs font-medium text-slate-700">
                Chưa thể kết nối dịch vụ thông báo
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Thông báo sẽ tự động hiển thị khi dịch vụ sẵn sàng.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 h-7 text-xs"
                onClick={() => void notificationsQuery.refetch()}
              >
                Thử lại
              </Button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <Bell className="mx-auto mb-2 size-6 text-slate-300" />
              <p className="text-xs font-medium text-slate-700">
                Không có thông báo mới
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Các cảnh báo Drift và yêu cầu duyệt sẽ xuất hiện tại đây.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {notifications.map((notif) => {
                const meta = NOTIFICATION_TYPE_META[notif.type];
                const Icon = meta.icon;
                const isMarkingThis =
                  markReadMutation.isPending &&
                  markReadMutation.variables === notif.id;

                return (
                  <li
                    key={notif.id}
                    className={cn(
                      "flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50",
                      !notif.isRead && "bg-sky-50/40"
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                        meta.bgClass,
                        meta.iconClass
                      )}
                    >
                      <Icon className="size-4" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={cn(
                            "text-xs leading-snug text-slate-900",
                            !notif.isRead ? "font-semibold" : "font-medium"
                          )}
                        >
                          {notif.title}
                        </p>
                        {!notif.isRead ? (
                          <span
                            aria-label="Chưa đọc"
                            className="mt-1 size-2 shrink-0 rounded-full bg-sky-600"
                          />
                        ) : null}
                      </div>

                      {notif.body ? (
                        <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                          {notif.body}
                        </p>
                      ) : null}

                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-[11px] text-slate-400">
                          {formatRelativeTime(notif.createdAt)}
                        </span>

                        {!notif.isRead ? (
                          <button
                            type="button"
                            disabled={isMarkingThis}
                            onClick={() => markReadMutation.mutate(notif.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:text-sky-900 disabled:opacity-50"
                          >
                            {isMarkingThis ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <Check className="size-3" />
                            )}
                            Đánh dấu đã đọc
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
