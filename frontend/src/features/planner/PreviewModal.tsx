import { AlertTriangle, CheckCircle2, Info, ShieldCheck } from "lucide-react";
import { ApiError } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { useAction } from "@/lib/queries";
import { formatHours, formatShortDate, formatTimeRange } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Badge, Button, Modal, type BadgeTone } from "@/components/ui";
import type { OutcomeStatus, SchedulePreview } from "@/types/domain";

const OUTCOME: Record<OutcomeStatus, { label: string; tone: BadgeTone }> = {
  scheduled: { label: "Fits", tone: "ok" },
  partial: { label: "Partly fits", tone: "warn" },
  unscheduled: { label: "Doesn’t fit", tone: "danger" },
  blocked: { label: "Blocked", tone: "warn" },
  overdue: { label: "Overdue", tone: "danger" },
  nothing_to_do: { label: "Covered", tone: "neutral" },
};

export function PreviewModal({
  preview,
  onClose,
  onRegenerate,
  regenerating,
}: {
  preview: SchedulePreview;
  onClose: () => void;
  onRegenerate: () => void;
  regenerating: boolean;
}) {
  const apply = useAction(() => endpoints.applySchedule(preview.run_id), {
    success: (r) => `Plan applied: ${r.created} session${r.created === 1 ? "" : "s"}`,
    silentError: (e) => e instanceof ApiError && e.code === "stale_preview",
  });
  const hours = preview.sessions.reduce((sum, s) => sum + (new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 3_600_000, 0);
  const problems = preview.outcomes.filter((o) => ["partial", "unscheduled", "blocked", "overdue"].includes(o.status));
  const stale = apply.error instanceof ApiError && apply.error.code === "stale_preview";
  const shown = preview.sessions.slice(0, 40);

  return (
    <Modal
      open
      onClose={onClose}
      title="Proposed study plan"
      description="Nothing changes until you apply it."
      size="lg"
      busy={apply.isPending}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {stale ? (
            <Button variant="primary" onClick={onRegenerate} loading={regenerating}>
              Generate again
            </Button>
          ) : (
            <Button variant="primary" onClick={() => apply.mutate(undefined, { onSuccess: onClose })} loading={apply.isPending} disabled={preview.sessions.length === 0}>
              Apply plan
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5 pb-3">
        <div className="grid grid-cols-3 gap-3">
          <Figure label="New sessions" value={String(preview.sessions.length)} />
          <Figure label="Study time" value={formatHours(hours)} />
          <Figure label="Tasks that don’t fully fit" value={String(problems.length)} tone={problems.length ? "warn" : undefined} />
        </div>

        <ul className="space-y-1.5 text-sm text-ink-muted">
          <li className="flex gap-2">
            <ShieldCheck className={cn("mt-0.5 size-4 shrink-0", preview.violations.length ? "text-danger" : "text-ok")} aria-hidden />
            {preview.violations.length === 0
              ? "Independent check passed: inside your study windows, no overlaps, before deadlines, in dependency order, within your daily maximum."
              : `The validator found ${preview.violations.length} problem(s): ${preview.violations.slice(0, 2).join("; ")}`}
          </li>
          <li className="flex gap-2">
            <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            {preview.kept.length > 0
              ? `Keeps your ${preview.kept.length} locked, moved or finished session${preview.kept.length === 1 ? "" : "s"} exactly where they are.`
              : "You have no locked sessions; any you move or add later will be kept."}
            {preview.replaced_count > 0 && ` Replaces ${preview.replaced_count} earlier generated session${preview.replaced_count === 1 ? "" : "s"}.`}
          </li>
        </ul>

        {stale && (
          <p role="alert" className="animate-rise-in rounded-xl bg-warn/10 px-4 py-3 text-sm text-warn">
            Your tasks or sessions changed since this plan was made. Generate it again so it reflects them.
          </p>
        )}

        {preview.conflicts.length > 0 && (
          <section>
            <h3 className="mb-1.5 text-[13px] font-medium text-ink-muted">Heads-up</h3>
            <ul className="space-y-1 text-sm text-ink-muted">
              {preview.conflicts.map((c) => (
                <li key={c} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
                  {c}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="mb-2 text-[13px] font-medium text-ink-muted">Task by task</h3>
          <ul className="divide-y divide-ink/[0.05] rounded-[14px] bg-ink/[0.03]">
            {preview.outcomes.map((o) => (
              <li key={o.task_id} className="px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{o.title}</span>
                  <span className="text-xs text-ink-faint tabular-nums">
                    {formatHours(o.scheduled_hours)} / {formatHours(o.needed_hours)}
                  </span>
                  <Badge tone={OUTCOME[o.status].tone}>{OUTCOME[o.status].label}</Badge>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{o.explanation}</p>
              </li>
            ))}
            {preview.outcomes.length === 0 && <li className="px-3 py-3 text-sm text-ink-faint">No open tasks to schedule.</li>}
          </ul>
        </section>

        {shown.length > 0 && (
          <section>
            <h3 className="mb-2 text-[13px] font-medium text-ink-muted">Sessions</h3>
            <ul className="space-y-1 text-sm">
              {shown.map((s) => {
                const a = new Date(s.starts_at);
                return (
                  <li key={`${s.task_id}-${s.starts_at}`} className="flex gap-3">
                    <span className="w-36 shrink-0 text-ink-faint tabular-nums">
                      {formatShortDate(a)} · {formatTimeRange(a, new Date(s.ends_at))}
                    </span>
                    <span className="min-w-0 truncate" title={s.explanation}>
                      {s.task_title}
                    </span>
                  </li>
                );
              })}
            </ul>
            {preview.sessions.length > shown.length && <p className="mt-1 text-xs text-ink-faint">+ {preview.sessions.length - shown.length} more</p>}
          </section>
        )}

        <p className="flex gap-2 border-t border-line pt-3 text-xs text-ink-faint">
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {preview.method}
        </p>
      </div>
    </Modal>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: "warn" }) {
  return (
    <div className="rounded-[14px] bg-ink/[0.04] px-4 py-3">
      <p className="text-[11px] text-ink-faint">{label}</p>
      <p className={cn("mt-0.5 text-lg font-semibold tabular-nums", tone === "warn" && "text-warn")}>{value}</p>
    </div>
  );
}
