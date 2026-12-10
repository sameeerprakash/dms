/** Small building blocks for showing tasks consistently across Overview, Tasks and Planner. */
import { cn } from "@/lib/cn";
import { describeDeadline } from "@/lib/format";
import { PRIORITY_LABELS, type Priority, type SubjectColor, type SubjectRef } from "@/types/domain";

const SUBJECT_BG: Record<SubjectColor, string> = {
  1: "bg-subject-1",
  2: "bg-subject-2",
  3: "bg-subject-3",
  4: "bg-subject-4",
  5: "bg-subject-5",
  6: "bg-subject-6",
  7: "bg-subject-7",
  8: "bg-subject-8",
};

export function SubjectDot({ color, className }: { color: SubjectColor; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", SUBJECT_BG[color], className)} />;
}

export function SubjectTag({ subject }: { subject: SubjectRef }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <SubjectDot color={subject.color} />
      <span className="truncate">{subject.name}</span>
    </span>
  );
}

/** Four bars, filled up to the priority level. Colour only reinforces the label. */
export function PriorityMark({ priority, className }: { priority: Priority; className?: string }) {
  const fill = priority === 4 ? "bg-danger" : priority === 3 ? "bg-warn" : "bg-ink-muted";
  const label = `${PRIORITY_LABELS[priority]} priority`;
  return (
    <span role="img" aria-label={label} title={label} className={cn("inline-flex h-3 items-end gap-[2px]", className)}>
      {[1, 2, 3, 4].map((level) => (
        <span
          key={level}
          className={cn("w-[3px] rounded-[1px]", level <= priority ? fill : "bg-line-strong")}
          style={{ height: `${4 + level * 2}px` }}
        />
      ))}
    </span>
  );
}

export function DeadlineLabel({
  deadline,
  now,
  completed = false,
  className,
}: {
  deadline: string;
  now?: Date;
  completed?: boolean;
  className?: string;
}) {
  const date = new Date(deadline);
  const { label, tone } = describeDeadline(date, now);
  const color = completed
    ? "text-ink-faint"
    : tone === "overdue"
      ? "text-danger"
      : tone === "soon"
        ? "text-warn"
        : "text-ink-muted";
  return (
    <time dateTime={deadline} title={date.toLocaleString()} className={cn("text-xs whitespace-nowrap tabular-nums", color, className)}>
      {label}
    </time>
  );
}
