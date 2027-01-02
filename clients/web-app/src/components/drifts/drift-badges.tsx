import { AlertOctagon, AlertTriangle } from "lucide-react";
import {
  DRIFT_SEVERITY_META,
  DRIFT_STATUS_META,
  DRIFT_TYPE_META,
  type DriftSeverity,
  type DriftStatus,
  type DriftType,
} from "@livingdocs/shared";
import { cn } from "@/lib/utils";

export function DriftSeverityBadge({
  severity,
  className,
}: {
  severity: DriftSeverity;
  className?: string;
}) {
  const meta = DRIFT_SEVERITY_META[severity];

  return (
    <span
      data-testid={`severity-badge-${severity}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight",
        meta.badgeClass,
        className
      )}
    >
      {severity === "CRITICAL" ? (
        <AlertOctagon className="size-3 shrink-0 text-red-600" />
      ) : severity === "HIGH" ? (
        <AlertTriangle className="size-3 shrink-0 text-orange-600" />
      ) : (
        <span className={cn("size-1.5 shrink-0 rounded-full", meta.dotClass)} />
      )}
      {meta.label}
    </span>
  );
}

export function DriftTypeBadge({
  driftType,
  className,
}: {
  driftType: DriftType;
  className?: string;
}) {
  const meta = DRIFT_TYPE_META[driftType];

  return (
    <span
      title={meta.description}
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
        meta.badgeClass,
        className
      )}
    >
      {meta.label}
    </span>
  );
}

export function DriftStatusBadge({
  status,
  className,
}: {
  status: DriftStatus;
  className?: string;
}) {
  const meta = DRIFT_STATUS_META[status];

  return (
    <span
      data-testid="drift-status-badge"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium",
        meta.badgeClass,
        className
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", meta.dotClass)} />
      {meta.label}
    </span>
  );
}
