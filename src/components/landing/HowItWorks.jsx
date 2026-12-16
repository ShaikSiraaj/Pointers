import Reveal from "@/components/landing/Reveal";

const steps = [
  {
    title: "Collect from anywhere",
    copy: "Public forms, QR codes, in-store kiosks, call transcripts, CSV imports and staff submissions land in one inbox.",
  },
  {
    title: "Understand the person",
    copy: "Language detection, translation, summary and sentiment — with the original words preserved as evidence.",
  },
  {
    title: "Extract every issue",
    copy: "Each distinct complaint or compliment is stored separately, so nothing hides inside a long message.",
  },
  {
    title: "Detect what is emerging",
    copy: "Complaint rates are compared with history to surface spikes early, with confidence and supporting records.",
  },
  {
    title: "Prioritize with reasons",
    copy: "A transparent score ranks issues, and safety-critical reports bypass scoring for immediate human review.",
  },
  {
    title: "Route and recommend",
    copy: "Issues are assigned to the responsible department with an immediate action, a long-term fix and a deadline.",
  },
  {
    title: "Resolve and verify",
    copy: "Department owners work the ticket through to resolution; managers verify before it closes.",
  },
  {
    title: "Improve, measurably",
    copy: "Resolution rate, time-to-fix and satisfaction feed reports the leadership team can act on.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
      <Reveal>
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">How it works</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            From a single comment to a verified fix.
          </h2>
        </div>
      </Reveal>

      <div className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <Reveal key={step.title} delay={(index % 4) * 0.05}>
            <div className="relative border-t border-border pt-5">
              <span className="absolute -top-px left-0 h-px w-10 bg-primary" />
              <p className="font-mono text-xs font-semibold text-primary">
                {String(index + 1).padStart(2, "0")}
              </p>
              <h3 className="mt-2 text-base font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.copy}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}