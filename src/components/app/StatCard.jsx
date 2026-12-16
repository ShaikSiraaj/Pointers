import { cn } from "@/lib/utils";

const tones = {
  default: {
    chip: "bg-muted text-muted-foreground",
    value: "text-foreground",
    ring: "group-hover:border-border",
  },
  primary: {
    chip: "bg-primary/10 text-primary",
    value: "text-foreground",
    ring: "group-hover:border-primary/30",
  },
  accent: {
    chip: "bg-accent/10 text-accent",
    value: "text-foreground",
    ring: "group-hover:border-accent/30",
  },
  success: {
    chip: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    value: "text-foreground",
    ring: "group-hover:border-emerald-500/30",
  },
  warning: {
    chip: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    value: "text-foreground",
    ring: "group-hover:border-amber-500/30",
  },
  danger: {
    chip: "bg-red-500/10 text-red-600 dark:text-red-400",
    value: "text-foreground",
    ring: "group-hover:border-red-500/30",
  },
};

export default function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "default",
  variant = "compact",
  onClick,
  className,
}) {
  const style = tones[tone] || tones.default;
  const hero = variant === "hero";

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(event) => {
        if (onClick && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onClick();
        }
      }}
      className={cn(
        "group kpi-shine relative overflow-hidden rounded-xl border border-border bg-card shadow-card transition-all duration-200",
        "hover:-translate-y-0.5 hover:shadow-lift",
        hero ? "p-5" : "p-4",
        style.ring,
        onClick && "cursor-pointer",
        className
      )}
    >
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase leading-tight tracking-[0.14em] text-muted-foreground">
            {label}
          </p>
          <p
            className={cn(
              "mt-2 font-heading font-semibold leading-none tracking-tight tabular-nums",
              hero ? "text-[30px]" : "text-xl",
              style.value
            )}
          >
            {value}
          </p>
          {sub && <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-muted-foreground">{sub}</p>}
        </div>
        {Icon && (
          <span
            className={cn(
              "flex shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105",
              hero ? "h-10 w-10" : "h-8 w-8",
              style.chip
            )}
          >
            <Icon className={hero ? "h-[18px] w-[18px]" : "h-4 w-4"} strokeWidth={2} />
          </span>
        )}
      </div>
    </div>
  );
}