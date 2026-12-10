import { useEffect, useState } from "react";
import { Check, Lock, SkipForward } from "lucide-react";
import { addDays, isSameDay, startOfDay } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { WEEKDAYS_SHORT, formatTime, formatTimeRange } from "@/lib/format";
import type { Availability, ClassSlot, SemesterRef, StudySession } from "@/types/domain";
import { classMeta, classesOn, clockLabel, clockMinutes } from "@/lib/timetable";
import { toMinutes } from "@/features/settings/availability";

const HOUR_PX = 56;

/** JS getDay() (0 = Sunday) → backend weekday (0 = Monday). */
export const backendWeekday = (date: Date) => (date.getDay() + 6) % 7;

function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Visible hour range: covers every study window and session, with a little padding. */
export function hourRange(days: Date[], sessions: StudySession[], availability?: Availability, classes: ClassSlot[] = []): [number, number] {
  let start = 24;
  let end = 0;
  for (const c of classes) {
    start = Math.min(start, Math.floor(clockMinutes(c.start_time) / 60));
    end = Math.max(end, Math.ceil(clockMinutes(c.end_time) / 60));
  }
  for (const d of availability?.days ?? []) {
    if (!d.is_available) continue;
    start = Math.min(start, Math.floor(toMinutes(d.start_time) / 60));
    end = Math.max(end, Math.ceil(toMinutes(d.end_time) / 60));
  }
  for (const s of sessions) {
    const a = new Date(s.starts_at);
    const b = new Date(s.ends_at);
    if (!days.some((d) => isSameDay(d, a))) continue;
    start = Math.min(start, a.getHours());
    end = Math.max(end, isSameDay(a, b) ? Math.ceil(b.getHours() + b.getMinutes() / 60) : 24);
  }
  if (start >= end) return [8, 22];
  return [Math.max(0, start - 1), Math.min(24, end + 1)];
}

export function CalendarGrid({
  days,
  sessions,
  availability,
  classes,
  semester,
  onSelect,
}: {
  days: Date[];
  sessions: StudySession[];
  availability?: Availability;
  /** the weekly timetable; shown on the days the term is running */
  classes?: ClassSlot[];
  semester?: Pick<SemesterRef, "start_date" | "end_date"> | null;
  onSelect: (session: StudySession) => void;
}) {
  const now = useNow();
  const [from, to] = hourRange(days, sessions, availability, days.flatMap((d) => classesOn(classes, d, semester)));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const height = (to - from) * HOUR_PX;
  const wide = days.length === 1;

  const top = (date: Date) => ((date.getHours() + date.getMinutes() / 60 - from) * HOUR_PX);

  return (
    <div className="animate-rise-in overflow-hidden rounded-card bg-surface">
      <div className="grid border-b border-ink/[0.06]" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))` }}>
        <div />
        {days.map((d) => {
          const today = isSameDay(d, now);
          return (
            <div key={d.toISOString()} className="px-2 py-3 text-center">
              <p className={cn("text-[11px] font-medium", today ? "text-now" : "text-ink-faint")}>{WEEKDAYS_SHORT[d.getDay()]}</p>
              <p className={cn("mx-auto mt-1 grid size-8 place-items-center rounded-full text-[15px] font-medium tabular-nums transition-colors duration-300", today ? "bg-now text-white" : "text-ink")}>{d.getDate()}</p>
            </div>
          );
        })}
      </div>
      <div className="max-h-[640px] overflow-y-auto">
        <div className="relative grid" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))`, height }}>
          <div className="relative">
            {hours.map((h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-ink-faint tabular-nums" style={{ top: (h - from) * HOUR_PX }}>
                {h === from ? "" : `${String(h).padStart(2, "0")}:00`}
              </span>
            ))}
          </div>
          {days.map((day) => {
            const window = availability?.days.find((d) => d.weekday === backendWeekday(day));
            const mine = sessions.filter((s) => isSameDay(new Date(s.starts_at), day));
            const isToday = isSameDay(day, now);
            return (
              <div key={day.toISOString()} className="relative border-l border-ink/[0.04]">
                {hours.map((h) => (
                  <div key={h} className="absolute inset-x-0 border-t border-ink/[0.04]" style={{ top: (h - from) * HOUR_PX }} aria-hidden />
                ))}
                {window?.is_available && (
                  <div
                    aria-hidden
                    className="absolute inset-x-0 bg-now/[0.05]"
                    style={{ top: ((toMinutes(window.start_time) / 60 - from) * HOUR_PX), height: ((toMinutes(window.end_time) - toMinutes(window.start_time)) / 60) * HOUR_PX }}
                  />
                )}
                {classesOn(classes, day, semester).map((c) => {
                  const a = clockMinutes(c.start_time);
                  const b = clockMinutes(c.end_time);
                  const meta = classMeta(c);
                  return (
                    <div
                      key={c.id}
                      role="note"
                      aria-label={`Class: ${c.title}, ${clockLabel(c.start_time)} to ${clockLabel(c.end_time)}${meta ? `, ${meta}` : ""}`}
                      title={`${c.title} · ${clockLabel(c.start_time)}–${clockLabel(c.end_time)}${meta ? ` · ${meta}` : ""}`}
                      className="absolute inset-x-1 overflow-hidden rounded-[9px] bg-ink/[0.055] px-2 py-1"
                      style={{ top: (a / 60 - from) * HOUR_PX + 1, height: Math.max(((b - a) / 60) * HOUR_PX - 3, 16) }}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: c.subject ? `var(--color-subject-${c.subject.color})` : "var(--color-ink-faint)" }} />
                        <span className="truncate text-xs font-medium text-ink-muted">{c.title}</span>
                      </span>
                      {b - a >= 50 && <span className="block truncate text-[11px] text-ink-faint tabular-nums">{wide && meta ? `${clockLabel(c.start_time)} · ${meta}` : clockLabel(c.start_time)}</span>}
                    </div>
                  );
                })}
                {startOfDay(day) < startOfDay(now) && <div aria-hidden className="absolute inset-0 bg-shade" />}
                {isToday && now.getHours() >= from && now.getHours() < to && (
                  <div aria-hidden className="absolute inset-x-0 z-10 h-[2px] -translate-y-1/2 bg-now transition-[top] duration-1000 ease-linear" style={{ top: top(now) }}>
                    <span className="absolute top-1/2 -left-1 size-2.5 -translate-y-1/2 rounded-full bg-now">
                      <span className="absolute inset-0 animate-pulse-now rounded-full bg-now" />
                    </span>
                  </div>
                )}
                {mine.map((s, i) => {
                  const start = new Date(s.starts_at);
                  const end = new Date(s.ends_at);
                  const h = Math.max(((end.getTime() - start.getTime()) / 3_600_000) * HOUR_PX - 3, 16);
                  const color = s.subject ? `var(--color-subject-${s.subject.color})` : "var(--color-ink-faint)";
                  const done = s.status === "completed";
                  const skipped = s.status === "skipped";
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelect(s)}
                      aria-label={`${s.task_title}, ${formatTimeRange(start, end)}${s.status !== "planned" ? `, ${s.status}` : ""}`}
                      className={cn(
                        "pressable stagger absolute inset-x-1 z-[5] animate-rise-in overflow-hidden rounded-[9px] px-2 py-1 text-left hover:brightness-125",
                        skipped && "opacity-50",
                      )}
                      style={{
                        ["--i" as string]: i,
                        top: top(start) + 1.5,
                        height: h,
                        background: skipped ? "transparent" : `color-mix(in srgb, ${color} ${done ? "var(--mix-done)" : "20%"}, transparent)`,
                        boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} ${done ? 0 : 42}%, transparent)`,
                      }}
                    >
                      <span className="flex items-center gap-1">
                        {done && <Check className="size-3 shrink-0 text-on-solid" strokeWidth={2.5} aria-hidden />}
                        {skipped && <SkipForward className="size-3 shrink-0 text-ink-faint" aria-hidden />}
                        {s.is_locked && s.status === "planned" && <Lock className="size-3 shrink-0 text-ink-muted" aria-hidden />}
                        <span className={cn("truncate text-xs font-medium", done ? "text-on-solid" : "text-ink", skipped && "line-through")}>{s.task_title}</span>
                      </span>
                      {h > 34 && (
                        <span className={cn("block truncate text-[11px] tabular-nums", done ? "text-on-solid/70" : "text-ink-muted")}>
                          {wide ? `${formatTime(start)}–${formatTime(end)}` : formatTime(start)}
                        </span>
                      )}
                      {wide && h > 60 && <span className={cn("mt-1 line-clamp-2 block text-[11px]", done ? "text-on-solid/70" : "text-ink-muted")}>{s.explanation}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Phone layout: a simple agenda, one group per day, classes and sessions in time order. */
export function Agenda({
  days,
  sessions,
  classes,
  semester,
  onSelect,
}: {
  days: Date[];
  sessions: StudySession[];
  classes?: ClassSlot[];
  semester?: Pick<SemesterRef, "start_date" | "end_date"> | null;
  onSelect: (s: StudySession) => void;
}) {
  return (
    <div className="space-y-4">
      {days.map((day) => {
        const items = [
          ...classesOn(classes, day, semester).map((c) => ({ at: clockMinutes(c.start_time), kind: "class" as const, c })),
          ...sessions
            .filter((s) => isSameDay(new Date(s.starts_at), day))
            .map((s) => ({ at: new Date(s.starts_at).getHours() * 60 + new Date(s.starts_at).getMinutes(), kind: "session" as const, s })),
        ].sort((x, y) => x.at - y.at);
        return (
          <section key={day.toISOString()}>
            <h3 className="mb-2 px-1 text-[13px] font-semibold text-ink-muted">
              {WEEKDAYS_SHORT[day.getDay()]} {day.getDate()}
            </h3>
            {items.length === 0 ? (
              <p className="px-1 text-sm text-ink-faint">Nothing planned</p>
            ) : (
              <ul className="space-y-1.5">
                {items.map((item) => {
                  if (item.kind === "class") {
                    const c = item.c;
                    return (
                      <li key={`c${c.id}`} className="flex items-center gap-3 rounded-[14px] bg-ink/[0.04] px-4 py-2.5">
                        <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: c.subject ? `var(--color-subject-${c.subject.color})` : "var(--color-ink-faint)" }} />
                        <span className="w-24 shrink-0 text-xs text-ink-faint tabular-nums">
                          {clockLabel(c.start_time)}–{clockLabel(c.end_time)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm text-ink-muted">{c.title}</span>
                        {c.room && <span className="shrink-0 text-xs text-ink-faint">{c.room}</span>}
                      </li>
                    );
                  }
                  const s = item.s;
                  const start = new Date(s.starts_at);
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(s)}
                        className="pressable flex w-full items-center gap-3 rounded-[14px] bg-surface px-4 py-3 text-left hover:bg-hover"
                      >
                        <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: s.subject ? `var(--color-subject-${s.subject.color})` : "var(--color-ink-faint)" }} />
                        <span className="w-24 shrink-0 text-xs text-ink-muted tabular-nums">{formatTimeRange(start, new Date(s.ends_at))}</span>
                        <span className={cn("min-w-0 flex-1 truncate text-sm", s.status !== "planned" && "text-ink-faint line-through")}>{s.task_title}</span>
                        {s.is_locked && <Lock className="size-3.5 text-ink-faint" aria-hidden />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export const weekDays = (start: Date) => Array.from({ length: 7 }, (_, i) => addDays(start, i));
