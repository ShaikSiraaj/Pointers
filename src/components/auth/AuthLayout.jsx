import LanguageSelector from "@/components/app/LanguageSelector";
import { useLanguage } from "@/lib/LanguageContext";

// Full-screen card shared by the auth pages; it sets its own color tokens so it stays readable under any theme.
export function AuthLayout({ logoSrc = "/brand/pointers-full.png", title, subtitle, footer, children }) {
  const { t } = useLanguage();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
      <div className="fixed right-4 top-4">
        <LanguageSelector />
      </div>
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <img
            src={logoSrc}
            alt="POINTERS — Every Pointer Matters. Every Feedback Counts."
            width="768"
            height="768"
            className="mx-auto mb-4 h-40 w-40 rounded-xl object-contain"
          />
          <h1 className="text-3xl font-bold tracking-tight">{t(title)}</h1>
          {subtitle && <p className="mt-2 text-muted-foreground">{t(subtitle)}</p>}
        </div>
        <div className="rounded-2xl border border-border bg-card p-8 text-card-foreground shadow-sm">{children}</div>
        {footer && <p className="mt-6 text-center text-sm text-muted-foreground">{t(footer)}</p>}
      </div>
    </div>
  );
}
