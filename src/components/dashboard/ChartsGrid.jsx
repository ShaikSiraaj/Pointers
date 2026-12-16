import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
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
import { CHART_COLORS } from "@/lib/ui";
import { cn } from "@/lib/utils";

const axis = {
  tickLine: false,
  axisLine: false,
  fontSize: 11,
  tick: { fontSize: 11, fill: "hsl(var(--muted-foreground))" },
  stroke: "hsl(var(--muted-foreground))",
};

const legend = { iconType: "circle", wrapperStyle: { fontSize: 11, paddingTop: 4 } };

const tooltip = {
  contentStyle: {
    borderRadius: 10,
    border: "1px solid hsl(var(--border))",
    background: "hsl(var(--popover))",
    color: "hsl(var(--popover-foreground))",
    fontSize: 12,
  },
  labelStyle: { fontSize: 11, fontWeight: 600, color: "hsl(var(--foreground))" },
  itemStyle: { fontSize: 11 },
};

function Frame({ title, subtitle, className, children, empty, height = "h-48" }) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-border bg-card p-4 shadow-card transition-shadow hover:shadow-lift",
        className
      )}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {empty ? (
        <div className={cn("flex items-center justify-center text-xs text-muted-foreground", height)}>
          No data in this period
        </div>
      ) : (
        <div className={height}>{children}</div>
      )}
    </div>
  );
}

export default function ChartsGrid({ data }) {
  const { trend, sentiment, categories, severity, departments, locations, sources, languages, ticketPerformance } = data;

  return (
    <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
      <div className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-card lg:col-span-2 xl:col-span-2">
        <div className="mb-2">
          <p className="text-sm font-semibold">Feedback trend</p>
          <p className="text-[11px] text-muted-foreground">Volume with positive and negative split</p>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trend} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
              <defs>
                <linearGradient id="totalFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={12} />
              <YAxis {...axis} width={32} allowDecimals={false} />
              <Tooltip {...tooltip} />
              <Legend {...legend} verticalAlign="top" align="right" height={24} />
              <Area
                type="monotone"
                dataKey="total"
                name="Total"
                stroke="hsl(var(--chart-1))"
                strokeWidth={2}
                fill="url(#totalFill)"
              />
              <Line
                type="monotone"
                dataKey="positive"
                name="Positive"
                stroke="hsl(var(--chart-2))"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="negative"
                name="Negative"
                stroke="hsl(var(--chart-4))"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <Frame title="Sentiment distribution" subtitle="Share of each sentiment" empty={!sentiment.length}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={sentiment}
              dataKey="value"
              nameKey="name"
              innerRadius={34}
              outerRadius={58}
              paddingAngle={2}
            >
              {sentiment.map((entry, index) => (
                <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip {...tooltip} />
            <Legend {...legend} verticalAlign="bottom" />
          </PieChart>
        </ResponsiveContainer>
      </Frame>

      <Frame title="Severity distribution" subtitle="Reported severity" empty={!severity.length}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={severity} margin={{ top: 12, right: 4, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="name" {...axis} interval={0} height={32} />
            <YAxis {...axis} width={28} allowDecimals={false} />
            <Tooltip {...tooltip} />
            <Bar dataKey="value" name="Feedback" radius={[4, 4, 0, 0]}>
              <LabelList dataKey="value" position="top" fill="hsl(var(--muted-foreground))" fontSize={10} />
              {severity.map((entry) => (
                <Cell
                  key={entry.name}
                  fill={
                    entry.name === "Critical"
                      ? "hsl(0 72% 58%)"
                      : entry.name === "High"
                      ? "hsl(28 88% 55%)"
                      : entry.name === "Medium"
                      ? "hsl(38 92% 55%)"
                      : "hsl(var(--chart-2))"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Frame>

      <Frame title="Issue categories" subtitle="Most reported" empty={!categories.length}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={categories} layout="vertical" margin={{ top: 4, right: 28, bottom: 4, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
            <XAxis type="number" {...axis} allowDecimals={false} />
            <YAxis type="category" dataKey="name" {...axis} width={112} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
            <Tooltip {...tooltip} />
            <Bar dataKey="value" name="Feedback" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]}>
              <LabelList dataKey="value" position="right" fill="hsl(var(--muted-foreground))" fontSize={10} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Frame>

      <Frame title="Department-wise complaints" subtitle="Where the work lands" empty={!departments.length}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={departments} layout="vertical" margin={{ top: 4, right: 28, bottom: 4, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
            <XAxis type="number" {...axis} allowDecimals={false} />
            <YAxis type="category" dataKey="name" {...axis} width={118} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
            <Tooltip {...tooltip} />
            <Bar dataKey="value" name="Feedback" fill="hsl(var(--chart-2))" radius={[0, 4, 4, 0]}>
              <LabelList dataKey="value" position="right" fill="hsl(var(--muted-foreground))" fontSize={10} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Frame>

      <Frame title="Location-wise feedback" subtitle="Stores and campuses" empty={!locations.length}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={locations} margin={{ top: 12, right: 4, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="name" {...axis} interval={0} height={40} tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} />
            <YAxis {...axis} width={28} allowDecimals={false} />
            <Tooltip {...tooltip} />
            <Bar dataKey="value" name="Feedback" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]}>
              <LabelList dataKey="value" position="top" fill="hsl(var(--muted-foreground))" fontSize={10} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Frame>

      <Frame title="Ticket performance" subtitle="Resolved vs opened by week" empty={!ticketPerformance.length}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={ticketPerformance} barGap={4} margin={{ top: 8, right: 4, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="label" {...axis} interval={0} height={32} />
            <YAxis {...axis} width={28} allowDecimals={false} />
            <Tooltip {...tooltip} />
            <Legend {...legend} verticalAlign="bottom" />
            <Bar dataKey="resolved" name="Resolved" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
            <Bar dataKey="opened" name="Opened" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Frame>

      <Frame title="Feedback sources" subtitle="Channel mix" empty={!sources.length}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={sources} dataKey="value" nameKey="name" outerRadius={56}>
              {sources.map((entry, index) => (
                <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip {...tooltip} />
            <Legend {...legend} verticalAlign="bottom" />
          </PieChart>
        </ResponsiveContainer>
      </Frame>

      <Frame title="Language distribution" subtitle="Detected languages" empty={!languages.length}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={languages} margin={{ top: 12, right: 8, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="name" {...axis} interval={0} height={32} />
            <YAxis {...axis} width={28} allowDecimals={false} />
            <Tooltip {...tooltip} />
            <Line
              type="monotone"
              dataKey="value"
              name="Feedback"
              stroke="hsl(var(--chart-1))"
              strokeWidth={2}
              dot={{ r: 3 }}
            >
              <LabelList dataKey="value" position="top" fill="hsl(var(--muted-foreground))" fontSize={10} />
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </Frame>
    </div>
  );
}