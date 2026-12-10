import { useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { useAction, useAvailability, useClasses, useProfile, useSessions } from "@/lib/queries";
import { addDays, startOfDay, startOfWeek, type WeekStart } from "@/lib/calendar";
import { MONTHS_SHORT, formatHours, formatLongDate } from "@/lib/format";
import { BREAKPOINTS, useMediaQuery } from "@/hooks/useMediaQuery";
import { Page, PageHeader } from "@/components/layout/Page";
import { Button, ErrorState, IconButton, SegmentedControl, Skeleton } from "@/components/ui";
import type { SchedulePreview, StudySession } from "@/types/domain";
import { Agenda, CalendarGrid, weekDays } from "./CalendarGrid";
import { PreviewModal } from "./PreviewModal";
import { AddSessionModal, SessionModal } from "./SessionModals";

type Mode = "day" | "week";

export function PlannerPage() {
  const profile = useProfile();
  const weekStart = (profile.data?.week_starts_on ?? 1) as WeekStart;
  const [mode, setMode] = useState<Mode>("week");
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [selected, setSelected] = useState<StudySession | null>(null);
  const [adding, setAdding] = useState(false);
  const [preview, setPreview] = useState<SchedulePreview | null>(null);
  const isTablet = useMediaQuery(BREAKPOINTS.tablet);

  const days = mode === "week" ? weekDays(startOfWeek(anchor, weekStart)) : [anchor];
  const rangeStart = days[0]!;
  const rangeEnd = addDays(days[days.length - 1]!, 1);
  const sessions = useSessions(rangeStart, rangeEnd);
  const availability = useAvailability();
  const classes = useClasses();

  const generate = useAction(() => endpoints.previewSchedule(), { errorTitle: "Couldn’t generate a plan" });
  const runGenerate = () => generate.mutate(undefined, { onSuccess: setPreview });

  const step = (dir: -1 | 1) => setAnchor((d) => addDays(d, dir * (mode === "week" ? 7 : 1)));
  const planned = (sessions.data ?? []).filter((s) => s.status !== "skipped");
  const plannedHours = planned.reduce((sum, s) => sum + (new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 3_600_000, 0);
  const doneHours = planned.filter((s) => s.status === "completed").reduce((sum, s) => sum + (new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 3_600_000, 0);

  const title =
    mode === "day"
      ? formatLongDate(anchor)
      : (() => {
          const a = days[0]!;
          const b = days[6]!;
          return a.getMonth() === b.getMonth()
            ? `${a.getDate()}–${b.getDate()} ${MONTHS_SHORT[a.getMonth()]}`
            : `${a.getDate()} ${MONTHS_SHORT[a.getMonth()]} – ${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}`;
        })();

  return (
    <Page width="wide">
      <PageHeader
        title="Planner"
        description="Generated around your deadlines, dependencies and study windows. Move anything — your changes are kept."
        actions={
          <>
            <Button icon={CalendarPlus} onClick={() => setAdding(true)}>
              Add session
            </Button>
            <Button variant="primary" icon={Sparkles} onClick={runGenerate} loading={generate.isPending}>
              Generate plan
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label={mode === "week" ? "Previous week" : "Previous day"} onClick={() => step(-1)} />
          <IconButton icon={ChevronRight} label={mode === "week" ? "Next week" : "Next day"} onClick={() => step(1)} />
          <Button size="sm" variant="ghost" onClick={() => setAnchor(startOfDay(new Date()))}>
            Today
          </Button>
        </div>
        <h2 className="text-[15px] font-medium tabular-nums" aria-live="polite">
          {title}
        </h2>
        <p className="text-xs text-ink-faint tabular-nums">
          {formatHours(plannedHours)} planned{doneHours > 0 && ` · ${formatHours(doneHours)} done`}
        </p>
        <div className="ml-auto">
          <SegmentedControl label="View" value={mode} onChange={setMode} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }]} />
        </div>
      </div>

      {sessions.isPending ? (
        <Skeleton className="h-[560px] rounded-card" />
      ) : sessions.error ? (
        <ErrorState message={errorMessage(sessions.error)} onRetry={() => void sessions.refetch()} />
      ) : (
        <>
          {sessions.data.length === 0 && (
            <div className="mb-5 flex animate-rise-in flex-col gap-2 rounded-card bg-now/[0.08] px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
              <p className="text-ink-muted">No study sessions {mode === "week" ? "this week" : "on this day"}. Generate a plan to fill your study windows.</p>
              <Button size="sm" variant="primary" icon={Sparkles} onClick={runGenerate} loading={generate.isPending}>
                Generate plan
              </Button>
            </div>
          )}
          {isTablet || mode === "day" ? (
            <CalendarGrid days={days} sessions={sessions.data} availability={availability.data} classes={classes.data} semester={profile.data?.semester} onSelect={setSelected} />
          ) : (
            <Agenda days={days} sessions={sessions.data} classes={classes.data} semester={profile.data?.semester} onSelect={setSelected} />
          )}
          <p className="mt-3 text-xs text-ink-faint">Grey blocks are your classes; shaded bands are your study windows. Plans come from a heuristic scheduler: realistic and constraint-checked, not a proven optimum.</p>
        </>
      )}

      {selected && <SessionModal session={selected} onClose={() => setSelected(null)} />}
      {adding && (
        <AddSessionModal
          initial={(() => {
            const d = new Date();
            d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
            return d;
          })()}
          onClose={() => setAdding(false)}
        />
      )}
      {preview && <PreviewModal key={preview.run_id} preview={preview} onClose={() => setPreview(null)} onRegenerate={runGenerate} regenerating={generate.isPending} />}
    </Page>
  );
}
