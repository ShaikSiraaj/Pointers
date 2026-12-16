import {
  MessageSquarePlus,
  Brain,
  Radar,
  ListOrdered,
  Route,
  Lightbulb,
  CheckCircle2,
  TrendingUp,
} from "lucide-react";

const steps = [
  { label: "Collect", icon: MessageSquarePlus },
  { label: "Understand", icon: Brain },
  { label: "Detect", icon: Radar },
  { label: "Prioritize", icon: ListOrdered },
  { label: "Assign", icon: Route },
  { label: "Recommend", icon: Lightbulb },
  { label: "Resolve", icon: CheckCircle2 },
  { label: "Improve", icon: TrendingUp },
];

export default function WorkflowStrip() {
  return (
    <section className="border-y border-border bg-card/60">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <p className="text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          The continuous improvement loop
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {steps.map((step, index) => (
            <div key={step.label} className="group relative flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-primary transition-colors group-hover:border-primary/40 group-hover:bg-primary/5">
                <step.icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{step.label}</p>
                <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Step {index + 1}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}