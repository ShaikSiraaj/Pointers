import { Store, GraduationCap, Check } from "lucide-react";
import Reveal from "@/components/landing/Reveal";

const domains = [
  {
    icon: Store,
    title: "Retail Stores & Chains",
    copy: "One engine for every counter, aisle and warehouse — from a single store to a multi-city chain.",
    points: [
      "Product quality, pricing, billing and refund issues",
      "Store cleanliness, infrastructure and staff behaviour",
      "Supply chain, inventory and delivery signals",
    ],
    categories: ["Product Quality", "Billing & Payment", "Staff Behaviour", "Store Cleanliness", "Delivery", "Inventory"],
  },
  {
    icon: GraduationCap,
    title: "Schools, Colleges & Universities",
    copy: "Hear students, parents and faculty clearly — and route sensitive concerns to the right people only.",
    points: [
      "Teaching quality, curriculum and examination issues",
      "Laboratories, library, Wi-Fi and hostel facilities",
      "Confidential grievances with restricted visibility",
    ],
    categories: ["Teaching Quality", "Examination Issues", "Laboratory Facilities", "Hostel Facilities", "Transportation", "Confidential Grievances"],
  },
];

export default function Domains() {
  return (
    <section id="domains" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
      <Reveal>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">Two domains, one engine</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Configured for your world, not a generic survey tool.
        </h2>
      </Reveal>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        {domains.map((domain, index) => (
          <Reveal key={domain.title} delay={index * 0.08}>
            <div className="group h-full rounded-2xl border border-border bg-card p-7 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_24px_50px_-30px_rgba(15,26,51,0.35)]">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <domain.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-xl font-semibold">{domain.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{domain.copy}</p>
              <ul className="mt-5 space-y-2.5">
                {domain.points.map((point) => (
                  <li key={point} className="flex gap-2.5 text-sm text-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    {point}
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap gap-1.5">
                {domain.categories.map((category) => (
                  <span
                    key={category}
                    className="rounded-md border border-border bg-muted/60 px-2 py-1 text-[11px] font-medium text-muted-foreground"
                  >
                    {category}
                  </span>
                ))}
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}