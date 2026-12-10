/**
 * DEV ONLY: /dev/ui. A living reference of the design system and the populated Overview,
 * rendered with sample props. Compiled out of production builds (see App.tsx).
 */
import { useMemo, useState, type ReactNode } from "react";
import { ArrowUpDown, CalendarPlus, Copy, Pencil, Plus, Trash2, Inbox } from "lucide-react";
import { dateKey, addDays } from "@/lib/calendar";
import { formatLongDate } from "@/lib/format";
import type { OverviewData, TaskSummary } from "@/types/domain";
import { Page, PageHeader } from "@/components/layout/Page";
import {
  Badge,
  Button,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  Menu,
  MiniCalendar,
  Modal,
  Progress,
  SegmentedControl,
  Select,
  Skeleton,
  Spinner,
  Textarea,
  useToast,
} from "@/components/ui";
import { TaskRow } from "@/components/task/TaskRow";
import { PriorityMark } from "@/components/task/TaskParts";
import { OverviewView } from "@/features/overview/OverviewView";
import { OverviewSkeleton } from "@/features/overview/sections";
import { sampleOverview, sampleTasks } from "./sampleOverview";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-8 first:border-t-0 first:pt-0">
      <h2 className="mb-5 text-sm font-medium text-ink-muted">{title}</h2>
      {children}
    </section>
  );
}

export function UiGallery() {
  const now = useMemo(() => new Date(), []);
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [checked, setChecked] = useState(true);
  const [view, setView] = useState<"day" | "week">("week");
  const [sort, setSort] = useState("deadline");
  const [day, setDay] = useState<Date | null>(now);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [tasks, setTasks] = useState<TaskSummary[]>(() => sampleTasks(now));
  const [overview, setOverview] = useState<OverviewData>(() => sampleOverview(now));
  const [overviewState, setOverviewState] = useState<"ready" | "loading">("ready");

  const toggleTask = (task: TaskSummary, done: boolean) => {
    setTasks((all) => all.map((t) => (t.id === task.id ? { ...t, status: done ? "completed" : "pending" } : t)));
  };
  const toggleOverviewTask = (task: TaskSummary, done: boolean) => {
    setOverview((o) => ({
      ...o,
      focus: o.focus.map((f) => (f.task.id === task.id ? { ...f, task: { ...f.task, status: done ? "completed" : "pending" } } : f)),
    }));
  };

  const markers = new Set([dateKey(addDays(now, 1)), dateKey(addDays(now, 2)), dateKey(addDays(now, 9))]);
  const titleError = title.length > 0 && title.trim().length < 3 ? "Use at least 3 characters." : undefined;

  const fakeSave = () => {
    setSaving(true);
    window.setTimeout(() => {
      setSaving(false);
      setModalOpen(false);
      toast.success("Saved", "Nothing was stored: this is the component gallery.");
    }, 900);
  };

  return (
    <Page width="wide">
      <div className="mb-8 rounded-card border border-warn/30 bg-warn/[0.06] px-4 py-3 text-[13px] text-warn">
        Developer gallery. Everything below uses sample props to review layout and components. It is not your data and
        is not included in production builds.
      </div>

      <PageHeader title="Design system" description="lockin. components, states and the populated Overview." />

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" icon={Plus} onClick={() => toast.info("Primary clicked")}>New task</Button>
          <Button onClick={() => toast.info("Secondary clicked")}>Secondary</Button>
          <Button variant="ghost" onClick={() => toast.info("Ghost clicked")}>Ghost</Button>
          <Button variant="danger" icon={Trash2} onClick={() => setConfirmOpen(true)}>Delete…</Button>
          <Button variant="primary" loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm" icon={CalendarPlus} onClick={() => toast.info("Small clicked")}>Small</Button>
          <IconButton icon={Pencil} label="Edit" onClick={() => toast.info("Edit clicked")} />
          <IconButton icon={Copy} label="Duplicate" variant="secondary" onClick={() => toast.info("Duplicate clicked")} />
        </div>
      </Section>

      <Section title="Inputs">
        <div className="grid max-w-3xl gap-5 sm:grid-cols-2">
          <Input label="Task title" placeholder="e.g. Normalization worksheet" value={title} onChange={(e) => setTitle(e.target.value)} error={titleError} required />
          <Input label="Estimated hours" type="number" min={0.25} step={0.25} defaultValue={2} hint="How long you think it'll take." />
          <Select label="Category" defaultValue="assignment">
            <option value="exam">Exam</option>
            <option value="assignment">Assignment</option>
            <option value="quiz">Quiz</option>
            <option value="lab_record">Lab record</option>
            <option value="project">Project</option>
            <option value="personal_study">Personal study</option>
          </Select>
          <Input label="Deadline" type="datetime-local" />
          <div className="sm:col-span-2">
            <Textarea label="Description" placeholder="Anything worth remembering…" />
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Checkbox label="Show completed" checked={checked} onChange={setChecked} />
            <SegmentedControl label="Calendar view" value={view} onChange={setView} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }]} />
          </div>
        </div>
      </Section>

      <Section title="Dropdowns">
        <div className="flex flex-wrap items-center gap-3">
          <Menu
            label="Sort tasks"
            buttonText={`Sort: ${sort}`}
            icon={ArrowUpDown}
            align="start"
            items={["deadline", "priority", "created"].map((s) => ({ label: s, selected: sort === s, onSelect: () => setSort(s) }))}
          />
          <Menu
            label="Task actions"
            items={[
              { label: "Edit", icon: Pencil, onSelect: () => toast.info("Edit selected") },
              { label: "Duplicate", icon: Copy, onSelect: () => toast.info("Duplicate selected") },
              { label: "Archive", disabled: true, onSelect: () => {} },
              { label: "Delete", icon: Trash2, danger: true, onSelect: () => setConfirmOpen(true) },
            ]}
          />
        </div>
      </Section>

      <Section title="Modals and toasts">
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setModalOpen(true)}>Open modal</Button>
          <Button onClick={() => setConfirmOpen(true)}>Open confirm</Button>
          <Button onClick={() => toast.success("Task completed", "Overview and planner will update.")}>Success toast</Button>
          <Button onClick={() => toast.error("Couldn't save task", "The deadline is before the semester starts.")}>Error toast</Button>
        </div>
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          busy={saving}
          title="New task"
          description="Modal with a form, focus trap and loading footer."
          footer={
            <>
              <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={saving}>Cancel</Button>
              <Button variant="primary" loading={saving} onClick={fakeSave}>Save task</Button>
            </>
          }
        >
          <div className="space-y-4 pb-2">
            <Input label="Title" data-autofocus placeholder="What needs doing?" />
            <Select label="Priority" defaultValue="3">
              <option value="1">Low</option>
              <option value="2">Medium</option>
              <option value="3">High</option>
              <option value="4">Critical</option>
            </Select>
          </div>
        </Modal>
        <ConfirmDialog
          open={confirmOpen}
          title="Delete this task?"
          description="Its study sessions are removed too. This can't be undone."
          confirmLabel="Delete task"
          onCancel={() => setConfirmOpen(false)}
          onConfirm={async () => {
            await new Promise((r) => window.setTimeout(r, 700));
            setConfirmOpen(false);
            toast.success("Task deleted", "(Gallery only: nothing was deleted.)");
          }}
        />
      </Section>

      <Section title="Badges, priority, progress">
        <div className="flex flex-wrap items-center gap-3">
          <Badge>Neutral</Badge>
          <Badge tone="accent">Due tomorrow</Badge>
          <Badge tone="ok">Done</Badge>
          <Badge tone="warn">Heavy</Badge>
          <Badge tone="danger">Overdue</Badge>
          {([1, 2, 3, 4] as const).map((p) => <PriorityMark key={p} priority={p} />)}
          <Progress value={0.62} label="Sample progress" className="w-40" />
          <Spinner label="Loading" />
        </div>
      </Section>

      <Section title="Calendar">
        <div className="flex flex-wrap items-start gap-8">
          <MiniCalendar value={day} onChange={setDay} markers={markers} today={now} />
          <p className="text-sm text-ink-muted">Selected: {day ? formatLongDate(day, now) : "none"}</p>
        </div>
      </Section>

      <Section title="Task rows">
        <div className="max-w-2xl rounded-card border border-line bg-surface p-2">
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              now={now}
              onToggleComplete={toggleTask}
              actions={<Menu label={`Actions for ${task.title}`} size="sm" items={[{ label: "Edit", icon: Pencil, onSelect: () => toast.info(`Edit "${task.title}"`) }]} />}
            />
          ))}
        </div>
      </Section>

      <Section title="Empty, error and loading states">
        <div className="grid gap-4 md:grid-cols-3">
          <EmptyState icon={Inbox} title="No tasks yet" description="Add your first assignment or exam to get a plan." action={<Button variant="primary" size="sm" icon={Plus} onClick={() => toast.info("Would open the new-task form")}>Add task</Button>} />
          <div className="rounded-card border border-line">
            <ErrorState message="Can't reach the lockin. server." onRetry={() => toast.info("Retry clicked")} />
          </div>
          <div className="space-y-3 rounded-card border border-line p-5">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </Section>

      <Section title="Overview (sample props)">
        <div className="mb-5">
          <SegmentedControl label="Overview state" value={overviewState} onChange={setOverviewState} size="sm" options={[{ value: "ready", label: "Loaded" }, { value: "loading", label: "Loading" }]} />
        </div>
        <div className="rounded-card border border-dashed border-line p-4 sm:p-6">
          {overviewState === "loading" ? <OverviewSkeleton /> : <OverviewView data={overview} now={now} onToggleComplete={toggleOverviewTask} />}
        </div>
      </Section>
    </Page>
  );
}
