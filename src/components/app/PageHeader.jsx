import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/LanguageContext";

export default function PageHeader({ title, description, actions, eyebrow, children }) {
  const { t } = useLanguage();
  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">{t(eyebrow)}</p>
        )}
        <h1 className="font-heading text-[22px] font-semibold leading-tight tracking-tight text-foreground sm:text-[26px]">
          {t(title)}
        </h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">{t(description)}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children }) {
  return (
    <div className={cn("rounded-xl border border-border bg-card shadow-card", className)}>{children}</div>
  );
}

export function CardHeader({ title, subtitle, actions, className }) {
  const { t } = useLanguage();
  return (
    <div className={cn("flex items-start justify-between gap-3 border-b border-border px-5 py-4", className)}>
      <div>
        <h3 className="text-sm font-semibold text-foreground">{t(title)}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{t(subtitle)}</p>}
      </div>
      {actions}
    </div>
  );
}