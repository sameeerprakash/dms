import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Clock, Link2, ListChecks, Lock, MoreHorizontal, Pencil, Plus, Search, Timer, Trash2 } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { endpoints, type TaskFilters } from "@/lib/endpoints";
import { useAction, useSubjects, useTasks } from "@/lib/queries";
import { formatHours } from "@/lib/format";
import { Page, PageHeader } from "@/components/layout/Page";
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Menu, Panel, SegmentedControl, Select, Skeleton } from "@/components/ui";
import { TaskRow } from "@/components/task/TaskRow";
import { CATEGORIES, CATEGORY_LABELS, type Task } from "@/types/domain";
import { TaskFormModal } from "./TaskForm";
import { TimeLogModal } from "./TimeLogModal";

type View = "active" | "overdue" | "completed" | "all";
const VIEWS: { value: View; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "overdue", label: "Overdue" },
  { value: "completed", label: "Done" },
  { value: "all", label: "All" },
];

function useDebounced<T>(value: T, ms = 250): T {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setCurrent(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return current;
}

export function TasksPage() {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<View>("active");
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<NonNullable<TaskFilters["sort"]>>("deadline");
  const [editing, setEditing] = useState<Task | "new" | null>(params.get("new") ? "new" : null);
  const [logging, setLogging] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const q = useDebounced(search.trim());

  useEffect(() => {
    if (params.get("new")) setParams({}, { replace: true });
  }, [params, setParams]);

  const filters: TaskFilters = {
    status: view === "overdue" ? "active" : view,
    overdue: view === "overdue",
    subject_id: subject ? Number(subject) : undefined,
    category: category || undefined,
    q: q || undefined,
    sort,
  };
  const tasks = useTasks(filters);
  const subjects = useSubjects();
  const allTasks = useTasks({ status: "all" });
  const titles = useMemo(() => new Map((allTasks.data ?? []).map((t) => [t.id, t.title])), [allTasks.data]);

  const complete = useAction(({ id, completed }: { id: number; completed: boolean }) => endpoints.setCompleted(id, completed), {
    success: (t) => (t.status === "completed" ? `Done: ${t.title}` : `Reopened: ${t.title}`),
  });
  const remove = useAction((task: Task) => endpoints.deleteTask(task.id), { success: "Task deleted" });

  const filtered = Boolean(q || subject || category);
  const now = new Date();

  return (
    <Page>
      <PageHeader
        title="My Tasks"
        description="Every deadline, in one list."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setEditing("new")}>
            New task
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SegmentedControl label="Show" value={view} onChange={setView} options={VIEWS} />
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks"
            aria-label="Search tasks"
            maxLength={100}
            className="h-9 w-full rounded-full border border-transparent bg-ink/[0.05] pr-4 pl-9 text-sm placeholder:text-ink-faint transition-[border-color,box-shadow,background-color] duration-200 hover:bg-ink/[0.07] focus:border-now/70 focus:bg-ink/[0.06] focus:ring-4 focus:ring-now/15 focus:outline-none"
          />
        </div>
        <div className="grid w-full grid-cols-3 gap-2 md:flex md:w-auto">
          <Select hideLabel label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="md:w-40">
            <option value="">All subjects</option>
            {(subjects.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select hideLabel label="Type" value={category} onChange={(e) => setCategory(e.target.value)} className="md:w-36">
            <option value="">All types</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
          <Select hideLabel label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="md:w-36">
            <option value="deadline">By deadline</option>
            <option value="priority">By priority</option>
            <option value="created">Newest first</option>
            <option value="title">By title</option>
          </Select>
        </div>
      </div>

      {tasks.isPending ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading tasks">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 rounded-lg" />
          ))}
        </div>
      ) : tasks.error ? (
        <ErrorState message={errorMessage(tasks.error)} onRetry={() => void tasks.refetch()} />
      ) : tasks.data.length === 0 ? (
        filtered ? (
          <EmptyState icon={Search} title="No matching tasks" description="Try another search or clear the filters." action={<Button size="sm" onClick={() => { setSearch(""); setSubject(""); setCategory(""); }}>Clear filters</Button>} />
        ) : view === "overdue" ? (
          <EmptyState icon={Clock} title="Nothing overdue" description="Every open task is still within its deadline." />
        ) : view === "completed" ? (
          <EmptyState icon={ListChecks} title="Nothing finished yet" description="Tasks you complete show up here, with the time they really took." />
        ) : (
          <EmptyState
            icon={ListChecks}
            title="No tasks yet"
            description="Add exams, assignments, lab records and projects. lockin. plans around their deadlines and dependencies."
            action={<Button variant="primary" icon={Plus} onClick={() => setEditing("new")}>Add your first task</Button>}
          />
        )
      ) : (
        <Panel bodyClassName="px-2 py-1.5">
          <p className="sr-only" aria-live="polite">
            {tasks.data.length} tasks
          </p>
          <ul className="divide-y divide-line/60">
            {tasks.data.map((task) => (
              <li key={task.id}>
                <TaskRow
                  task={task}
                  now={now}
                  onToggleComplete={(t, completed) => complete.mutate({ id: t.id, completed })}
                  meta={<TaskMeta task={task} titles={titles} />}
                  actions={
                    <Menu
                      label={`Actions for ${task.title}`}
                      icon={MoreHorizontal}
                      size="sm"
                      items={[
                        { label: "Edit", icon: Pencil, onSelect: () => setEditing(task) },
                        { label: "Log time", icon: Timer, onSelect: () => setLogging(task) },
                        { label: "Delete", icon: Trash2, danger: true, onSelect: () => setDeleting(task) },
                      ]}
                    />
                  }
                />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {editing && <TaskFormModal open task={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {logging && <TimeLogModal task={logging} onClose={() => setLogging(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Delete this task?"
        description={
          deleting && (
            <>
              “{deleting.title}” and its logged time and planned sessions will be removed.
              {deleting.dependent_ids.length > 0 && ` ${deleting.dependent_ids.length} task${deleting.dependent_ids.length > 1 ? "s" : ""} will no longer wait for it.`} This can’t be undone.
            </>
          )
        }
        confirmLabel="Delete task"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting).catch(() => undefined);
          setDeleting(null);
        }}
      />
    </Page>
  );
}

function TaskMeta({ task, titles }: { task: Task; titles: Map<number, string> }) {
  const waiting = task.status !== "completed" && task.is_blocked;
  return (
    <>
      {task.actual_hours > 0 && (
        <>
          <span aria-hidden>·</span>
          <span className={task.actual_hours > task.estimated_hours ? "text-warn" : undefined}>{formatHours(task.actual_hours)} spent</span>
        </>
      )}
      {waiting && (
        <Badge tone="warn" className="gap-1">
          <Lock className="size-3" aria-hidden />
          Waiting on {task.prerequisite_ids.map((id) => titles.get(id)).filter(Boolean).slice(0, 2).join(", ") || "prerequisites"}
        </Badge>
      )}
      {!waiting && task.dependent_ids.length > 0 && task.status !== "completed" && (
        <span className="inline-flex items-center gap-1">
          <Link2 className="size-3" aria-hidden />
          Unlocks {task.dependent_ids.length}
        </span>
      )}
    </>
  );
}
