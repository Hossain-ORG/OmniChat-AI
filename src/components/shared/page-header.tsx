import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  backHref,
  backLabel = "Back",
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0 sm:min-w-[18rem] sm:flex-1">
        {eyebrow && (
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em]">
            <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-[#0a7cff] to-[#0b35c8]" />
            <span className="bg-gradient-to-r from-[#7cc0ff] to-[#3b8bff] bg-clip-text text-transparent">{eyebrow}</span>
          </div>
        )}
        <div className="flex items-center gap-3">
          {backHref && (
            <Link
              href={backHref}
              aria-label={backLabel}
              title={backLabel}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-slate-200 transition hover:bg-white/[0.12] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
          )}
          <h1 className="py-0.5 text-[26px] font-semibold leading-snug tracking-tight text-white sm:text-3xl">{title}</h1>
        </div>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
