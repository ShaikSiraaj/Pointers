import { CheckCircle2, Percent, Star, Timer } from "lucide-react";
import StatCard from "@/components/app/StatCard";

export default function ResolutionKpis({ kpis, onSelect }) {
  const cards = [
    {
      metric: "resolved",
      label: "Resolved tickets",
      value: kpis.resolvedTickets,
      icon: CheckCircle2,
      tone: "success",
      sub: "Resolved, verified or closed",
    },
    {
      metric: "resolution-rate",
      label: "Resolution rate",
      value: `${kpis.resolutionRate}%`,
      icon: Percent,
      tone: "primary",
      sub: "Resolved share of all tickets",
    },
    {
      metric: "avg-resolution",
      label: "Avg resolution time",
      value: `${kpis.avgResolution}d`,
      icon: Timer,
      tone: "default",
      sub: "Creation to resolution",
    },
    {
      metric: "satisfaction",
      label: "Customer satisfaction",
      value: kpis.satisfaction ? `${kpis.satisfaction}/5` : "—",
      icon: Star,
      tone: "accent",
      sub: "Average rating of rated feedback",
    },
  ];

  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Resolution &amp; satisfaction</h2>
        <p className="text-[11px] text-muted-foreground">
          Calculated from your action tickets and the ratings customers left
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <StatCard
            key={card.metric}
            label={card.label}
            value={card.value}
            sub={card.sub}
            icon={card.icon}
            tone={card.tone}
            onClick={onSelect ? () => onSelect(card.metric) : undefined}
          />
        ))}
      </div>
    </section>
  );
}