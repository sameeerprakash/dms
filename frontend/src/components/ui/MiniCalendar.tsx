import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  addDays,
  addMonths,
  dateKey,
  isSameDay,
  isSameMonth,
  monthGrid,
  startOfWeek,
  weekdayOrder,
  type WeekStart,
} from "@/lib/calendar";
import { formatLongDate, MONTHS, WEEKDAYS_SHORT } from "@/lib/format";
import { IconButton } from "./Button";

export interface MiniCalendarProps {
  value: Date | null;
  onChange: (date: Date) => void;
  /** Days that have something on them (date keys from `dateKey`), shown as a dot. */
  markers?: ReadonlySet<string>;
  weekStartsOn?: WeekStart;
  /** Injected for tests; defaults to the real current date. */
  today?: Date;
  className?: string;
}

/**
 * Month calendar for picking a day. Keyboard: arrows move by day/week, Home/End to week
 * start/end, PageUp/PageDown by month, Enter/Space selects. One tab stop (roving tabindex).
 */
export function MiniCalendar({
  value,
  onChange,
  markers,
  weekStartsOn = 1,
  today = new Date(),
  className,
}: MiniCalendarProps) {
  const [focused, setFocused] = useState<Date>(value ?? today);
  const [view, setView] = useState<Date>(new Date((value ?? today).getFullYear(), (value ?? today).getMonth(), 1));
  const keyboardMoved = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!keyboardMoved.current) return;
    keyboardMoved.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${dateKey(focused)}"]`)?.focus();
  }, [focused, view]);

  const moveFocus = (next: Date) => {
    keyboardMoved.current = true;
    setFocused(next);
    if (!isSameMonth(next, view)) setView(new Date(next.getFullYear(), next.getMonth(), 1));
  };

  const changeMonth = (delta: number) => {
    const nextView = addMonths(view, delta);
    setView(nextView);
    if (!isSameMonth(focused, nextView)) setFocused(nextView);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const weekStart = startOfWeek(focused, weekStartsOn);
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      Home: () => weekStart,
      End: () => addDays(weekStart, 6),
      PageUp: () => new Date(focused.getFullYear(), focused.getMonth() - 1, Math.min(focused.getDate(), 28)),
      PageDown: () => new Date(focused.getFullYear(), focused.getMonth() + 1, Math.min(focused.getDate(), 28)),
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      moveFocus(move());
    }
  };

  const grid = monthGrid(view.getFullYear(), view.getMonth(), weekStartsOn);

  return (
    <div className={cn("w-full max-w-[300px] select-none", className)}>
      <div className="mb-2 flex items-center justify-between">
        <p className="pl-1 text-sm font-medium" aria-live="polite">
          {MONTHS[view.getMonth()]} {view.getFullYear()}
        </p>
        <div className="flex">
          <IconButton icon={ChevronLeft} label="Previous month" size="sm" onClick={() => changeMonth(-1)} />
          <IconButton icon={ChevronRight} label="Next month" size="sm" onClick={() => changeMonth(1)} />
        </div>
      </div>

      <div ref={gridRef} role="grid" aria-label={`${MONTHS[view.getMonth()]} ${view.getFullYear()}`} onKeyDown={onKeyDown}>
        <div role="row" className="grid grid-cols-7">
          {weekdayOrder(weekStartsOn).map((d) => (
            <span key={d} role="columnheader" aria-label={WEEKDAYS_SHORT[d]} className="py-1 text-center text-[11px] text-ink-faint">
              {WEEKDAYS_SHORT[d]!.slice(0, 2)}
            </span>
          ))}
        </div>
        {grid.map((week) => (
          <div role="row" key={dateKey(week[0]!)} className="grid grid-cols-7">
            {week.map((day) => {
              const key = dateKey(day);
              const inMonth = isSameMonth(day, view);
              const selected = value !== null && isSameDay(day, value);
              const isToday = isSameDay(day, today);
              const marked = markers?.has(key) ?? false;
              return (
                <div role="gridcell" key={key} aria-selected={selected} className="flex justify-center py-0.5">
                  <button
                    type="button"
                    data-day={key}
                    tabIndex={isSameDay(day, focused) ? 0 : -1}
                    onClick={() => {
                      setFocused(day);
                      if (!inMonth) setView(new Date(day.getFullYear(), day.getMonth(), 1));
                      onChange(day);
                    }}
                    aria-label={`${formatLongDate(day, today)}${isToday ? ", today" : ""}${marked ? ", has items" : ""}`}
                    aria-current={isToday ? "date" : undefined}
                    className={cn(
                      "relative grid size-8 place-items-center rounded-md text-[13px] tabular-nums transition-colors",
                      selected
                        ? "bg-accent font-medium text-white"
                        : isToday
                          ? "font-medium text-accent-ink hover:bg-hover"
                          : inMonth
                            ? "text-ink hover:bg-hover"
                            : "text-ink-faint/60 hover:bg-hover",
                    )}
                  >
                    {day.getDate()}
                    {marked && (
                      <span
                        aria-hidden
                        className={cn("absolute bottom-1 size-1 rounded-full", selected ? "bg-white" : "bg-accent")}
                      />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
