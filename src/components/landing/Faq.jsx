import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import Reveal from "@/components/landing/Reveal";

const faqs = [
  {
    q: "How is this different from a survey or sentiment tool?",
    a: "Sentiment tools tell you whether people are happy. POINTERS extracts each individual issue, scores how urgent it is, routes it to the department that owns it, and tracks the fix until a manager verifies it. Every insight has a ticket behind it.",
  },
  {
    q: "Can one piece of feedback contain several issues?",
    a: "Yes. A single message is split into separate tracked issues — for example a compliment about staff, a billing delay and expired stock — each with its own category, severity, department and recommended action.",
  },
  {
    q: "Which languages are supported?",
    a: "Feedback is accepted in English, Telugu, Hindi and mixed-language text. The detected language, the original words and an English translation are all stored together so evidence is never lost.",
  },
  {
    q: "How are emerging issues detected?",
    a: "Complaint counts per location and category are compared with historical weekly rates. When current volume rises sharply and at least two distinct feedback records support it, an alert is raised with a confidence score and the supporting references.",
  },
  {
    q: "Can we keep confidential student or employee grievances private?",
    a: "Yes. Anonymous submissions hide submitter identity, sensitive categories can be restricted to authorised personnel, and access is enforced by organization-level rules in the backend rather than by hiding buttons.",
  },
  {
    q: "Can we connect our own machine learning model?",
    a: "The platform supports a built-in AI engine, an external Python/FastAPI model, or a hybrid of both. The external option stays labelled as not connected until a valid endpoint is configured and successfully tested.",
  },
];

export default function Faq() {
  return (
    <section id="faq" className="border-t border-border bg-muted/30">
      <div className="mx-auto max-w-4xl px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">FAQ</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Questions, answered.</h2>
        </Reveal>
        <Reveal delay={0.05}>
          <Accordion type="single" collapsible className="mt-8 rounded-xl border border-border bg-card px-5">
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.q} value={`item-${index}`} className="border-b last:border-b-0">
                <AccordionTrigger className="py-4 text-left text-sm font-medium hover:no-underline">
                  {faq.q}
                </AccordionTrigger>
                <AccordionContent className="pb-4 text-sm leading-relaxed text-muted-foreground">
                  {faq.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </div>
    </section>
  );
}