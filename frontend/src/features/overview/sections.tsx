/**
 * Overview sections. Each is a pure function of backend data: no numbers are computed or
 * invented here beyond formatting and laying out what the backend returned.
 */
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { AlertTriangle, ArrowRight, Check, CircleAlert, Info, Target } from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, isSameDay, startOfWeek } from "@/lib/calendar";
import { formatHours, formatTime, WEEKDAYS_SHORT } from "@/lib/format";
import { classMeta, clockLabel, clockMinutes } from "@/lib/timetable";
import type { AcademicAlert, ClassSlot, FocusItem, PlannedSession, TaskSummary, WorkloadLevel, WorkloadSnapshot } from "@/types/domain";
import { EmptyState, Panel, Skeleton } from "@/components/ui";
import { TaskRow } from "@/components/task/TaskRow";
import { DeadlineLabel } from "@/components/task/TaskParts";

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();
const toMinutes = (time: string) => {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 60 + Number(m);
};
const subjectVar = (s: PlannedSession) => (s.subject ? `var(--color-subject-${s.subject.color})` : "var(--color-ink-faint)");
const hoursOf = (s: PlannedSession) => (new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 3_600_000;
const atClock = (day: Date, time: string) => {
  const d = new Date(day);
  d.setHours(0, clockMinutes(time), 0, 0);
  return d;
};
const stagger = (i: number) => ({ ["--i" as string]: i }) as CSSProperties;

const LINK = "group flex shrink-0 items-center gap-1 whitespace-nowrap text-[13px] text-ink-muted transition-colors duration-200 hover:text-ink";
const LinkArrow = () => <ArrowRight className="size-3.5 transition-transform duration-300 ease-[var(--ease-out)] group-hover:translate-x-0.5" aria-hidden />;

// ---------------------------------------------------------------------------------------------
// Today: the day drawn as time, with the present moving through it.

export interface StudyWindow {
  start_time: string;
  end_time: string;
}

export function TodayRibbon({
  sessions,
  now,
  studyWindow,
  classes = [],
}: {
  sessions: PlannedSession[];
  now: Date;
  studyWindow?: StudyWindow | null;
  /** today's classes, already filtered to this date */
  classes?: ClassSlot[];
}) {
  const nowMin = minutesOf(now);
  const starts = [...sessions.map((s) => minutesOf(new Date(s.starts_at))), ...classes.map((c) => clockMinutes(c.start_time))];
  const ends = [...sessions.map((s) => minutesOf(new Date(s.ends_at)) || 24 * 60), ...classes.map((c) => clockMinutes(c.end_time))];
  const win = studyWindow ? [toMinutes(studyWindow.start_time), toMinutes(studyWindow.end_time)] : null;
  // Frame the part of the day that matters: your study window, your sessions and now, an hour either side.
  const lo = Math.min(nowMin, ...(win ? [win[0]!] : []), ...starts);
  const hi = Math.max(nowMin, ...(win ? [win[1]!] : []), ...ends);
  let from = Math.max(0, Math.floor((lo - 60) / 60) * 60);
  let to = Math.min(24 * 60, Math.ceil((hi + 60) / 60) * 60);
  while (to - from < 6 * 60) {
    if (from > 0) from -= 60;
    if (to - from < 6 * 60 && to < 24 * 60) to += 60;
  }
  const span = to - from;
  const pct = (m: number) => `${((Math.min(Math.max(m, from), to) - from) / span) * 100}%`;
  const width = (a: number, b: number) => `${((Math.min(b, to) - Math.max(a, from)) / span) * 100}%`;
  const step = span > 14 * 60 ? 3 : span > 8 * 60 ? 2 : 1;
  const ticks: number[] = [];
  for (let m = from; m <= to; m += 60) ticks.push(m);

  return (
    <div className="relative h-[118px] animate-reveal-x overflow-hidden rounded-card bg-surface">
      {/* hour grid */}
      {ticks.map((m) => (
        <span key={m} aria-hidden className="absolute top-0 bottom-7 w-px bg-ink/[0.04]" style={{ left: pct(m) }} />
      ))}
      {/* the hours you said you'd study */}
      {win && win[1]! > win[0]! && (
        <span aria-hidden className="absolute top-0 bottom-7 bg-now/[0.07]" style={{ left: pct(win[0]!), width: width(win[0]!, win[1]!) }} />
      )}
      {/* time already gone */}
      <span aria-hidden className="absolute top-0 bottom-7 left-0 bg-shade transition-[width] duration-1000 ease-linear" style={{ width: pct(nowMin) }} />

      {/* classes: fixed, so drawn quietly — a neutral block with the subject as a dot */}
      {classes.length > 0 && (
        <ol aria-label="Today's classes" className="absolute inset-x-0 top-4 bottom-11">
          {classes.map((c, i) => {
            const a = clockMinutes(c.start_time);
            const b = clockMinutes(c.end_time);
            const live = a <= nowMin && nowMin < b;
            const meta = classMeta(c);
            return (
              <li
                key={c.id}
                title={`${c.title} · ${clockLabel(c.start_time)}–${clockLabel(c.end_time)}${meta ? ` · ${meta}` : ""}`}
                aria-label={`Class, ${clockLabel(c.start_time)} to ${clockLabel(c.end_time)}: ${c.title}${live ? ", happening now" : ""}`}
                className={cn(
                  "stagger absolute inset-y-0 flex animate-rise-in flex-col justify-between overflow-hidden rounded-[11px] bg-ink/[0.055] px-2 py-2",
                  live && "ring-1 ring-now/50",
                )}
                style={{ ...stagger(i), left: pct(a), width: `calc(${width(a, b)} - 3px)` }}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: c.subject ? `var(--color-subject-${c.subject.color})` : "var(--color-ink-faint)" }} />
                  <span className="truncate text-[12px] leading-tight font-medium text-ink">{c.title}</span>
                </span>
                <span className="truncate text-[10.5px] text-ink-faint tabular-nums">{clockLabel(c.start_time)}</span>
              </li>
            );
          })}
        </ol>
      )}

      {/* sessions */}
      <ol aria-label="Today's study sessions" className="absolute inset-x-0 top-4 bottom-11">
        {sessions.map((s, i) => {
          const start = new Date(s.starts_at);
          const end = new Date(s.ends_at);
          const a = minutesOf(start);
          const b = minutesOf(end) || 24 * 60;
          const done = s.status === "completed";
          const skipped = s.status === "skipped";
          const live = s.status === "planned" && start <= now && now < end;
          const color = subjectVar(s);
          const style: CSSProperties = {
            ...stagger(i),
            left: pct(a),
            width: `calc(${width(a, b)} - 3px)`,
            background: skipped ? "transparent" : `color-mix(in srgb, ${color} ${done ? "var(--mix-done)" : "22%"}, transparent)`,
            boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} ${done ? 0 : skipped ? 30 : 45}%, transparent)`,
          };
          return (
            <li
              key={s.id}
              title={`${s.task_title} · ${formatTime(start)}–${formatTime(end)}`}
              aria-label={`${formatTime(start)} to ${formatTime(end)}: ${s.task_title}${done ? ", done" : skipped ? ", skipped" : live ? ", happening now" : ""}`}
              className="stagger absolute inset-y-0 flex animate-rise-in flex-col justify-between overflow-hidden rounded-[11px] px-2.5 py-2"
              style={style}
            >
              <span className={cn("truncate text-[12.5px] leading-tight font-medium", done ? "text-on-solid" : "text-ink", skipped && "text-ink-faint line-through")}>
                {s.task_title}
              </span>
              <span className={cn("flex items-center gap-1 truncate text-[11px] tabular-nums", done ? "text-on-solid/75" : "text-ink-muted")}>
                {done && <Check className="size-3 shrink-0" strokeWidth={2.5} aria-hidden />}
                {formatTime(start)}
              </span>
            </li>
          );
        })}
      </ol>

      {/* hour labels */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-7">
        {ticks
          .filter((m) => (m / 60) % step === 0 && m !== from && m !== to && Math.abs(m - nowMin) > span * 0.05)
          .map((m) => (
            <span key={m} className="absolute top-1.5 -translate-x-1/2 text-[11px] text-ink-faint tabular-nums" style={{ left: pct(m) }}>
              {String(m / 60).padStart(2, "0")}:00
            </span>
          ))}
      </div>

      {/* now */}
      {nowMin >= from && nowMin <= to && (
        <div aria-hidden className="absolute inset-y-0 animate-fade-in transition-[left] duration-1000 ease-linear [animation-delay:650ms]" style={{ left: pct(nowMin) }}>
          <span className="absolute top-2.5 bottom-7 left-0 w-[2px] -translate-x-1/2 rounded-full bg-now" />
          <span className="absolute top-1.5 left-0 size-2.5 -translate-x-1/2 rounded-full bg-now">
            <span className="absolute inset-0 animate-pulse-now rounded-full bg-now" />
          </span>
          <span className="absolute bottom-1 left-0 -translate-x-1/2 rounded-full bg-now px-1.5 py-px text-[10.5px] font-semibold text-white tabular-nums">
            {formatTime(now)}
          </span>
        </div>
      )}
    </div>
  );
}

/** The one thing to do next, in a sentence: the session or class you're in, or what comes next. */
export function NextUp({ sessions, now, classes = [] }: { sessions: PlannedSession[]; now: Date; classes?: ClassSlot[] }) {
  const nowMin = minutesOf(now);
  const live = sessions.find((s) => s.status === "planned" && new Date(s.starts_at) <= now && now < new Date(s.ends_at));
  const inClass = classes.find((c) => clockMinutes(c.start_time) <= nowMin && nowMin < clockMinutes(c.end_time));
  const nextSession = sessions.find((s) => s.status === "planned" && new Date(s.starts_at) > now);
  const nextClass = classes.find((c) => clockMinutes(c.start_time) > nowMin);
  const done = sessions.filter((s) => s.status === "completed").reduce((h, s) => h + hoursOf(s), 0);
  const total = sessions.filter((s) => s.status !== "skipped").reduce((h, s) => h + hoursOf(s), 0);
  const until = (mins: number, at: string) => (mins < 60 ? `in ${mins} min` : `at ${at}`);

  let line: ReactNode;
  if (live) {
    const left = Math.max(1, Math.round((new Date(live.ends_at).getTime() - now.getTime()) / 60_000));
    line = (
      <>
        <span className="font-medium text-now">Now</span> <span className="text-ink-faint">·</span> {live.task_title}{" "}
        <span className="text-ink-faint">· {left} min left</span>
      </>
    );
  } else if (inClass) {
    const meta = classMeta(inClass);
    line = (
      <>
        <span className="font-medium text-now">In class</span> <span className="text-ink-faint">·</span> {inClass.title}{" "}
        <span className="text-ink-faint">
          · until {clockLabel(inClass.end_time)}
          {meta && ` · ${meta}`}
        </span>
      </>
    );
  } else if (nextSession && (!nextClass || new Date(nextSession.starts_at) < atClock(now, nextClass.start_time))) {
    const mins = Math.round((new Date(nextSession.starts_at).getTime() - now.getTime()) / 60_000);
    line = (
      <>
        <span className="font-medium text-ink-muted">Next</span> <span className="text-ink-faint">·</span> {nextSession.task_title}{" "}
        <span className="text-ink-faint">· {until(mins, formatTime(new Date(nextSession.starts_at)))}</span>
      </>
    );
  } else if (nextClass) {
    const mins = clockMinutes(nextClass.start_time) - nowMin;
    line = (
      <>
        <span className="font-medium text-ink-muted">Next class</span> <span className="text-ink-faint">·</span> {nextClass.title}{" "}
        <span className="text-ink-faint">
          · {until(mins, clockLabel(nextClass.start_time))}
          {nextClass.room && ` · ${nextClass.room}`}
        </span>
      </>
    );
  } else if (sessions.length > 0) {
    line = <span className="text-ink-muted">That's today's plan finished.</span>;
  } else {
    line = (
      <span className="text-ink-muted">
        {classes.length > 0 ? "Classes are done for today, and no study is planned. " : "Nothing planned today. "}
        <Link to="/planner" className="text-accent-ink underline-offset-4 hover:underline">
          Open the planner
        </Link>
      </span>
    );
  }

  return (
    <div className="mt-3.5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-1 text-[14px]">
      <p className="min-w-0 truncate text-ink">{line}</p>
      {total > 0 && (
        <p className="text-[13px] text-ink-faint tabular-nums">
          {formatHours(done)} of {formatHours(total)} done today
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Focus

export function FocusToday({
  items,
  now,
  onToggleComplete,
}: {
  items: FocusItem[];
  now?: Date;
  onToggleComplete?: (task: TaskSummary, completed: boolean) => void;
}) {
  return (
    <Panel
      title="Focus"
      description="Ranked by deadline, slack and what each task unlocks."
      bodyClassName="p-1.5"
      action={
        <Link to="/tasks" className={LINK}>
          All tasks <LinkArrow />
        </Link>
      }
    >
      {items.length === 0 ? (
        <EmptyState compact icon={Target} title="Nothing urgent today" description="No task is close enough to its deadline to need you today. A good day to get ahead." />
      ) : (
        <ol>
          {items.map((item, index) => (
            <li key={item.task.id} className="stagger animate-rise-in [&+&]:border-t [&+&]:border-ink/[0.05]" style={stagger(index)}>
              <TaskRow task={item.task} now={now} reasons={item.reasons} onToggleComplete={onToggleComplete} />
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------------------------
// This week: every session as a block of its subject's colour, stacked by day.

export function WeekColumns({ sessions, now, weekStartsOn = 1 }: { sessions: PlannedSession[]; now: Date; weekStartsOn?: 0 | 1 }) {
  const start = startOfWeek(now, weekStartsOn);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const byDay = days.map((d) =>
    sessions.filter((s) => s.status !== "skipped" && isSameDay(new Date(s.starts_at), d)).sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
  );
  const totals = byDay.map((list) => list.reduce((h, s) => h + hoursOf(s), 0));
  const done = byDay.flat().filter((s) => s.status === "completed").reduce((h, s) => h + hoursOf(s), 0);
  const planned = totals.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...totals);

  return (
    <Panel title="This week" description={planned > 0 ? `${formatHours(done)} done of ${formatHours(planned)} planned` : "No sessions planned yet"}>
      <ul className="grid grid-cols-7 items-end gap-2" aria-label="Planned study by day">
        {days.map((d, i) => {
          const today = isSameDay(d, now);
          const list = byDay[i]!;
          const name = WEEKDAYS_SHORT[d.getDay()]!;
          return (
            <li key={d.toISOString()} aria-label={`${name}: ${formatHours(totals[i]!)} planned`} className="flex flex-col items-center">
              <span aria-hidden className={cn("mb-2 h-4 text-[11px] tabular-nums", totals[i] ? "text-ink-muted" : "invisible")}>
                {Math.round(totals[i]! * 10) / 10}
              </span>
              <div className="flex h-[132px] w-full max-w-[30px] flex-col justify-end rounded-[9px] bg-ink/[0.045]">
                <div className="stagger flex origin-bottom animate-grow-y flex-col-reverse gap-[3px]" style={{ ...stagger(i), height: `${(totals[i]! / max) * 100}%` }}>
                  {list.map((s) => (
                    <span
                      key={s.id}
                      title={`${s.task_title} · ${formatHours(hoursOf(s))}`}
                      className="min-h-[3px] w-full rounded-[7px]"
                      style={{
                        flex: `${hoursOf(s)} 1 0`,
                        background: s.status === "completed" ? subjectVar(s) : `color-mix(in srgb, ${subjectVar(s)} 32%, transparent)`,
                      }}
                    />
                  ))}
                </div>
              </div>
              <span aria-hidden className={cn("mt-2.5 text-[12px] font-medium", today ? "text-now" : "text-ink-faint")}>
                {name.slice(0, 1)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 flex items-center gap-4 text-[11.5px] text-ink-faint">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-[3px] bg-ink-muted" /> Done
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-[3px] bg-ink-muted/35" /> Planned
        </span>
        <span className="ml-auto">Hours · colours are subjects</span>
      </p>
    </Panel>
  );
}

// ---------------------------------------------------------------------------------------------
// Workload: needed against available, on one scale.

const WORKLOAD_COPY: Record<WorkloadLevel, { label: string; text: string; fill: string }> = {
  light: { label: "Light", text: "text-ok", fill: "bg-ok" },
  balanced: { label: "Balanced", text: "text-accent-ink", fill: "bg-now" },
  heavy: { label: "Heavy", text: "text-warn", fill: "bg-warn" },
  overloaded: { label: "Overloaded", text: "text-danger", fill: "bg-danger" },
};

export function WorkloadIndicator({ workload }: { workload: WorkloadSnapshot }) {
  const { label, text, fill } = WORKLOAD_COPY[workload.level];
  const scale = Math.max(workload.required_hours, workload.available_hours, 1);
  const spare = workload.available_hours - workload.required_hours;
  const rows = [
    { name: "Needed", hours: workload.required_hours, cls: fill },
    { name: "Available", hours: workload.available_hours, cls: "bg-ink/20" },
  ];

  return (
    <Panel
      title="Workload"
      description={`Next ${workload.horizon_days} days`}
      action={
        <Link to="/workload" className={LINK}>
          Details <LinkArrow />
        </Link>
      }
    >
      <p className={cn("text-display text-[26px] font-semibold", text)}>{label}</p>
      <dl className="mt-4 space-y-3.5">
        {rows.map((row, i) => (
          <div key={row.name}>
            <div className="mb-1.5 flex justify-between text-[12.5px]">
              <dt className="text-ink-muted">{row.name}</dt>
              <dd className="text-ink tabular-nums">{formatHours(row.hours)}</dd>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-ink/[0.06]">
              <div className={cn("stagger h-full origin-left animate-grow-x rounded-full", row.cls)} style={{ ...stagger(i * 3), width: `${(row.hours / scale) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-[13px] leading-relaxed text-ink-muted">
        {spare >= 0 ? (
          <>
            <span className="text-ink tabular-nums">{formatHours(spare)}</span> of study time to spare.
          </>
        ) : (
          <>
            <span className="text-danger tabular-nums">{formatHours(-spare)}</span> more work than your study hours allow.
          </>
        )}
      </p>
    </Panel>
  );
}

// ---------------------------------------------------------------------------------------------
// Deadlines as a timeline

export function UpcomingDeadlines({ tasks, now }: { tasks: TaskSummary[]; now?: Date }) {
  return (
    <Panel title="Deadlines">
      {tasks.length === 0 ? (
        <p className="text-[13px] text-ink-muted">No upcoming deadlines.</p>
      ) : (
        <ol className="relative">
          <span aria-hidden className="absolute top-3 bottom-3 left-[3.5px] w-px bg-ink/[0.08]" />
          {tasks.map((task, i) => (
            <li key={task.id} className="stagger relative flex animate-rise-in gap-4 py-2" style={stagger(i)}>
              <span
                aria-hidden
                className="relative mt-[6px] size-2 shrink-0 rounded-full ring-4 ring-surface"
                style={{ background: task.subject ? `var(--color-subject-${task.subject.color})` : "var(--color-ink-faint)" }}
              />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[13.5px] leading-snug text-ink">{task.title}</span>
                <DeadlineLabel deadline={task.deadline} now={now} className="mt-0.5 block" />
              </span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------------------------
// Alerts (only shown when there is something to say)

const ALERT_ICONS = {
  critical: <CircleAlert className="size-4 text-danger" strokeWidth={1.75} aria-hidden />,
  warning: <AlertTriangle className="size-4 text-warn" strokeWidth={1.75} aria-hidden />,
  info: <Info className="size-4 text-accent-ink" strokeWidth={1.75} aria-hidden />,
};

export function AlertsPanel({ alerts }: { alerts: AcademicAlert[] }) {
  if (alerts.length === 0) return null;
  return (
    <Panel title="Heads-up" bodyClassName="p-1.5">
      <ul>
        {alerts.map((alert, i) => (
          <li key={alert.id} className="stagger flex animate-rise-in gap-3 px-3.5 py-3 [&+&]:border-t [&+&]:border-ink/[0.05]" style={stagger(i)}>
            <span className="mt-0.5">{ALERT_ICONS[alert.level]}</span>
            <div className="min-w-0">
              <p className="text-[13.5px] text-ink">{alert.title}</p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-muted">{alert.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function OverviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading overview">
      <Skeleton className="mb-3 h-10 w-80" />
      <Skeleton className="mb-9 h-4 w-60" />
      <Skeleton className="h-[118px] rounded-card" />
      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Skeleton className="h-96 rounded-card" />
        <div className="space-y-10">
          <Skeleton className="h-56 rounded-card" />
          <Skeleton className="h-44 rounded-card" />
        </div>
      </div>
    </div>
  );
}
