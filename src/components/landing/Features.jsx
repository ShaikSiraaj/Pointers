import { Brain, Layers, Gauge, Radar, Route, MessagesSquare } from "lucide-react";
import Reveal from "@/components/landing/Reveal";

const features = [
  {
    icon: Brain,
    title: "Multilingual understanding",
    copy: "English, Telugu, Hindi and mixed-language feedback is detected, translated and summarised before analysis.",
  },
  {
    icon: Layers,
    title: "Multi-issue extraction",
    copy: "One message becomes many tracked issues — each with its own category, sentiment, severity and evidence.",
  },
  {
    icon: Gauge,
    title: "Explainable priority scores",
    copy: "Severity, frequency, trend strength, impact and actionability combine into a 0–100 score you can audit.",
  },
  {
    icon: Radar,
    title: "Emerging issue radar",
    copy: "Weekly complaint rates are compared against history so a spike reaches you before it becomes a crisis.",
  },
  {
    icon: Route,
    title: "Routing with accountability",
    copy: "Every actionable issue becomes an action ticket with an owner, deadline and full audit history.",
  },
  {
    icon: MessagesSquare,
    title: "Ask your own data",
    copy: "The POINTERS Assistant answers from your organisation's actual records — with the references attached.",
  },
];

export default function Features() {
  return (
    <section id="features" className="border-y border-border bg-muted/30">
      <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">Platform</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Not sentiment analysis. A feedback-to-improvement engine.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              Every layer is built to answer one question: what should the organisation fix next, and who
              owns it?
            </p>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, index) => (
            <Reveal key={feature.title} delay={(index % 3) * 0.06}>
              <div className="h-full rounded-xl border border-border bg-card p-6 transition-shadow hover:shadow-[0_18px_40px_-30px_rgba(15,26,51,0.4)]">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/10 text-accent">
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.copy}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}