import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { endpoints } from "@/lib/endpoints";
import { useAction, useLogs } from "@/lib/queries";
import { localInputToIso, toDateTimeInput } from "@/lib/dates";
import { formatHours, formatShortDate, formatTime } from "@/lib/format";
import { Button, IconButton, Input, Modal, Progress, Spinner } from "@/components/ui";
import type { Task } from "@/types/domain";

/** Estimated vs actual time for one task, and the study log behind "actual". */
export function TimeLogModal({ task, onClose }: { task: Task; onClose: () => void }) {
  const logs = useLogs(task.id);
  const start = new Date(Date.now() - 60 * 60 * 1000);
  start.setSeconds(0, 0);
  const [startedAt, setStartedAt] = useState(toDateTimeInput(start));
  const [minutes, setMinutes] = useState("60");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = useAction((data: { started_at: string; minutes: number; note: string }) => endpoints.addLog(task.id, data), {
    success: "Study time logged",
  });
  const remove = useAction((logId: number) => endpoints.deleteLog(task.id, logId), { success: "Entry removed" });

  const actual = (logs.data ?? []).reduce((sum, l) => sum + l.minutes, 0) / 60;
  const ratio = task.estimated_hours > 0 ? actual / task.estimated_hours : 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const mins = Number(minutes);
    if (!Number.isInteger(mins) || mins < 1 || mins > 720) return setError("Log between 1 and 720 minutes.");
    if (!startedAt || new Date(startedAt).getTime() > Date.now()) return setError("Pick a start time that isn’t in the future.");
    setError(null);
    add.mutate({ started_at: localInputToIso(startedAt), minutes: mins, note: note.trim() }, { onSuccess: () => setNote("") });
  };

  return (
    <Modal open onClose={onClose} title="Time spent" description={task.title} size="md">
      <div className="space-y-5 pb-3">
        <div className="rounded-[14px] bg-ink/[0.04] p-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-muted">Actual vs estimated</span>
            <span className="tabular-nums">
              <span className="font-medium">{formatHours(actual)}</span> <span className="text-ink-faint">/ {formatHours(task.estimated_hours)}</span>
            </span>
          </div>
          <Progress value={Math.min(ratio, 1)} label="Actual versus estimated time" tone={ratio > 1 ? "warn" : "accent"} className="mt-3" />
          <p className="mt-2 text-xs text-ink-faint">
            {actual === 0
              ? "No time logged yet. Completed planner sessions are logged automatically."
              : ratio > 1
                ? `${formatHours(actual - task.estimated_hours)} over the estimate.`
                : `${formatHours(task.estimated_hours - actual)} left by the estimate.`}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-3" noValidate>
          <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
            <Input label="Started" type="datetime-local" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} />
            <Input label="Minutes" type="number" min={1} max={720} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </div>
          <Input label="Note" hint="Optional" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" size="sm" loading={add.isPending}>
            Log time
          </Button>
        </form>

        <div>
          <h3 className="mb-2 text-[13px] font-medium text-ink-muted">History</h3>
          {logs.isPending ? (
            <Spinner label="Loading entries" />
          ) : (logs.data ?? []).length === 0 ? (
            <p className="text-sm text-ink-faint">Nothing logged yet.</p>
          ) : (
            <ul className="divide-y divide-ink/[0.05] rounded-[14px] bg-ink/[0.03]">
              {logs.data!.map((log) => {
                const at = new Date(log.started_at);
                return (
                  <li key={log.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="w-28 shrink-0 text-ink-muted tabular-nums">
                      {formatShortDate(at)} · {formatTime(at)}
                    </span>
                    <span className="tabular-nums">{formatHours(log.minutes / 60)}</span>
                    <span className="min-w-0 flex-1 truncate text-ink-faint">{log.note}</span>
                    <IconButton icon={Trash2} size="sm" label="Delete entry" onClick={() => remove.mutate(log.id)} disabled={remove.isPending} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
