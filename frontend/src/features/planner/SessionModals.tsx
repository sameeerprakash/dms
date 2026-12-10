import { useState } from "react";
import { Check, Lock, LockOpen, RotateCcw, SkipForward, Trash2 } from "lucide-react";
import { endpoints } from "@/lib/endpoints";
import { useAction, useTasks } from "@/lib/queries";
import { localInputToIso, toDateTimeInput } from "@/lib/dates";
import { formatHours, formatLongDate, formatTimeRange } from "@/lib/format";
import { Badge, Button, ConfirmDialog, Input, Modal, Select } from "@/components/ui";
import { SubjectTag } from "@/components/task/TaskParts";
import type { StudySession } from "@/types/domain";

const durationOf = (s: StudySession) => Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60_000);

export function SessionModal({ session, onClose }: { session: StudySession; onClose: () => void }) {
  const [moving, setMoving] = useState(false);
  const [start, setStart] = useState(toDateTimeInput(new Date(session.starts_at)));
  const [minutes, setMinutes] = useState(String(durationOf(session)));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = useAction((data: Parameters<typeof endpoints.updateSession>[1]) => endpoints.updateSession(session.id, data), {
    success: "Session updated",
  });
  const remove = useAction(() => endpoints.deleteSession(session.id), { success: "Session deleted" });

  const begin = new Date(session.starts_at);
  const end = new Date(session.ends_at);
  const isPast = end.getTime() < Date.now();

  const saveMove = () => {
    const mins = Number(minutes);
    if (!Number.isInteger(mins) || mins < 15 || mins > 240) return setError("Sessions are 15 minutes to 4 hours.");
    if (!start) return setError("Pick a start time.");
    setError(null);
    const startsAt = new Date(start);
    update.mutate(
      { starts_at: localInputToIso(start), ends_at: localInputToIso(toDateTimeInput(new Date(startsAt.getTime() + mins * 60_000))) },
      { onSuccess: onClose, onError: (e) => setError(e.message) },
    );
  };

  return (
    <>
      <Modal open={!confirmDelete} onClose={onClose} title={session.task_title} size="md" busy={update.isPending}>
        <div className="space-y-4 pb-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            <span>
              {formatLongDate(begin)} · {formatTimeRange(begin, end)} · {formatHours(durationOf(session) / 60)}
            </span>
            {session.subject && <SubjectTag subject={session.subject} />}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={session.status === "completed" ? "ok" : session.status === "skipped" ? "neutral" : "accent"}>
              {session.status === "planned" ? "Planned" : session.status === "completed" ? "Done" : "Skipped"}
            </Badge>
            <Badge>{session.source === "manual" ? "Added by you" : "Generated"}</Badge>
            {session.is_locked && <Badge>Locked — kept when regenerating</Badge>}
          </div>
          <div className="rounded-[14px] bg-ink/[0.04] p-4">
            <p className="text-xs font-medium text-ink-faint">Why this slot</p>
            <p className="mt-1 text-sm text-ink-muted">{session.explanation || "No explanation recorded."}</p>
          </div>

          {moving ? (
            <div className="animate-rise-in space-y-3 rounded-[14px] bg-ink/[0.03] p-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
                <Input label="Starts" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
                <Input label="Minutes" type="number" min={15} max={240} step={5} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              </div>
              <p className="text-xs text-ink-faint">Moved sessions are locked, so regenerating the plan keeps them where you put them.</p>
              {error && <p role="alert" className="text-xs text-danger">{error}</p>}
              <div className="flex gap-2">
                <Button size="sm" variant="primary" onClick={saveMove} loading={update.isPending}>
                  Save time
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setMoving(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {session.status === "planned" ? (
                <>
                  <Button size="sm" variant="primary" icon={Check} onClick={() => update.mutate({ status: "completed" }, { onSuccess: onClose })} disabled={!isPast && begin.getTime() > Date.now()}>
                    Mark done
                  </Button>
                  <Button size="sm" icon={SkipForward} onClick={() => update.mutate({ status: "skipped" }, { onSuccess: onClose })}>
                    Skip
                  </Button>
                  <Button size="sm" onClick={() => setMoving(true)}>
                    Move
                  </Button>
                  <Button size="sm" variant="ghost" icon={session.is_locked ? LockOpen : Lock} onClick={() => update.mutate({ is_locked: !session.is_locked })}>
                    {session.is_locked ? "Unlock" : "Lock"}
                  </Button>
                </>
              ) : (
                <Button size="sm" icon={RotateCcw} onClick={() => update.mutate({ status: "planned" }, { onSuccess: onClose })}>
                  Back to planned
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={Trash2} className="ml-auto text-danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            </div>
          )}
          {session.status === "planned" && begin.getTime() > Date.now() && (
            <p className="text-xs text-ink-faint">You can mark a session done once it has started. Done sessions count as logged study time.</p>
          )}
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmDelete}
        tone="danger"
        title="Delete this session?"
        description={session.status === "completed" ? "Its logged study time is removed too." : "It won’t come back unless you regenerate the plan."}
        confirmLabel="Delete session"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await remove.mutateAsync(undefined).catch(() => undefined);
          onClose();
        }}
      />
    </>
  );
}

export function AddSessionModal({ initial, onClose }: { initial: Date; onClose: () => void }) {
  const tasks = useTasks({ status: "active", sort: "deadline" });
  const [taskId, setTaskId] = useState("");
  const [start, setStart] = useState(toDateTimeInput(initial));
  const [minutes, setMinutes] = useState("50");
  const [error, setError] = useState<string | null>(null);
  const create = useAction((data: { task_id: number; starts_at: string; ends_at: string }) => endpoints.createSession(data), { success: "Session added" });

  const submit = () => {
    const mins = Number(minutes);
    if (!taskId) return setError("Choose a task.");
    if (!Number.isInteger(mins) || mins < 15 || mins > 240) return setError("Sessions are 15 minutes to 4 hours.");
    setError(null);
    const begin = new Date(start);
    create.mutate(
      { task_id: Number(taskId), starts_at: localInputToIso(start), ends_at: localInputToIso(toDateTimeInput(new Date(begin.getTime() + mins * 60_000))) },
      { onSuccess: onClose, onError: (e) => setError(e.message) },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a study session"
      description="Sessions you add are locked: regenerating the plan works around them."
      size="sm"
      busy={create.isPending}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} loading={create.isPending}>
            Add session
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        <Select label="Task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
          <option value="">Choose a task</option>
          {(tasks.data ?? []).map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </Select>
        <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
          <Input label="Starts" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
          <Input label="Minutes" type="number" min={15} max={240} step={5} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
