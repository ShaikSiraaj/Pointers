import { Check, Languages } from "lucide-react";
import { useLanguage, LANGUAGES } from "@/lib/LanguageContext";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function LanguageSelector({ compact = false }) {
  const { language, setLanguage, t } = useLanguage();
  const selected = LANGUAGES.find((item) => item.code === language);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 rounded-xl border border-border/70 bg-card px-2.5 py-1.5 text-xs font-medium shadow-sm transition-colors hover:border-primary/30 hover:bg-muted/60"
          aria-label={t("Language")}
          title={t("Language")}
        >
          <Languages className="h-3.5 w-3.5 text-primary" />
          {!compact && <span>{selected.nativeLabel}</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {LANGUAGES.map((item) => (
          <DropdownMenuItem
            key={item.code}
            onClick={() => setLanguage(item.code)}
            className="flex items-center justify-between"
          >
            <span>{item.nativeLabel}</span>
            <Check className={cn("h-4 w-4", item.code === language ? "text-primary" : "text-transparent")} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
