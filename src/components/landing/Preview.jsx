import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Radar, TicketCheck } from "lucide-react";
import Reveal from "@/components/landing/Reveal";
import { CHART_COLORS } from "@/lib/ui";
import { cn } from "@/lib/utils";

const trend = [
  { day: "Mon", retail: 18, education: 12 },
  { day: "Tue", retail: 24, education: 15 },
  { day: "Wed", retail: 21, education: 19 },
  { day: "Thu", retail: 32, education: 16 },
  { day: "Fri", retail: 38, education: 22 },
  { day: "Sat", retail: 44, education: 18 },
  { day: "Sun", retail: 30, education: 14 },
];

const sentiment = [
  { name: "Positive", value: 54 },
  { name: "Neutral", value: 18 },
  { name: "Negative", value: 23 },
  { name: "Mixed", value: 5 },
];

const tickets = [
  { week: "W1", resolved: 14, open: 5 },
  { week: "W2", resolved: 18, open: 7 },
  { week: "W3", resolved: 22, open: 6 },
  { week: "W4", resolved: 26, open: 9 },
];

const emerging = [
  { week: "W1", billing: 2 },
  { week: "W2", billing: 3 },
  { week: "W3", billing: 4 },
  { week: "W4", billing: 12 },
  { week: "W5", billing: 25 },
];

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "resolution", label: "Resolution" },
  { id: "emerging", label: "Emerging" },
];

function ChartFrame({ children, className }) {
  return (
    <div className={cn("rounded-xl border border-border bg-card p-4", className)}>{children}</div>
  );
}

export default function Preview() {
  const [tab, setTab] = useState("overview");
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (
    <section id="preview" className="border-y border-border bg-[hsl(222_60%_13%)] py-20 text-white lg:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Reveal>
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-300">
                Interactive dashboard preview
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                The command centre your teams will actually open.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/60">
                Illustrative preview data. Inside the app, every number is calculated from your stored
                feedback, issues and tickets.
              </p>
            </div>
            <div className="inline-flex rounded-full border border-white/15 bg-white/5 p-1">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                    tab === item.id ? "bg-white text-[hsl(222_60%_13%)]" : "text-white/70 hover:text-white"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-4 lg:grid-cols-3">
          <ChartFrame className="lg:col-span-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-foreground">
                {tab === "overview" ? "Feedback volume" : tab === "resolution" ? "Ticket throughput" : "Billing complaints by week"}
              </p>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                <ArrowUpRight className="h-3.5 w-3.5" /> last 7 weeks
              </span>
            </div>
            <div className="mt-3 h-64">
              {mounted && tab === "overview" && (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trend}>
                    <defs>
                      <linearGradient id="retailFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="hsl(243 65% 58%)" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="hsl(243 65% 58%)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="hsl(var(--muted-foreground))" width={28} />
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                    <Area type="monotone" dataKey="retail" stroke="hsl(243 65% 58%)" strokeWidth={2} fill="url(#retailFill)" />
                    <Area type="monotone" dataKey="education" stroke="hsl(174 68% 40%)" strokeWidth={2} fillOpacity={0} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
              {mounted && tab === "resolution" && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tickets} barGap={6}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="week" tickLine={false} axisLine={false} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="hsl(var(--muted-foreground))" width={28} />
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="resolved" fill="hsl(174 68% 40%)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="open" fill="hsl(38 92% 55%)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
              {mounted && tab === "emerging" && (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={emerging}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="week" tickLine={false} axisLine={false} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="hsl(var(--muted-foreground))" width={28} />
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                    <Line type="monotone" dataKey="billing" stroke="hsl(0 72% 58%)" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </ChartFrame>

          <div className="grid gap-4">
            <ChartFrame>
              <p className="text-sm font-medium text-foreground">Sentiment mix</p>
              <div className="mt-1 h-36">
                {mounted && (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={sentiment} dataKey="value" innerRadius={34} outerRadius={56} paddingAngle={2}>
                        {sentiment.map((entry, index) => (
                          <Cell key={entry.name} fill={CHART_COLORS[index]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {sentiment.map((entry, index) => (
                  <span key={entry.name} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS[index] }} />
                    {entry.name}
                  </span>
                ))}
              </div>
            </ChartFrame>

            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center gap-2 text-teal-300">
                <Radar className="h-4 w-4" />
                <p className="text-xs font-semibold uppercase tracking-[0.14em]">Emerging alert</p>
              </div>
              <p className="mt-2 text-sm font-medium text-white">Billing delay · Store #12</p>
              <p className="mt-1 text-xs leading-relaxed text-white/60">
                12 complaints this week against a 3.0 weekly baseline · confidence 0.91
              </p>
              <div className="mt-3 flex items-center gap-2 text-[11px] text-white/70">
                <TicketCheck className="h-3.5 w-3.5" /> Routed to Store Operations
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}