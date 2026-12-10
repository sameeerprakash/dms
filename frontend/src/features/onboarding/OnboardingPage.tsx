import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Plus, Sparkles, X } from "lucide-react";
import { ApiError, errorMessage } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { useProfile } from "@/lib/queries";
import { addMonths } from "@/lib/calendar";
import { browserTimeZone, parseDateInput, toDateInput } from "@/lib/dates";
import { Button, Input, SegmentedControl, Spinner } from "@/components/ui";
import { AvailabilityEditor } from "@/features/settings/AvailabilityEditor";
import { normaliseAvailability } from "@/features/settings/availability";
import { DEFAULT_AVAILABILITY, availabilityErrors } from "@/features/settings/availability";
import type { AvailabilityInput } from "@/types/domain";

const STEPS = ["About you", "Semester", "Subjects", "Study time"] as const;

export function OnboardingPage() {
  const profile = useProfile();
  if (profile.isPending) {
    return (
      <div className="grid min-h-dvh place-items-center text-ink-faint">
        <Spinner label="Loading" />
      </div>
    );
  }
  if (profile.data) return <Navigate to="/" replace />;
  return <OnboardingFlow />;
}

function OnboardingFlow() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const today = new Date();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [college, setCollege] = useState("");
  const [weekStart, setWeekStart] = useState<"1" | "0">("1");
  const [semName, setSemName] = useState("");
  const [semStart, setSemStart] = useState(toDateInput(today));
  const [semEnd, setSemEnd] = useState(toDateInput(addMonths(today, 4)));
  const [subjects, setSubjects] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [availability, setAvailability] = useState<AvailabilityInput>(DEFAULT_AVAILABILITY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "demo" | null>(null);
  const timezone = browserTimeZone();

  const stepError = (): string | null => {
    if (step === 0 && !name.trim()) return "Tell us what to call you.";
    if (step === 1) {
      if (!semName.trim()) return "Give the semester a name, e.g. “Semester 4”.";
      if (!semStart || !semEnd) return "Pick both dates.";
      const days = (parseDateInput(semEnd).getTime() - parseDateInput(semStart).getTime()) / 86_400_000;
      if (days <= 0) return "The semester must end after it starts.";
      if (days > 366) return "A semester can be at most a year long.";
    }
    if (step === 3) return availabilityErrors(availability)[0] ?? null;
    return null;
  };

  const addSubject = () => {
    const value = draft.trim();
    if (!value) return;
    if (subjects.some((s) => s.toLowerCase() === value.toLowerCase())) {
      setError(`“${value}” is already in the list.`);
      return;
    }
    if (subjects.length >= 20) {
      setError("You can add up to 20 subjects.");
      return;
    }
    setSubjects([...subjects, value.slice(0, 80)]);
    setDraft("");
    setError(null);
  };

  const onDraftKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addSubject();
    }
  };

  const finish = async () => {
    setBusy("save");
    setError(null);
    try {
      const profile = await endpoints.onboard({
        name: name.trim(),
        college: college.trim() || null,
        timezone,
        week_starts_on: weekStart === "1" ? 1 : 0,
        semester: { name: semName.trim(), start_date: semStart, end_date: semEnd },
        subjects: subjects.map((s) => ({ name: s })),
        availability: normaliseAvailability(availability),
      });
      client.setQueryData(["me"], profile);
      await client.invalidateQueries();
      navigate("/", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  };

  const loadSample = async () => {
    setBusy("demo");
    setError(null);
    try {
      await endpoints.seedDemo(timezone);
      await client.invalidateQueries();
      navigate("/", { replace: true });
    } catch (e) {
      setError(e instanceof ApiError && e.code === "workspace_not_empty" ? "This workspace already has data." : errorMessage(e));
      setBusy(null);
    }
  };

  const next = (event: FormEvent) => {
    event.preventDefault();
    const problem = stepError();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    if (step < STEPS.length - 1) setStep(step + 1);
    else void finish();
  };

  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-10 sm:py-16">
      <div className="w-full max-w-xl">
        <p className="text-[19px] font-semibold tracking-tight">
          lockin<span className="text-accent">.</span>
        </p>
        <p className="mt-1 text-sm text-ink-faint">Less scrolling. More becoming.</p>

        <ol className="mt-8 flex gap-2" aria-label="Setup progress">
          {STEPS.map((label, i) => (
            <li key={label} className="flex-1">
              <div className={i <= step ? "h-1 rounded-full bg-accent" : "h-1 rounded-full bg-line"} />
              <p className={i === step ? "mt-2 text-xs text-ink" : "mt-2 hidden text-xs text-ink-faint sm:block"} aria-current={i === step ? "step" : undefined}>
                {label}
              </p>
            </li>
          ))}
        </ol>

        <form onSubmit={next} className="mt-10 rounded-[22px] bg-surface p-6 sm:p-8" noValidate>
          {step === 0 && (
            <section className="space-y-5" aria-labelledby="step-title">
              <Heading id="step-title" title="Let’s set up your semester" text="Takes about a minute. You can change everything later in Settings." />
              <Input label="What should we call you?" required autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
              <Input label="College" hint="Optional" value={college} maxLength={120} onChange={(e) => setCollege(e.target.value)} />
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium text-ink-muted">Weeks start on</p>
                <SegmentedControl label="Weeks start on" value={weekStart} onChange={setWeekStart} options={[{ value: "1", label: "Monday" }, { value: "0", label: "Sunday" }]} />
              </div>
              <p className="text-xs text-ink-faint">Time zone: {timezone} (from this device)</p>
            </section>
          )}

          {step === 1 && (
            <section className="space-y-5" aria-labelledby="step-title">
              <Heading id="step-title" title="Your current semester" text="Deadlines and workload are measured within it." />
              <Input label="Semester name" required autoFocus value={semName} maxLength={60} onChange={(e) => setSemName(e.target.value)} placeholder="Semester 4" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Starts" type="date" required value={semStart} onChange={(e) => setSemStart(e.target.value)} />
                <Input label="Ends" type="date" required value={semEnd} onChange={(e) => setSemEnd(e.target.value)} />
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-5" aria-labelledby="step-title">
              <Heading id="step-title" title="What are you studying?" text="Add the subjects you’re taking. You can skip this and add them later." />
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input label="Subject" autoFocus value={draft} maxLength={80} onChange={(e) => setDraft(e.target.value)} onKeyDown={onDraftKey} placeholder="e.g. Discrete Mathematics" hint="Press Enter to add" />
                </div>
                <Button icon={Plus} onClick={addSubject} className="mb-[22px]" disabled={!draft.trim()}>
                  Add
                </Button>
              </div>
              {subjects.length > 0 ? (
                <ul className="flex flex-wrap gap-2" aria-label="Subjects added">
                  {subjects.map((s) => (
                    <li key={s} className="flex animate-pop-in items-center gap-1 rounded-full bg-ink/[0.07] py-1 pr-1 pl-3 text-sm">
                      {s}
                      <button type="button" aria-label={`Remove ${s}`} onClick={() => setSubjects(subjects.filter((x) => x !== s))} className="grid size-6 place-items-center rounded-full text-ink-faint hover:bg-hover hover:text-ink">
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-faint">No subjects yet.</p>
              )}
            </section>
          )}

          {step === 3 && (
            <section className="space-y-5" aria-labelledby="step-title">
              <Heading id="step-title" title="When can you study?" text="The planner only schedules inside these windows, and never more than your daily maximum." />
              <AvailabilityEditor value={availability} onChange={setAvailability} />
            </section>
          )}

          {error && (
            <p role="alert" className="mt-5 animate-rise-in rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
              {error}
            </p>
          )}

          <div className="mt-7 flex items-center justify-between gap-3">
            {step > 0 ? (
              <Button variant="ghost" icon={ArrowLeft} onClick={() => { setError(null); setStep(step - 1); }} disabled={busy !== null}>
                Back
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" variant="primary" loading={busy === "save"} disabled={busy === "demo"}>
              {step < STEPS.length - 1 ? "Continue" : "Start locking in"}
              {step < STEPS.length - 1 && <ArrowRight className="size-4" aria-hidden />}
            </Button>
          </div>
        </form>

        {step === 0 && (
          <div className="mt-6 flex flex-col items-center gap-2 text-center">
            <p className="text-xs text-ink-faint">Just looking around?</p>
            <Button variant="ghost" size="sm" icon={Sparkles} onClick={() => void loadSample()} loading={busy === "demo"} disabled={busy === "save"}>
              Explore with sample data
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Heading({ id, title, text }: { id: string; title: string; text: string }) {
  return (
    <div>
      <h1 id={id} className="text-lg font-semibold tracking-tight">
        {title}
      </h1>
      <p className="mt-1 text-sm text-ink-muted">{text}</p>
    </div>
  );
}
