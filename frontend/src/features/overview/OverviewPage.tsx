import { useMemo } from "react";
import { Link } from "react-router";
import { ListPlus } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { addDays, startOfWeek } from "@/lib/calendar";
import { endpoints } from "@/lib/endpoints";
import { useAction, useAvailability, useClasses, useOverview, useProfile, useSessions } from "@/lib/queries";
import { classesOn } from "@/lib/timetable";
import { useNow } from "@/hooks/useNow";
import { Page } from "@/components/layout/Page";
import { ErrorState } from "@/components/ui";
import { OverviewView } from "./OverviewView";
import { OverviewSkeleton } from "./sections";

export function OverviewPage() {
  const now = useNow();
  const overview = useOverview();
  const profile = useProfile();
  const availability = useAvailability();
  const classes = useClasses();
  const weekStartsOn = profile.data?.week_starts_on ?? 1;
  const dayKey = now.toDateString();
  // Stable per day, so the week query key doesn't change every time the clock ticks.
  const weekStart = useMemo(() => startOfWeek(new Date(dayKey), weekStartsOn), [dayKey, weekStartsOn]);
  const week = useSessions(weekStart, addDays(weekStart, 7));
  const complete = useAction(({ id, completed }: { id: number; completed: boolean }) => endpoints.setCompleted(id, completed), {
    success: (task) => (task.status === "completed" ? `Done: ${task.title}` : `Reopened: ${task.title}`),
  });

  const today = availability.data?.days.find((d) => d.weekday === (now.getDay() + 6) % 7);
  const studyWindow = today?.is_available ? today : null;
  const todayClasses = useMemo(() => classesOn(classes.data, new Date(dayKey), profile.data?.semester), [classes.data, dayKey, profile.data?.semester]);

  return (
    <Page>
      {overview.isPending ? (
        <OverviewSkeleton />
      ) : overview.error ? (
        <ErrorState title="Couldn’t load your overview" message={errorMessage(overview.error)} onRetry={() => void overview.refetch()} />
      ) : (
        <OverviewView
          data={overview.data}
          now={now}
          week={week.data}
          studyWindow={studyWindow}
          todayClasses={todayClasses}
          weekStartsOn={weekStartsOn}
          notice={overview.data.stats.total === 0 ? <FirstRunNotice /> : undefined}
          onToggleComplete={(task, completed) => complete.mutate({ id: task.id, completed })}
        />
      )}
    </Page>
  );
}

function FirstRunNotice() {
  return (
    <div className="mb-8 flex animate-rise-in flex-col gap-4 rounded-card bg-now/[0.08] p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-[15px] font-semibold tracking-tight">Add your first deadline</p>
        <p className="mt-1 text-sm text-ink-muted">Focus, the plan and your workload are all worked out from your tasks.</p>
      </div>
      <Link
        to="/tasks?new=1"
        className="pressable inline-flex h-9 items-center gap-2 self-start rounded-full bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover sm:self-auto"
      >
        <ListPlus className="size-4" aria-hidden /> Add a task
      </Link>
    </div>
  );
}
