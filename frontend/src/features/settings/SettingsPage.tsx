import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, CornerDownRight, Plus, Trash2 } from "lucide-react";
import { errorMessage } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { useAction, useAvailability, useProfile, useSubjects, useTopics } from "@/lib/queries";
import { browserTimeZone, parseDateInput } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { Page, PageHeader } from "@/components/layout/Page";
import { useTheme, type ThemeChoice } from "@/lib/theme";
import { Button, ConfirmDialog, ErrorState, IconButton, Input, Modal, Panel, SegmentedControl, Skeleton } from "@/components/ui";
import { SubjectDot } from "@/components/task/TaskParts";
import type { AvailabilityInput, Profile, Subject, SubjectColor, TopicNode } from "@/types/domain";
import { AvailabilityEditor } from "./AvailabilityEditor";
import { normaliseAvailability } from "./availability";
import { availabilityErrors } from "./availability";

function AppearanceSection() {
  const [theme, setTheme] = useTheme();
  return (
    <Panel title="Appearance" description="Saved on this device.">
      <SegmentedControl
        label="Theme"
        value={theme}
        onChange={(v) => setTheme(v as ThemeChoice)}
        options={[
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
          { value: "system", label: "Match system" },
        ]}
      />
    </Panel>
  );
}

export function SettingsPage() {
  const profile = useProfile();
  return (
    <Page>
      <PageHeader title="Settings" description="Your profile, semester, subjects and study time." />
      {profile.data ? (
        <div className="space-y-6">
          <ProfileSection profile={profile.data} />
          <AppearanceSection />
          <SemesterSection profile={profile.data} />
          <AvailabilitySection />
          <SubjectsSection />
          <DangerZone />
        </div>
      ) : (
        <Skeleton className="h-64 rounded-card" />
      )}
    </Page>
  );
}

function ProfileSection({ profile }: { profile: Profile }) {
  const [name, setName] = useState(profile.name);
  const [college, setCollege] = useState(profile.college ?? "");
  const [weekStart, setWeekStart] = useState(String(profile.week_starts_on) as "0" | "1");
  const [timezone, setTimezone] = useState(profile.timezone);
  const save = useAction(endpoints.updateMe, { success: "Profile saved" });
  const device = browserTimeZone();
  const dirty = name !== profile.name || college !== (profile.college ?? "") || weekStart !== String(profile.week_starts_on) || timezone !== profile.timezone;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    save.mutate({ name: name.trim(), college: college.trim() || null, week_starts_on: Number(weekStart) as 0 | 1, timezone });
  };

  return (
    <Panel title="Profile">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name" required value={name} maxLength={80} error={name.trim() ? undefined : "Your name can’t be empty."} onChange={(e) => setName(e.target.value)} />
          <Input label="College" hint="Optional" value={college} maxLength={120} onChange={(e) => setCollege(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-end gap-6">
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-ink-muted">Weeks start on</p>
            <SegmentedControl label="Weeks start on" value={weekStart} onChange={setWeekStart} options={[{ value: "1", label: "Monday" }, { value: "0", label: "Sunday" }]} />
          </div>
          <div className="text-sm">
            <p className="text-[13px] font-medium text-ink-muted">Time zone</p>
            <p className="mt-1.5 flex items-center gap-2">
              {timezone}
              {!sameTimeZone(timezone, device) && (
                <Button size="sm" variant="ghost" onClick={() => setTimezone(device)}>
                  Use {device}
                </Button>
              )}
            </p>
          </div>
        </div>
        <Button type="submit" variant="primary" size="sm" disabled={!dirty || !name.trim()} loading={save.isPending}>
          Save profile
        </Button>
      </form>
    </Panel>
  );
}

function SemesterSection({ profile }: { profile: Profile }) {
  const sem = profile.semester;
  const [name, setName] = useState(sem?.name ?? "");
  const [start, setStart] = useState(sem?.start_date ?? "");
  const [end, setEnd] = useState(sem?.end_date ?? "");
  const save = useAction((data: { name: string; start_date: string; end_date: string }) => endpoints.updateSemester(sem!.id, data), { success: "Semester saved" });
  if (!sem) return null;
  const invalid = !name.trim() ? "Name the semester." : !start || !end || parseDateInput(end) <= parseDateInput(start) ? "The semester must end after it starts." : null;
  const dirty = name !== sem.name || start !== sem.start_date || end !== sem.end_date;
  return (
    <Panel title="Semester">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) save.mutate({ name: name.trim(), start_date: start, end_date: end });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          <Input label="Starts" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          <Input label="Ends" type="date" value={end} onChange={(e) => setEnd(e.target.value)} error={dirty ? (invalid ?? undefined) : undefined} />
        </div>
        <Button type="submit" variant="primary" size="sm" disabled={!dirty || Boolean(invalid)} loading={save.isPending}>
          Save semester
        </Button>
      </form>
    </Panel>
  );
}

function AvailabilitySection() {
  const availability = useAvailability();
  const [draft, setDraft] = useState<AvailabilityInput | null>(null);
  const save = useAction((a: AvailabilityInput) => endpoints.setAvailability(normaliseAvailability(a)), {
    success: "Availability saved. Regenerate your plan to use it.",
  });
  useEffect(() => {
    if (availability.data && draft === null) {
      const { weekly_capacity_hours: _w, ...rest } = availability.data;
      setDraft(rest);
    }
  }, [availability.data, draft]);

  return (
    <Panel title="Study availability" description="The planner only places sessions inside these windows.">
      {availability.error ? (
        <ErrorState compact message={errorMessage(availability.error)} onRetry={() => void availability.refetch()} />
      ) : !draft ? (
        <Skeleton className="h-80" />
      ) : (
        <div className="space-y-4">
          <AvailabilityEditor value={draft} onChange={setDraft} />
          <Button
            variant="primary"
            size="sm"
            disabled={availabilityErrors(draft).length > 0 || !availabilityChanged(draft, availability.data)}
            loading={save.isPending}
            onClick={() => save.mutate(draft)}
          >
            Save availability
          </Button>
        </div>
      )}
    </Panel>
  );
}

const COLORS: SubjectColor[] = [1, 2, 3, 4, 5, 6, 7, 8];

function SubjectsSection() {
  const subjects = useSubjects();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState<Subject | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const create = useAction((n: string) => endpoints.createSubject({ name: n }), { success: (s) => `Added ${s.name}` });
  const remove = useAction((s: Subject) => endpoints.deleteSubject(s.id), { success: "Subject removed" });

  return (
    <Panel title="Subjects" description="Topics inside a subject form the tree used in the DMS Lab.">
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create.mutate(name.trim(), { onSuccess: () => setName("") });
        }}
      >
        <div className="flex-1">
          <Input hideLabel label="New subject" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Add a subject" />
        </div>
        <Button type="submit" icon={Plus} disabled={!name.trim()} loading={create.isPending}>
          Add
        </Button>
      </form>
      {subjects.isPending ? (
        <Skeleton className="h-32" />
      ) : (subjects.data ?? []).length === 0 ? (
        <p className="text-sm text-ink-faint">No subjects yet.</p>
      ) : (
        <ul className="divide-y divide-ink/[0.05] rounded-[14px] bg-ink/[0.03]">
          {subjects.data!.map((s) => (
            <li key={s.id}>
              <div className="flex items-center gap-3 px-3 py-2">
                <button
                  type="button"
                  aria-expanded={open === s.id}
                  aria-label={`${open === s.id ? "Hide" : "Show"} topics for ${s.name}`}
                  onClick={() => setOpen(open === s.id ? null : s.id)}
                  className="grid size-6 place-items-center rounded text-ink-faint hover:bg-hover hover:text-ink"
                >
                  <ChevronRight className={cn("size-4 transition-transform", open === s.id && "rotate-90")} aria-hidden />
                </button>
                <SubjectDot color={s.color} />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {s.name}
                  {s.code && <span className="ml-2 text-xs text-ink-faint">{s.code}</span>}
                </span>
                <span className="hidden text-xs text-ink-faint tabular-nums sm:inline">
                  {s.pending_count} open · {s.task_count} total
                </span>
                <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>
                  Edit
                </Button>
                <IconButton icon={Trash2} size="sm" label={`Delete ${s.name}`} onClick={() => setDeleting(s)} />
              </div>
              {open === s.id && <TopicEditor subject={s} />}
            </li>
          ))}
        </ul>
      )}
      {editing && <SubjectModal subject={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        tone="danger"
        title="Delete this subject?"
        description={deleting && <>“{deleting.name}” will be removed. Its {deleting.task_count} task{deleting.task_count === 1 ? "" : "s"} stay, without a subject.</>}
        confirmLabel="Delete subject"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting).catch(() => undefined);
          setDeleting(null);
        }}
      />
    </Panel>
  );
}

function SubjectModal({ subject, onClose }: { subject: Subject; onClose: () => void }) {
  const [name, setName] = useState(subject.name);
  const [code, setCode] = useState(subject.code ?? "");
  const [color, setColor] = useState<SubjectColor>(subject.color);
  const save = useAction(() => endpoints.updateSubject(subject.id, { name: name.trim(), code: code.trim() || null, color }), { success: "Subject saved" });
  return (
    <Modal
      open
      onClose={onClose}
      title="Edit subject"
      size="sm"
      busy={save.isPending}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!name.trim()} loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        <Input label="Name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <Input label="Course code" hint="Optional" value={code} maxLength={20} onChange={(e) => setCode(e.target.value)} />
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-muted">Colour</legend>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={cn("size-7 rounded-full ring-offset-2 ring-offset-surface", color === c && "ring-2 ring-ink")}
                style={{ background: `var(--color-subject-${c})` }}
              />
            ))}
          </div>
        </fieldset>
      </div>
    </Modal>
  );
}

function TopicEditor({ subject }: { subject: Subject }) {
  const topics = useTopics(subject.id);
  const [name, setName] = useState("");
  const [parent, setParent] = useState<number | null>(null);
  const create = useAction((data: { name: string; parent_id: number | null }) => endpoints.createTopic(subject.id, data));
  const remove = useAction((id: number) => endpoints.deleteTopic(id), { success: "Topic removed" });
  const flat: { node: TopicNode; depth: number }[] = [];
  const walk = (nodes: TopicNode[], depth: number) => nodes.forEach((n) => (flat.push({ node: n, depth }), walk(n.children, depth + 1)));
  walk(topics.data ?? [], 0);
  const parentName = flat.find((f) => f.node.id === parent)?.node.name;

  return (
    <div className="border-t border-line/60 bg-canvas/40 px-4 py-3 sm:pl-12">
      {flat.length === 0 ? (
        <p className="mb-3 text-xs text-ink-faint">No topics yet. Add units or chapters to build this subject’s tree.</p>
      ) : (
        <ul className="mb-3 space-y-0.5">
          {flat.map(({ node, depth }) => (
            <li key={node.id} className="group flex items-center gap-2 text-sm" style={{ paddingLeft: depth * 18 }}>
              {depth > 0 && <CornerDownRight className="size-3.5 text-ink-faint" aria-hidden />}
              <span className="min-w-0 flex-1 truncate">{node.name}</span>
              <Button size="sm" variant="ghost" onClick={() => setParent(node.id)}>
                Add subtopic
              </Button>
              <IconButton icon={Trash2} size="sm" label={`Delete topic ${node.name}`} onClick={() => remove.mutate(node.id)} />
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create.mutate({ name: name.trim(), parent_id: parent }, { onSuccess: () => setName("") });
        }}
      >
        <div className="min-w-0 flex-1">
          <Input hideLabel label={parentName ? `New subtopic under ${parentName}` : "New topic"} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={parentName ? `Subtopic of “${parentName}”` : "New topic"} />
        </div>
        {parent !== null && (
          <Button size="sm" variant="ghost" onClick={() => setParent(null)}>
            Top level
          </Button>
        )}
        <Button size="sm" type="submit" disabled={!name.trim()} loading={create.isPending}>
          Add
        </Button>
      </form>
    </div>
  );
}

function DangerZone() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const client = useQueryClient();
  const navigate = useNavigate();
  const confirmText = "DELETE EVERYTHING";

  const reset = async () => {
    setBusy(true);
    try {
      await endpoints.resetAll();
      client.clear();
      navigate("/onboarding", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Panel title="Danger zone">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-muted">Delete your profile, tasks, sessions and history, and start setup again.</p>
        <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
          Delete all data
        </Button>
      </div>
      <Modal
        open={open}
        onClose={() => { setOpen(false); setTyped(""); setError(null); }}
        title="Delete everything?"
        description="This permanently removes all of your data from this device. It can’t be undone."
        size="sm"
        busy={busy}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setOpen(false); setTyped(""); }} disabled={busy} data-autofocus>
              Cancel
            </Button>
            <Button variant="danger" disabled={typed !== confirmText} loading={busy} onClick={() => void reset()}>
              Delete everything
            </Button>
          </>
        }
      >
        <div className="pb-2">
          <Input label={`Type ${confirmText} to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          {error && <p className="mt-2 text-xs text-danger">{error}</p>}
        </div>
      </Modal>
    </Panel>
  );
}

function availabilityChanged(draft: AvailabilityInput, saved: AvailabilityInput | undefined): boolean {
  if (!saved) return true;
  const { weekly_capacity_hours: _w, ...rest } = saved as AvailabilityInput & { weekly_capacity_hours?: number };
  return JSON.stringify(normaliseAvailability(draft)) !== JSON.stringify(normaliseAvailability(rest));
}

/** Aliases such as Asia/Calcutta and Asia/Kolkata resolve to the same offsets all year; don't offer to "switch". */
function sameTimeZone(a: string, b: string): boolean {
  if (a === b) return true;
  const year = new Date().getFullYear();
  const probes = [new Date(Date.UTC(year, 0, 15, 12)), new Date(Date.UTC(year, 6, 15, 12))];
  try {
    return probes.every((d) => d.toLocaleString("en-US", { timeZone: a }) === d.toLocaleString("en-US", { timeZone: b }));
  } catch {
    return false;
  }
}
