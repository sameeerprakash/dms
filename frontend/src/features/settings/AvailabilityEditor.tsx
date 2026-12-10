import { Copy } from "lucide-react";
import type { AvailabilityInput } from "@/types/domain";
import { cn } from "@/lib/cn";
import { formatHours } from "@/lib/format";
import { Checkbox, IconButton, Input } from "@/components/ui";
import { MONDAY_FIRST, availabilityErrors, dayCapacityHours, shortTime, weeklyCapacity } from "./availability";

export function AvailabilityEditor({ value, onChange }: { value: AvailabilityInput; onChange: (next: AvailabilityInput) => void }) {
  const errors = availabilityErrors(value);
  const setDay = (weekday: number, patch: Partial<AvailabilityInput["days"][number]>) =>
    onChange({ ...value, days: value.days.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d)) });
  const copyToAll = (weekday: number) => {
    const source = value.days.find((d) => d.weekday === weekday);
    if (!source) return;
    onChange({ ...value, days: value.days.map((d) => (d.is_available ? { ...d, start_time: source.start_time, end_time: source.end_time } : d)) });
  };
  const num = (text: string) => (text === "" ? NaN : Number(text));

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          label="Session length"
          type="number"
          min={15}
          max={180}
          step={5}
          value={Number.isNaN(value.session_minutes) ? "" : value.session_minutes}
          onChange={(e) => onChange({ ...value, session_minutes: num(e.target.value) })}
          hint="Minutes of focused study"
        />
        <Input
          label="Break between sessions"
          type="number"
          min={0}
          max={60}
          step={5}
          value={Number.isNaN(value.break_minutes) ? "" : value.break_minutes}
          onChange={(e) => onChange({ ...value, break_minutes: num(e.target.value) })}
          hint="Minutes"
        />
        <Input
          label="Max study per day"
          type="number"
          min={0.5}
          max={16}
          step={0.5}
          value={Number.isNaN(value.max_daily_hours) ? "" : value.max_daily_hours}
          onChange={(e) => onChange({ ...value, max_daily_hours: num(e.target.value) })}
          hint="Hours"
        />
      </div>

      <div className="overflow-hidden rounded-[14px] bg-ink/[0.03]">
        <ul className="divide-y divide-line">
          {value.days.map((day) => {
            const hours = day.is_available
              ? dayCapacityHours(day.start_time, day.end_time, value.session_minutes || 0, value.break_minutes || 0, value.max_daily_hours || 0)
              : 0;
            return (
              <li key={day.weekday} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5", !day.is_available && "bg-surface/40")}>
                <div className="w-[104px]">
                  <Checkbox label={MONDAY_FIRST[day.weekday] ?? ""} checked={day.is_available} onChange={(checked) => setDay(day.weekday, { is_available: checked })} />
                </div>
                {day.is_available ? (
                  <>
                    <div className="flex items-center gap-1.5">
                      <div className="w-[120px]">
                        <Input hideLabel label={`${MONDAY_FIRST[day.weekday]} start`} type="time" className="px-2" value={shortTime(day.start_time)} onChange={(e) => setDay(day.weekday, { start_time: e.target.value })} />
                      </div>
                      <span className="text-ink-faint" aria-hidden>–</span>
                      <div className="w-[120px]">
                        <Input hideLabel label={`${MONDAY_FIRST[day.weekday]} end`} type="time" className="px-2" value={shortTime(day.end_time)} onChange={(e) => setDay(day.weekday, { end_time: e.target.value })} />
                      </div>
                    </div>
                    <span className="text-xs text-ink-faint tabular-nums">{formatHours(hours)}</span>
                    <IconButton icon={Copy} size="sm" label={`Use ${MONDAY_FIRST[day.weekday]}’s times for every study day`} className="ml-auto" onClick={() => copyToAll(day.weekday)} />
                  </>
                ) : (
                  <span className="text-xs text-ink-faint">No study</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <p className="text-ink-muted">
          About <span className="font-medium text-ink tabular-nums">{formatHours(weeklyCapacity(value))}</span> of study a week
        </p>
        {errors.length > 0 && (
          <ul className="text-xs text-danger" role="alert">
            {errors.slice(0, 2).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
