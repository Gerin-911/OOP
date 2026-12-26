import type { ReactNode } from "react";
import { BookOpenCheck } from "lucide-react";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: AuthShellProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-slate-50 via-white to-slate-100 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex size-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-900 text-white shadow-xs">
            <BookOpenCheck className="size-5" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            LivingDocs
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
          {children}
        </div>

        {footer ? (
          <div className="text-center text-sm text-slate-600">{footer}</div>
        ) : null}
      </div>
    </main>
  );
}
