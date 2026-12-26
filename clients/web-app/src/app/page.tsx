import {
  DOCUMENT_STATUS_META,
  DRIFT_SEVERITY_META,
  ROLES,
  ROLE_META,
  type DocumentStatus,
  type DriftSeverity,
} from "@livingdocs/shared";
import { webApiClient } from "@/lib/api-client";

const DRIFT_SEVERITIES: readonly DriftSeverity[] = [
  "LOW",
  "MEDIUM",
  "HIGH",
  "CRITICAL",
];

const DOCUMENT_STATUSES: readonly DocumentStatus[] = [
  "DRAFT",
  "IN_REVIEW",
  "PENDING_MANAGER",
  "APPROVED",
  "REJECTED",
  "PUBLISHED",
];

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-3xl space-y-6 rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              LivingDocs
            </h1>
            <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
              Monorepo &amp; @livingdocs/shared Ready
            </span>
          </div>
          <p className="text-sm text-slate-600">
            AI-Assisted Self-Updating Document System — OpenAPI v1.0.0 Client Foundation
          </p>
          <p className="text-xs text-slate-500">
            API Base URL:{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
              {webApiClient.baseUrl}
            </code>
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            RBAC Roles ({ROLES.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {ROLES.map((role) => {
              const meta = ROLE_META[role];
              return (
                <span
                  key={role}
                  className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
              );
            })}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Drift Severities ({DRIFT_SEVERITIES.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {DRIFT_SEVERITIES.map((severity) => {
              const meta = DRIFT_SEVERITY_META[severity];
              return (
                <span
                  key={severity}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${meta.badgeClass}`}
                >
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                  {meta.label}
                </span>
              );
            })}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Document Lifecycle ({DOCUMENT_STATUSES.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {DOCUMENT_STATUSES.map((status) => {
              const meta = DOCUMENT_STATUS_META[status];
              return (
                <span
                  key={status}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${meta.badgeClass}`}
                >
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                  {meta.label}
                </span>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
