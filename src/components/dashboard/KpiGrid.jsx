import { AlertTriangle, Frown, ListChecks, MessagesSquare, Minus, Radar, Smile, TicketCheck } from "lucide-react";
import StatCard from "@/components/app/StatCard";

export default function KpiGrid({ kpis, onSelect }) {
  const hero = [
    {
      metric: "total",
      label: "Total feedback",
      value: kpis.total,
      icon: MessagesSquare,
      tone: "primary",
      sub: "Submissions in the selected period",
    },
    {
      metric: "actionable",
      label: "Actionable issues",
      value: kpis.actionable,
      icon: ListChecks,
      tone: "accent",
      sub: "Require a decision or fix",
    },
    {
      metric: "open-tickets",
      label: "Open tickets",
      value: kpis.openTickets,
      icon: TicketCheck,
      tone: "warning",
      sub: "Waiting in the resolution queue",
    },
    {
      metric: "critical",
      label: "Critical",
      value: kpis.critical,
      icon: AlertTriangle,
      tone: "danger",
      sub: "Safety or severe complaints",
    },
  ];

  const compact = [
    { metric: "positive", label: "Positive", value: kpis.positive, icon: Smile, tone: "success" },
    { metric: "negative", label: "Negative", value: kpis.negative, icon: Frown, tone: "danger" },
    { metric: "neutral", label: "Neutral", value: kpis.neutral + kpis.mixed, icon: Minus, tone: "default" },
    { metric: "emerging", label: "Emerging", value: kpis.emerging, icon: Radar, tone: "warning" },
  ];

  const select = (card) => (onSelect ? () => onSelect(card.metric) : undefined);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {hero.map((card) => (
          <StatCard
            key={card.metric}
            label={card.label}
            value={card.value}
            sub={card.sub}
            icon={card.icon}
            tone={card.tone}
            variant="hero"
            onClick={select(card)}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {compact.map((card) => (
          <StatCard
            key={card.metric}
            label={card.label}
            value={card.value}
            icon={card.icon}
            tone={card.tone}
            onClick={select(card)}
          />
        ))}
      </div>
    </div>
  );
}