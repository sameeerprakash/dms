import { useMemo, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { ApiError } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { useAction, useSubjects, useTasks } from "@/lib/queries";
import { localInputToIso, toDateTimeInput } from "@/lib/dates";
import { addDays } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { Button, Checkbox, Input, Modal, SegmentedControl, Select, Textarea } from "@/components/ui";
import { SubjectDot } from "@/components/task/TaskParts";
import { CATEGORIES, CATEGORY_LABELS, PRIORITY_LABELS, type Difficulty, type Priority, type Task, type TaskCategory, type TaskStatus } from "@/types/domain";

const DIFFICULTY_LABELS: Record<Difficulty, string> = { 1: "Very easy", 2: "Easy", 3: "Moderate", 4: "Hard", 5: "Very hard" };

interface Draft {
  title: string;
  description: string;
  subject_id: string;
  category: TaskCategory;
  deadline: string;
  estimated_hours: string;
  difficulty: Difficulty;
  priority: Priority;
  status: TaskStatus;
  prerequisite_ids: number[];
}

function initialDraft(task: Task | null): Draft {
  if (task) {
    return {
      title: task.title,
      description: task.description,
      subject_id: task.subject ? String(task.subject.id) : "",
      category: task.category,
      deadline: toDateTimeInput(new Date(task.deadline)),
      estimated_hours: String(task.estimated_hours),
      difficulty: task.difficulty,
      priority: task.priority,
      status: task.status,
      prerequisite_ids: task.prerequisite_ids,
    };
  }
  const deadline = addDays(new Date(), 7);
  deadline.setHours(23, 59, 0, 0);
  return {
    title: "",
    description: "",
    subject_id: "",
    category: "assignment",
    deadline: toDateTimeInput(deadline),
    estimated_hours: "2",
    difficulty: 3,
    priority: 2,
    status: "pending",
    prerequisite_ids: [],
  };
}

type Errors = Partial<Record<keyof Draft | "form", string>>;

function validate(d: Draft): Errors {
  const errors: Errors = {};
  if (!d.title.trim()) errors.title = "Give the task a title.";
  else if (d.title.trim().length > 120) errors.title = "Keep the title under 120 characters.";
  if (d.description.length > 2000) errors.description = "Keep the description under 2000 characters.";
  if (!d.deadline || Number.isNaN(new Date(d.deadline).getTime())) errors.deadline = "Pick a deadline.";
  const hours = Number(d.estimated_hours);
  if (!d.estimated_hours || !Number.isFinite(hours) || hours <= 0) errors.estimated_hours = "Estimate more than 0 hours.";
  else if (hours > 200) errors.estimated_hours = "That’s over 200 hours — split it into smaller tasks.";
  return errors;
}

export function TaskFormModal({ task, open, onClose }: { task: Task | null; open: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => initialDraft(task));
  const [errors, setErrors] = useState<Errors>({});
  const [filter, setFilter] = useState("");
  const subjects = useSubjects();
  const all = useTasks({ status: "all", sort: "deadline" });
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const save = useAction(
    async (d: Draft) => {
      const payload = {
        title: d.title.trim(),
        description: d.description.trim(),
        subject_id: d.subject_id ? Number(d.subject_id) : null,
        category: d.category,
        deadline: localInputToIso(d.deadline),
        estimated_hours: Number(d.estimated_hours),
        difficulty: d.difficulty,
        priority: d.priority,
        prerequisite_ids: d.prerequisite_ids,
      };
      return task ? endpoints.updateTask(task.id, { ...payload, status: d.status }) : endpoints.createTask(payload);
    },
    {
      success: (t) => (task ? `Saved “${t.title}”` : `Added “${t.title}”`),
      silentError: (e) => e instanceof ApiError && (e.status === 409 || e.status === 422),
    },
  );

  // A task can't depend on itself or on anything that (transitively) depends on it; the backend
  // is the authority (it checks for cycles), but hiding the obvious ones keeps the list honest.
  const candidates = useMemo(() => {
    const tasks = all.data ?? [];
    if (!task) return tasks;
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const downstream = new Set<number>([task.id]);
    const stack = [task.id];
    while (stack.length) {
      const id = stack.pop()!;
      for (const dep of byId.get(id)?.dependent_ids ?? []) {
        if (!downstream.has(dep)) {
          downstream.add(dep);
          stack.push(dep);
        }
      }
    }
    return tasks.filter((t) => !downstream.has(t.id));
  }, [all.data, task]);
  const shown = candidates.filter((t) => t.title.toLowerCase().includes(filter.trim().toLowerCase()));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problems = validate(draft);
    setErrors(problems);
    if (Object.keys(problems).length) return;
    save.mutate(draft, {
      onSuccess: onClose,
      onError: (e) => {
        if (!(e instanceof ApiError)) return;
        if (e.code === "dependency_cycle" || e.code?.includes("prerequisite") || e.code === "self_dependency") setErrors({ prerequisite_ids: e.message });
        else if (e.code === "deadline_out_of_range") setErrors({ deadline: e.message });
        else {
          const field = Object.keys(e.fieldErrors)[0]?.split(".")[0] as keyof Draft | undefined;
          setErrors(field && field in draft ? { [field]: e.message } : { form: e.message });
        }
      },
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? "Edit task" : "New task"}
      size="lg"
      busy={save.isPending}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="task-form" loading={save.isPending}>
            {task ? "Save changes" : "Add task"}
          </Button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} noValidate className="space-y-4">
        <Input label="Title" required autoFocus value={draft.title} maxLength={120} error={errors.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. DMS assignment 3: graph colouring" />
        <Textarea label="Description" value={draft.description} rows={2} error={errors.description} onChange={(e) => set("description", e.target.value)} placeholder="Optional notes" />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Subject" value={draft.subject_id} onChange={(e) => set("subject_id", e.target.value)}>
            <option value="">No subject</option>
            {(subjects.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select label="Type" value={draft.category} onChange={(e) => set("category", e.target.value as TaskCategory)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
          <Input label="Deadline" type="datetime-local" required value={draft.deadline} error={errors.deadline} onChange={(e) => set("deadline", e.target.value)} />
          <Input label="Estimated hours" type="number" min={0.25} max={200} step={0.25} required value={draft.estimated_hours} error={errors.estimated_hours} onChange={(e) => set("estimated_hours", e.target.value)} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-ink-muted">Priority</p>
            <SegmentedControl
              label="Priority"
              size="sm"
              value={String(draft.priority)}
              onChange={(v) => set("priority", Number(v) as Priority)}
              options={([1, 2, 3, 4] as Priority[]).map((p) => ({ value: String(p), label: PRIORITY_LABELS[p] }))}
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-ink-muted">
              Difficulty <span className="font-normal text-ink-faint">· {DIFFICULTY_LABELS[draft.difficulty]}</span>
            </p>
            <SegmentedControl
              label="Difficulty"
              size="sm"
              value={String(draft.difficulty)}
              onChange={(v) => set("difficulty", Number(v) as Difficulty)}
              options={([1, 2, 3, 4, 5] as Difficulty[]).map((d) => ({ value: String(d), label: String(d) }))}
            />
          </div>
        </div>

        {task && (
          <Select label="Status" value={draft.status} onChange={(e) => set("status", e.target.value as TaskStatus)}>
            <option value="pending">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
          </Select>
        )}

        <fieldset className="space-y-2">
          <legend className="text-[13px] font-medium text-ink-muted">
            Must be done first <span className="font-normal text-ink-faint">· {draft.prerequisite_ids.length} selected</span>
          </legend>
          {candidates.length === 0 ? (
            <p className="text-sm text-ink-faint">No other tasks to depend on yet.</p>
          ) : (
            <div className={cn("rounded-[12px] border", errors.prerequisite_ids ? "border-danger/70" : "border-transparent bg-ink/[0.035]")}>
              {candidates.length > 6 && (
                <div className="relative border-b border-line">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-faint" aria-hidden />
                  <input
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder="Filter tasks"
                    aria-label="Filter prerequisite tasks"
                    className="h-8 w-full bg-transparent pr-3 pl-8 text-sm placeholder:text-ink-faint focus:outline-none"
                  />
                </div>
              )}
              <ul className="max-h-40 overflow-y-auto p-1.5">
                {shown.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-hover/50">
                    <Checkbox
                      label={t.title}
                      checked={draft.prerequisite_ids.includes(t.id)}
                      onChange={(checked) =>
                        set("prerequisite_ids", checked ? [...draft.prerequisite_ids, t.id] : draft.prerequisite_ids.filter((id) => id !== t.id))
                      }
                    />
                    {t.subject && <SubjectDot color={t.subject.color} className="ml-auto" />}
                  </li>
                ))}
                {shown.length === 0 && <li className="px-2 py-1 text-sm text-ink-faint">No matches.</li>}
              </ul>
            </div>
          )}
          {errors.prerequisite_ids && (
            <p role="alert" className="text-xs text-danger">
              {errors.prerequisite_ids}
            </p>
          )}
        </fieldset>

        {errors.form && (
          <p role="alert" className="animate-rise-in rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {errors.form}
          </p>
        )}
      </form>
    </Modal>
  );
}
