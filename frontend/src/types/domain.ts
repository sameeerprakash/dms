/**
 * Domain types shared by the UI. They mirror the backend's Pydantic schemas field for field.
 * Datetimes travel as ISO-8601 UTC strings; dates as "YYYY-MM-DD"; times as "HH:MM:SS".
 */

export type TaskCategory = "exam" | "assignment" | "quiz" | "lab_record" | "project" | "personal_study";
export type Priority = 1 | 2 | 3 | 4;
export type Difficulty = 1 | 2 | 3 | 4 | 5;
export type TaskStatus = "pending" | "in_progress" | "completed";

export const CATEGORY_LABELS: Record<TaskCategory, string> = {
  exam: "Exam",
  assignment: "Assignment",
  quiz: "Quiz",
  lab_record: "Lab record",
  project: "Project",
  personal_study: "Personal study",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  1: "Low",
  2: "Medium",
  3: "High",
  4: "Critical",
};

/** Index 1–8 into the --color-subject-N palette. */
export type SubjectColor = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface SubjectRef {
  id: number;
  name: string;
  color: SubjectColor;
}

export interface TaskSummary {
  id: number;
  title: string;
  category: TaskCategory;
  deadline: string;
  estimated_hours: number;
  difficulty: Difficulty;
  priority: Priority;
  status: TaskStatus;
  subject: SubjectRef | null;
}

/** One recurring class in the weekly timetable. Classes are fixed: no study is planned over them. */
export interface ClassSlot {
  id: number;
  /** 0 = Monday … 6 = Sunday */
  weekday: number;
  start_time: string;
  end_time: string;
  title: string;
  kind: "lecture" | "tutorial" | "lab" | "other";
  subject: SubjectRef | null;
  room: string | null;
  staff: string | null;
}

export interface SemesterRef {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  is_current?: boolean;
}

export interface ProfileSummary {
  name: string;
  college: string | null;
  semester: SemesterRef | null;
}

export type SessionStatus = "planned" | "completed" | "skipped";

export interface PlannedSession {
  id: number;
  task_id: number;
  task_title: string;
  subject: SubjectRef | null;
  starts_at: string;
  ends_at: string;
  status: SessionStatus;
}

export interface FocusItem {
  task: TaskSummary;
  score?: number;
  /** Short, human reasons produced by the backend, e.g. "Due tomorrow", "Unlocks 2 tasks". */
  reasons: string[];
}

export type AlertLevel = "info" | "warning" | "critical";

export interface AcademicAlert {
  id: string;
  level: AlertLevel;
  title: string;
  detail: string;
}

export type WorkloadLevel = "light" | "balanced" | "heavy" | "overloaded";

export interface WorkloadSnapshot {
  level: WorkloadLevel;
  horizon_days: number;
  required_hours: number;
  available_hours: number;
}

export interface OverviewStats {
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  completion_rate: number;
  studied_hours_week: number;
  planned_hours_week: number;
}

export interface OverviewData {
  generated_at?: string;
  profile: ProfileSummary;
  stats: OverviewStats;
  focus: FocusItem[];
  today_sessions: PlannedSession[];
  upcoming: TaskSummary[];
  workload: WorkloadSnapshot;
  alerts: AcademicAlert[];
}

// ---------- profile & setup ----------

export const CATEGORIES = Object.keys(CATEGORY_LABELS) as TaskCategory[];

export interface Profile {
  id: number;
  name: string;
  college: string | null;
  timezone: string;
  week_starts_on: 0 | 1;
  onboarded_at: string;
  semester: SemesterRef | null;
}

export interface AvailabilityDay {
  /** 0 = Monday … 6 = Sunday */
  weekday: number;
  is_available: boolean;
  start_time: string;
  end_time: string;
}

export interface AvailabilityInput {
  days: AvailabilityDay[];
  session_minutes: number;
  break_minutes: number;
  max_daily_hours: number;
}

export interface Availability extends AvailabilityInput {
  weekly_capacity_hours: number;
}

export interface OnboardingInput {
  name: string;
  college: string | null;
  timezone: string;
  week_starts_on: 0 | 1;
  semester: { name: string; start_date: string; end_date: string };
  subjects: { name: string }[];
  availability: AvailabilityInput;
}

export interface Subject extends SubjectRef {
  code: string | null;
  task_count: number;
  pending_count: number;
}

export interface TopicNode {
  id: number;
  name: string;
  parent_id: number | null;
  children: TopicNode[];
}

// ---------- tasks ----------

export interface Task extends TaskSummary {
  description: string;
  actual_hours: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  topic_id: number | null;
  prerequisite_ids: number[];
  dependent_ids: number[];
  is_overdue: boolean;
  is_blocked: boolean;
}

export interface TaskInput {
  title: string;
  description: string;
  subject_id: number | null;
  category: TaskCategory;
  deadline: string;
  estimated_hours: number;
  difficulty: Difficulty;
  priority: Priority;
  status?: TaskStatus;
  prerequisite_ids: number[];
}

export interface StudyLog {
  id: number;
  task_id: number;
  session_id: number | null;
  started_at: string;
  minutes: number;
  note: string;
  created_at: string;
}

export interface GraphData {
  nodes: { task: Task; level: number }[];
  edges: { source: number; target: number }[];
  topological_order: number[];
  cycle: number[] | null;
  redundant_edges: { source: number; target: number }[];
  deadline_conflicts: { prerequisite_id: number; dependent_id: number; message: string }[];
}

// ---------- planner ----------

export interface StudySession extends PlannedSession {
  task_category: TaskCategory;
  source: "generated" | "manual";
  is_locked: boolean;
  explanation: string;
}

export type OutcomeStatus = "scheduled" | "partial" | "unscheduled" | "blocked" | "overdue" | "nothing_to_do";

export interface TaskOutcome {
  task_id: number;
  title: string;
  status: OutcomeStatus;
  needed_hours: number;
  scheduled_hours: number;
  missing_hours: number;
  sessions: number;
  explanation: string;
}

export interface SchedulePreview {
  run_id: number;
  generated_at: string;
  sessions: { task_id: number; task_title: string; subject: SubjectRef | null; starts_at: string; ends_at: string; explanation: string }[];
  kept: StudySession[];
  replaced_count: number;
  outcomes: TaskOutcome[];
  conflicts: string[];
  violations: string[];
  method: string;
}

// ---------- workload ----------

export interface WorkloadData {
  generated_at: string;
  totals: {
    pending_hours: number;
    available_hours: number;
    horizon_days: number;
    horizon_required_hours: number;
    horizon_available_hours: number;
    overdue_hours: number;
    overdue_count: number;
    pressure: number | null;
    level: WorkloadLevel;
    weekly_capacity_hours: number;
  };
  by_subject: { subject: SubjectRef | null; pending_hours: number; estimated_hours: number; logged_hours: number; task_count: number; open_count: number }[];
  weeks: { week_start: string; label: string; required_hours: number; available_hours: number; planned_hours: number; deadlines: number; by_category: Partial<Record<TaskCategory, number>> }[];
  history: { week_start: string; label: string; logged_hours: number; completed_tasks: number }[];
  pressure_points: { task_id: number; title: string; deadline: string; required_hours: number; available_hours: number; shortfall_hours: number }[];
  overdue: { task_id: number; title: string; deadline: string; remaining_hours: number; days_overdue: number; subject: SubjectRef | null }[];
  estimate_accuracy: { tasks: number; estimated_hours: number; actual_hours: number; ratio: number } | null;
  warnings: { level: "warning" | "critical"; title: string; detail: string }[];
  suggestions: { title: string; detail: string }[];
}
