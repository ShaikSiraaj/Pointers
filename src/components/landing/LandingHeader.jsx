import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/LanguageContext";
import LanguageSelector from "@/components/app/LanguageSelector";

const links = [
  { label: "Platform", href: "#features" },
  { label: "How it works", href: "#how" },
  { label: "For retail", href: "#domains" },
  { label: "Preview", href: "#preview" },
  { label: "FAQ", href: "#faq" },
];

export default function LandingHeader() {
  const { t } = useLanguage();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b transition-all duration-300",
        scrolled
          ? "border-border/80 bg-background/85 backdrop-blur-xl"
          : "border-transparent bg-transparent"
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link to="/" className="flex items-center" aria-label="POINTERS home">
          <Logo withWordmark />
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {t(link.label)}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <LanguageSelector />
          <Button asChild variant="outline" size="sm" className="font-medium">
            <Link to="/track">{t("Track feedback")}</Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="font-medium">
            <Link to="/login">{t("Login")}</Link>
          </Button>
          <Button asChild size="sm" className="rounded-full px-5">
            <Link to="/register">{t("Get started")}</Link>
          </Button>
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-foreground md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label={t("Open navigation")}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-border bg-background px-5 pb-5 pt-2 md:hidden">
          <div className="flex flex-col">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-2.5 text-sm font-medium text-muted-foreground"
              >
                {t(link.label)}
              </a>
            ))}
          </div>
          <Button asChild variant="outline" className="mt-3 w-full">
            <Link to="/track" onClick={() => setOpen(false)}>{t("Track feedback")}</Link>
          </Button>
          <div className="mt-3 flex gap-2">
            <LanguageSelector compact />
            <Button asChild variant="outline" className="flex-1">
              <Link to="/login">{t("Login")}</Link>
            </Button>
            <Button asChild className="flex-1">
              <Link to="/register">{t("Get started")}</Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}