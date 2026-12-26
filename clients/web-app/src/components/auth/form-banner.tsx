import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

type BannerVariant = "error" | "warning" | "success" | "info";

interface FormBannerProps {
  variant: BannerVariant;
  title?: string;
  children: ReactNode;
  className?: string;
}

const VARIANT_STYLES: Record<
  BannerVariant,
  { container: string; icon: typeof AlertCircle }
> = {
  error: {
    container: "border-red-200 bg-red-50 text-red-800",
    icon: AlertCircle,
  },
  warning: {
    container: "border-amber-200 bg-amber-50 text-amber-900",
    icon: AlertCircle,
  },
  success: {
    container: "border-emerald-200 bg-emerald-50 text-emerald-800",
    icon: CheckCircle2,
  },
  info: {
    container: "border-sky-200 bg-sky-50 text-sky-800",
    icon: Info,
  },
};

export function FormBanner({
  variant,
  title,
  children,
  className,
}: FormBannerProps) {
  const style = VARIANT_STYLES[variant];
  const Icon = style.icon;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm leading-relaxed",
        style.container,
        className
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title ? <p className="font-medium">{title}</p> : null}
        <div className="text-xs sm:text-sm">{children}</div>
      </div>
    </div>
  );
}
