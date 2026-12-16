import { Clock, Eye, Layers, ShieldCheck } from "lucide-react";
import Reveal from "@/components/landing/Reveal";

const benefits = [
  {
    icon: Eye,
    title: "See problems before they spread",
    copy: "Trend detection on complaint rates gives managers a warning window instead of a post-mortem.",
  },
  {
    icon: Clock,
    title: "Cut the time to a fix",
    copy: "Automatic routing, deadlines and overdue tracking remove the manual triage that slows teams down.",
  },
  {
    icon: Layers,
    title: "One picture across locations",
    copy: "Compare stores, campuses and departments on the same definitions, so decisions are consistent.",
  },
  {
    icon: ShieldCheck,
    title: "Protect the people who speak up",
    copy: "Anonymous submission, masked contact details and restricted access to confidential grievances.",
  },
];

export default function Benefits() {
  return (
    <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
      <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <Reveal>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">Benefits</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Feedback stops being a report nobody reads.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            POINTERS closes the loop between what people tell you and what your organisation actually
            changes — with evidence attached at every step.
          </p>
        </Reveal>
        <div className="grid gap-5 sm:grid-cols-2">
          {benefits.map((benefit, index) => (
            <Reveal key={benefit.title} delay={index * 0.06}>
              <div className="rounded-xl border border-border bg-card p-6">
                <benefit.icon className="h-5 w-5 text-primary" />
                <h3 className="mt-4 text-base font-semibold">{benefit.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{benefit.copy}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}