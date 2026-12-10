import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatHours } from "@/lib/format";
import { CATEGORY_LABELS, type TaskSummary } from "@/types/domain";
import { Checkbox } from "@/components/ui";
import { DeadlineLabel, PriorityMark, SubjectTag } from "./TaskParts";

export interface TaskRowProps {
  task: TaskSummary;
  now?: Date;
  /** Omit to render the row read-only (no completion control). */
  onToggleComplete?: (task: TaskSummary, completed: boolean) => void;
  /** Why this task matters right now, shown as small tags (used by "Your focus today"). */
  reasons?: string[];
  /** Trailing controls, e.g. a <Menu>. */
  actions?: ReactNode;
  /** Extra items for the meta line, e.g. logged time or a "blocked" badge. */
  meta?: ReactNode;
  className?: string;
}

export function TaskRow({ task, now, onToggleComplete, reasons, actions, meta, className }: TaskRowProps) {
  const completed = task.status === "completed";
  return (
    <div className={cn("group flex min-w-0 items-start gap-3.5 rounded-[14px] px-3.5 py-3 transition-colors duration-200 hover:bg-ink/[0.03]", className)}>
      {onToggleComplete && (
        <Checkbox
          shape="round"
          hideLabel
          label={completed ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`}
          checked={completed}
          onChange={(next) => onToggleComplete(task, next)}
          className="mt-0.5"
        />
      )}

      <div className="min-w-0 flex-1">
        {/* Phones: deadline + priority wrap onto their own line so the title keeps the full width. */}
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <p
            className={cn(
              "line-clamp-2 w-full min-w-0 text-[15px] leading-snug tracking-[-0.01em] break-words transition-colors duration-300 sm:w-auto sm:flex-1",
              completed ? "text-ink-faint line-through decoration-ink-faint/60" : "text-ink",
            )}
          >
            {task.title}
          </p>
          <div className="flex shrink-0 items-center gap-3 sm:pt-0.5">
            <DeadlineLabel deadline={task.deadline} now={now} completed={completed} />
            <PriorityMark priority={task.priority} />
          </div>
        </div>

        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-faint">
          {task.subject && (
            <>
              <span className="min-w-0 text-ink-muted">
                <SubjectTag subject={task.subject} />
              </span>
              <span aria-hidden>·</span>
            </>
          )}
          <span>{CATEGORY_LABELS[task.category]}</span>
          <span aria-hidden>·</span>
          <span>{formatHours(task.estimated_hours)} est.</span>
          {meta}
        </div>

        {reasons && reasons.length > 0 && (
          <p className="mt-1.5 text-[12.5px] text-ink-muted">
            <span className="sr-only">Why this is in focus: </span>
            {reasons.map((reason, i) => (
              <span key={reason}>
                {i > 0 && <span className="mx-1.5 text-ink-faint">·</span>}
                <span className={i === 0 ? "text-accent-ink" : undefined}>{reason}</span>
              </span>
            ))}
          </p>
        )}
      </div>

      {actions && <div className="-my-0.5 shrink-0">{actions}</div>}
    </div>
  );
}
