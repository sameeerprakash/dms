import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { AlertTriangle, Gauge, Lightbulb } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { errorMessage } from "@/lib/api";
import { useWorkload } from "@/lib/queries";
import { formatHours, formatShortDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Page, PageHeader } from "@/components/layout/Page";
import { EmptyState, ErrorState, Panel, Skeleton } from "@/components/ui";
import { SubjectTag } from "@/components/task/TaskParts";
import { CATEGORIES, CATEGORY_LABELS, type WorkloadData, type WorkloadLevel } from "@/types/domain";

// One restrained palette: accent for "needed", neutral for "available", subject colours only by subject.
const C = {
  required: "var(--color-now)",
  available: "var(--color-ink-faint)",
  planned: "var(--color-ok)",
  grid: "var(--color-line)",
  axis: "var(--color-ink-faint)",
};
const CATEGORY_COLORS = ["var(--color-subject-1)", "var(--color-subject-2)", "var(--color-subject-3)", "var(--color-subject-4)", "var(--color-subject-5)", "var(--color-subject-8)"];

const axis = { stroke: C.axis, fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltip = {
  contentStyle: {
    background: "color-mix(in srgb, var(--color-raised) 92%, transparent)",
    border: "none",
    borderRadius: 12,
    boxShadow: "var(--shadow-pop)",
    backdropFilter: "blur(16px)",
    padding: "8px 12px",
    fontSize: 12,
    color: "var(--color-ink)",
  },
  labelStyle: { color: "var(--color-ink-muted)", marginBottom: 4 },
  itemStyle: { padding: 0 },
  cursor: { fill: "color-mix(in srgb, var(--color-ink) 4%, transparent)" },
  formatter: (value: unknown) => (typeof value === "number" ? formatHours(value) : String(value)),
};

const LEVEL: Record<WorkloadLevel, { label: string; tone: "ok" | "accent" | "warn" | "danger"; text: string }> = {
  light: { label: "Light", tone: "ok", text: "Plenty of room. A good time to get ahead." },
  balanced: { label: "Balanced", tone: "accent", text: "Demanding but doable with steady sessions." },
  heavy: { label: "Heavy", tone: "warn", text: "Little slack: skipped sessions will hurt." },
  overloaded: { label: "Overloaded", tone: "danger", text: "More work than study time. Something has to give." },
};

export function WorkloadPage() {
  const workload = useWorkload();
  return (
    <Page width="wide">
      <PageHeader title="Workload" description="How much is on your plate, measured against the study time you actually have." />
      {workload.isPending ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[92px] rounded-card" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-card" />
        </div>
      ) : workload.error ? (
        <ErrorState message={errorMessage(workload.error)} onRetry={() => void workload.refetch()} />
      ) : workload.data.by_subject.length === 0 ? (
        <EmptyState
          icon={Gauge}
          title="No workload to measure yet"
          description="Add tasks with estimates and deadlines; this page compares them with your study availability."
          action={<Link to="/tasks?new=1" className="pressable inline-flex h-9 items-center rounded-full bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover">Add a task</Link>}
        />
      ) : (
        <WorkloadView data={workload.data} />
      )}
    </Page>
  );
}

const LEVEL_TEXT: Record<WorkloadData["totals"]["level"], string> = {
  light: "text-ok",
  balanced: "text-accent-ink",
  heavy: "text-warn",
  overloaded: "text-danger",
};
const LEVEL_FILL: Record<WorkloadData["totals"]["level"], string> = {
  light: "bg-ok",
  balanced: "bg-now",
  heavy: "bg-warn",
  overloaded: "bg-danger",
};

function WorkloadView({ data }: { data: WorkloadData }) {
  const t = data.totals;
  const level = LEVEL[t.level];
  const pressure = t.pressure;
  const now = new Date();
  const pressureData = data.pressure_points.map((p) => ({
    name: formatShortDate(new Date(p.deadline), now),
    title: p.title,
    Needed: p.required_hours,
    Available: p.available_hours,
  }));
  const weekData = data.weeks.map((w) => ({ name: w.label, "Due that week": w.required_hours, Available: w.available_hours, Planned: w.planned_hours }));
  const deadlineData = data.weeks.map((w) => ({ name: w.label, ...Object.fromEntries(CATEGORIES.map((c) => [CATEGORY_LABELS[c], w.by_category[c] ?? 0])) }));
  const usedCategories = CATEGORIES.filter((c) => data.weeks.some((w) => (w.by_category[c] ?? 0) > 0));
  const subjects = data.by_subject.filter((s) => s.pending_hours > 0);
  const historyData = data.history.map((h) => ({ name: h.label, Studied: h.logged_hours, completed: h.completed_tasks }));

  return (
    <div className="space-y-14">
      <section aria-label="Summary" className="grid animate-rise-in items-end gap-x-14 gap-y-8 pb-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <p className="text-display text-[56px] font-semibold tabular-nums sm:text-[72px]">{formatHours(t.pending_hours)}</p>
          <p className="mt-3 max-w-[38ch] text-[15px] leading-relaxed text-ink-muted">
            of work left, with <span className="text-ink tabular-nums">{formatHours(t.available_hours)}</span> of study time before your last deadline.
            {t.overdue_count > 0 && (
              <>
                {" "}
                <span className="text-danger">
                  {t.overdue_count} overdue ({formatHours(t.overdue_hours)}).
                </span>
              </>
            )}
          </p>
        </div>
        <div>
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <p className="text-[15px] font-semibold tracking-tight">Next {t.horizon_days} days</p>
            <p className="text-[13px] text-ink-muted">
              <span className={cn("font-semibold tabular-nums", LEVEL_TEXT[t.level])}>{pressure === null ? "—" : `${Math.round(pressure * 100)}%`}</span> of your time
              is needed · <span className={LEVEL_TEXT[t.level]}>{level.label}</span>
            </p>
          </div>
          <dl className="space-y-3.5">
            {[
              { name: "Needed", hours: t.horizon_required_hours, cls: LEVEL_FILL[t.level] },
              { name: "Available", hours: t.horizon_available_hours, cls: "bg-ink/20" },
            ].map((row, i) => (
              <div key={row.name} className="grid grid-cols-[84px_minmax(0,1fr)_64px] items-center gap-3">
                <dt className="text-[13px] text-ink-muted">{row.name}</dt>
                <div className="h-2.5 overflow-hidden rounded-full bg-ink/[0.06]">
                  <div
                    className={cn("stagger h-full origin-left animate-grow-x rounded-full", row.cls)}
                    style={{ ["--i" as string]: i * 3, width: `${(row.hours / Math.max(t.horizon_required_hours, t.horizon_available_hours, 1)) * 100}%` }}
                  />
                </div>
                <dd className="text-right text-[13px] text-ink tabular-nums">{formatHours(row.hours)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="grid gap-x-10 gap-y-14 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Needed vs available, deadline by deadline"
          description="For each upcoming deadline: total work due by then, against study time you have until then. Where the blue line passes the grey one, no schedule can fit everything."
        >
          {pressureData.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-faint">No upcoming deadlines.</p>
          ) : (
            <ChartBox>
              <AreaChart data={pressureData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="name" {...axis} minTickGap={16} />
                <YAxis {...axis} unit=" h" width={52} />
                <Tooltip {...tooltip} labelFormatter={(_, p) => (p?.[0]?.payload as { title?: string } | undefined)?.title ?? ""} />
                <Area type="stepAfter" dataKey="Available" stroke={C.available} fill={C.available} fillOpacity={0.08} strokeWidth={1.5} />
                <Area type="stepAfter" dataKey="Needed" stroke={C.required} fill={C.required} fillOpacity={0.12} strokeWidth={2} />
                <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "var(--color-ink-muted)" }} />
              </AreaChart>
            </ChartBox>
          )}
        </Panel>

        <Panel title="Status">
          <div className="space-y-4">
            <div>
              <p className={cn("text-display text-[24px] font-semibold", LEVEL_TEXT[t.level])}>{level.label}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">{level.text}</p>
            </div>
            {data.warnings.length > 0 && (
              <ul className="space-y-3">
                {data.warnings.map((w) => (
                  <li key={w.title} className="flex gap-2">
                    <AlertTriangle className={cn("mt-0.5 size-4 shrink-0", w.level === "critical" ? "text-danger" : "text-warn")} aria-hidden />
                    <div>
                      <p className="text-sm font-medium">{w.title}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">{w.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {data.suggestions.length > 0 && (
              <div className="border-t border-line pt-3">
                <h3 className="mb-2 text-xs font-medium text-ink-faint">What would help</h3>
                <ul className="space-y-3">
                  {data.suggestions.map((s) => (
                    <li key={s.title} className="flex gap-2">
                      <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                      <div>
                        <p className="text-sm">{s.title}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">{s.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Panel>
      </div>

      <div className="grid gap-x-10 gap-y-14 lg:grid-cols-2">
        <Panel title="Week by week" description="Work due each week, study time that week, and what the planner has booked.">
          <ChartBox>
            <BarChart data={weekData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={2}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="name" {...axis} />
              <YAxis {...axis} unit=" h" width={52} />
              <Tooltip {...tooltip} />
              <Bar dataKey="Due that week" fill={C.required} radius={[3, 3, 0, 0]} maxBarSize={18} />
              <Bar dataKey="Available" fill={C.available} fillOpacity={0.5} radius={[3, 3, 0, 0]} maxBarSize={18} />
              <Bar dataKey="Planned" fill={C.planned} radius={[3, 3, 0, 0]} maxBarSize={18} />
              <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
            </BarChart>
          </ChartBox>
        </Panel>

        <Panel title="Deadlines per week" description="Open tasks due each week, by type.">
          {usedCategories.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-faint">No deadlines in the next six weeks.</p>
          ) : (
            <ChartBox>
              <BarChart data={deadlineData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="name" {...axis} />
                <YAxis {...axis} allowDecimals={false} width={40} />
                <Tooltip {...tooltip} formatter={(v: unknown) => String(v)} />
                {usedCategories.map((c) => (
                  <Bar key={c} dataKey={CATEGORY_LABELS[c]} stackId="due" fill={CATEGORY_COLORS[CATEGORIES.indexOf(c)]} maxBarSize={28} />
                ))}
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} />
              </BarChart>
            </ChartBox>
          )}
        </Panel>

        <Panel title="By subject" description="Hours of work still open in each subject.">
          {subjects.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-faint">Nothing open.</p>
          ) : (
            <ChartBox height={Math.max(160, subjects.length * 40)}>
              <BarChart data={subjects.map((s) => ({ name: s.subject?.name ?? "No subject", hours: s.pending_hours, color: s.subject ? `var(--color-subject-${s.subject.color})` : C.available }))} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} horizontal={false} />
                <XAxis type="number" {...axis} unit=" h" />
                <YAxis type="category" dataKey="name" {...axis} width={120} />
                <Tooltip {...tooltip} />
                <Bar dataKey="hours" name="Open work" radius={[0, 3, 3, 0]} maxBarSize={18}>
                  {subjects.map((s, i) => (
                    <Cell key={i} fill={s.subject ? `var(--color-subject-${s.subject.color})` : C.available} />
                  ))}
                </Bar>
              </BarChart>
            </ChartBox>
          )}
        </Panel>

        <Panel title="Recent weeks" description="Study time you logged (including completed planner sessions).">
          <ChartBox>
            <BarChart data={historyData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="name" {...axis} />
              <YAxis {...axis} unit=" h" width={52} />
              <Tooltip {...tooltip} />
              <Bar dataKey="Studied" fill={C.planned} radius={[3, 3, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartBox>
        </Panel>
      </div>

      <div className="grid gap-x-10 gap-y-14 lg:grid-cols-2">
        <Panel title="Overdue work">
          {data.overdue.length === 0 ? (
            <p className="text-sm text-ink-faint">Nothing overdue.</p>
          ) : (
            <ul className="divide-y divide-line/60">
              {data.overdue.map((o) => (
                <li key={o.task_id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{o.title}</span>
                  {o.subject && <span className="hidden text-xs sm:inline"><SubjectTag subject={o.subject} /></span>}
                  <span className="text-xs text-danger tabular-nums">{o.days_overdue === 0 ? "today" : `${o.days_overdue}d late`}</span>
                  <span className="w-14 text-right text-xs text-ink-muted tabular-nums">{formatHours(o.remaining_hours)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Estimates vs reality">
          {data.estimate_accuracy ? (
            <div className="space-y-2 text-sm">
              <p>
                Across <span className="font-medium">{data.estimate_accuracy.tasks}</span> finished task{data.estimate_accuracy.tasks === 1 ? "" : "s"} with logged time, you spent{" "}
                <span className="font-medium tabular-nums">{formatHours(data.estimate_accuracy.actual_hours)}</span> against{" "}
                <span className="font-medium tabular-nums">{formatHours(data.estimate_accuracy.estimated_hours)}</span> estimated.
              </p>
              <p className="text-ink-muted">
                {data.estimate_accuracy.ratio > 1.05
                  ? `Tasks take about ${data.estimate_accuracy.ratio.toFixed(2)}× your estimate.`
                  : data.estimate_accuracy.ratio < 0.95
                    ? `You finish in about ${data.estimate_accuracy.ratio.toFixed(2)}× your estimate.`
                    : "Your estimates are on the mark."}
              </p>
            </div>
          ) : (
            <p className="text-sm text-ink-faint">Finish a task with logged time to compare estimates with reality.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

function ChartBox({ children, height = 260 }: { children: ReactNode; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children as ReactElement}
      </ResponsiveContainer>
    </div>
  );
}
