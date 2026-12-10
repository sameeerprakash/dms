import type { ReactNode } from "react";
import { formatLongDate, greeting } from "@/lib/format";
import type { ClassSlot, OverviewData, PlannedSession, TaskSummary } from "@/types/domain";
import { AlertsPanel, FocusToday, NextUp, TodayRibbon, UpcomingDeadlines, WeekColumns, WorkloadIndicator, type StudyWindow } from "./sections";

/** The populated Overview. Purely presentational: it renders whatever the backend computed. */
export function OverviewView({
  data,
  now = new Date(),
  onToggleComplete,
  notice,
  week,
  studyWindow,
  todayClasses = [],
  weekStartsOn = 1,
}: {
  data: OverviewData;
  /** Optional callout shown under the greeting (e.g. the first-run prompt). */
  notice?: ReactNode;
  now?: Date;
  onToggleComplete?: (task: TaskSummary, completed: boolean) => void;
  /** This week's sessions, for the week columns. Falls back to today's sessions. */
  week?: PlannedSession[];
  /** Today's availability window, shaded on the ribbon. */
  studyWindow?: StudyWindow | null;
  /** Today's classes from the timetable, drawn on the ribbon. */
  todayClasses?: ClassSlot[];
  weekStartsOn?: 0 | 1;
}) {
  const firstName = data.profile.name.trim().split(/\s+/)[0] ?? "";
  const { stats } = data;
  return (
    <>
      <header className="mb-9">
        <h1 className="text-display text-[32px] font-bold sm:text-[40px]">
          {greeting(now)}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        <p className="mt-2.5 text-[15px] text-ink-muted">
          {formatLongDate(now, now)}
          {stats.total > 0 && (
            <>
              <span className="mx-2 text-ink-faint">·</span>
              <span className="tabular-nums">
                {stats.completed} of {stats.total} done
              </span>
              {stats.overdue > 0 && (
                <>
                  <span className="mx-2 text-ink-faint">·</span>
                  <span className="text-danger tabular-nums">{stats.overdue} overdue</span>
                </>
              )}
            </>
          )}
        </p>
      </header>

      {notice}

      <section aria-label="Today">
        <TodayRibbon sessions={data.today_sessions} now={now} studyWindow={studyWindow} classes={todayClasses} />
        <NextUp sessions={data.today_sessions} now={now} classes={todayClasses} />
      </section>

      <div className="mt-14 grid gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0 space-y-14">
          <FocusToday items={data.focus} now={now} onToggleComplete={onToggleComplete} />
          <AlertsPanel alerts={data.alerts} />
        </div>
        <div className="min-w-0 space-y-14">
          <WeekColumns sessions={week ?? data.today_sessions} now={now} weekStartsOn={weekStartsOn} />
          <WorkloadIndicator workload={data.workload} />
          <UpcomingDeadlines tasks={data.upcoming} now={now} />
        </div>
      </div>
    </>
  );
}
