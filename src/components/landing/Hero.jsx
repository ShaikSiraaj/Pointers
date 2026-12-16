import { Link } from "@tanstack/react-router";
import { ArrowRight, Languages, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { severityBadge, sentimentBadge, cn } from "@/lib/ui";

const issues = [
  {
    category: "Staff Behaviour",
    sentiment: "Positive",
    severity: "Low",
    department: "Store Operations",
    action: "Recognise the team for helpful service",
  },
  {
    category: "Billing Delay",
    sentiment: "Negative",
    severity: "Medium",
    department: "Store Operations",
    action: "Investigate queue times, add a counter at peak hours",
  },
  {
    category: "Expired Products",
    sentiment: "Negative",
    severity: "High",
    department: "Quality Assurance",
    action: "Inspect reported inventory and remove expired stock",
  },
];

export default function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 hero-grid" />
      <div className="pointer-events-none absolute left-1/2 top-[-18rem] h-[32rem] w-[52rem] -translate-x-1/2 rounded-full bg-primary/10 blur-[120px]" />

      <div className="relative mx-auto grid max-w-7xl gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:pb-28 lg:pt-20">
        <div className="animate-rise">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Feedback intelligence for retail &amp; education
          </span>

          <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-[3.6rem]">
            Turn Every Feedback into{" "}
            <span className="relative whitespace-nowrap">
              <span className="relative z-10 text-primary">Meaningful Action.</span>
              <span className="absolute inset-x-0 bottom-1 z-0 h-2.5 rounded-full bg-accent/20" />
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            An AI-powered feedback intelligence platform for smarter retail operations and better
            educational experiences.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="rounded-full px-6">
              <Link to="/register">
                Get started <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full px-6">
              <Link to="/login">Login</Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="rounded-full px-5 text-muted-foreground">
              <a href="#preview">Explore demo</a>
            </Button>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Languages className="h-4 w-4 text-accent" /> English · తెలుగు · हिन्दी · mixed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-accent" /> Organization-level data isolation
            </span>
          </div>
        </div>

        <div className="relative">
          <div className="absolute -inset-4 rounded-[28px] bg-gradient-to-br from-primary/15 via-transparent to-accent/15 blur-xl" />
          <div className="relative rounded-2xl border border-border bg-card p-5 shadow-[0_24px_60px_-24px_rgba(15,26,51,0.28)]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Live analysis
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" /> AI engine
              </span>
            </div>

            <blockquote className="mt-4 rounded-xl border border-border bg-muted/50 p-4 text-sm leading-relaxed text-foreground">
              “The staff are friendly, but billing takes 30 minutes and some milk packets are
              expired.”
              <footer className="mt-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Store feedback · Telugu → English
              </footer>
            </blockquote>

            <div className="mt-4 space-y-2.5">
              {issues.map((issue, index) => (
                <div
                  key={issue.category}
                  className="animate-rise rounded-xl border border-border bg-background p-3.5"
                  style={{ animationDelay: `${index * 120 + 120}ms` }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{issue.category}</span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        sentimentBadge(issue.sentiment)
                      )}
                    >
                      {issue.sentiment}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        severityBadge(issue.severity)
                      )}
                    >
                      {issue.severity}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{issue.department}</span> ·{" "}
                    {issue.action}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-primary px-4 py-3 text-primary-foreground">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] opacity-70">
                  Priority score
                </p>
                <p className="font-heading text-lg font-semibold">82 · Critical</p>
              </div>
              <p className="max-w-[10rem] text-right text-[11px] leading-snug opacity-80">
                Routed to Quality Assurance with an action ticket
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}