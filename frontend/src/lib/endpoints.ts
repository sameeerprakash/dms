/** Typed wrappers for every backend endpoint the UI uses. */
import { http } from "./api";
import type {
  ClassSlot,
  Availability,
  AvailabilityInput,
  GraphData,
  OnboardingInput,
  OverviewData,
  Profile,
  SchedulePreview,
  SemesterRef,
  StudyLog,
  StudySession,
  Subject,
  Task,
  TaskInput,
  TaskStatus,
  TopicNode,
  WorkloadData,
} from "@/types/domain";

export interface TaskFilters {
  status?: "all" | "active" | "completed";
  overdue?: boolean;
  category?: string;
  subject_id?: number;
  q?: string;
  sort?: "deadline" | "priority" | "created" | "title";
}

function query(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "" && value !== false) search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const endpoints = {
  // profile & setup
  me: () => http.get<Profile>("/me"),
  updateMe: (data: Partial<Pick<Profile, "name" | "college" | "timezone" | "week_starts_on">>) => http.patch<Profile>("/me", data),
  onboard: (data: OnboardingInput) => http.post<Profile>("/onboarding", data),
  seedDemo: (timezone: string) => http.post<Profile>("/demo/seed", { timezone }),
  resetAll: () => http.post<null>("/demo/reset", { confirm: "DELETE EVERYTHING" }),
  semesters: () => http.get<SemesterRef[]>("/semesters"),
  updateSemester: (id: number, data: Partial<Pick<SemesterRef, "name" | "start_date" | "end_date">>) =>
    http.patch<SemesterRef>(`/semesters/${id}`, data),
  availability: () => http.get<Availability>("/availability"),
  setAvailability: (data: AvailabilityInput) => http.put<Availability>("/availability", data),

  // subjects
  subjects: () => http.get<Subject[]>("/subjects"),
  classes: () => http.get<ClassSlot[]>("/classes"),
  createSubject: (data: { name: string; code?: string | null; color?: number }) => http.post<Subject>("/subjects", data),
  updateSubject: (id: number, data: { name?: string; code?: string | null; color?: number }) => http.patch<Subject>(`/subjects/${id}`, data),
  deleteSubject: (id: number) => http.delete(`/subjects/${id}`),
  topics: (subjectId: number) => http.get<TopicNode[]>(`/subjects/${subjectId}/topics`),
  createTopic: (subjectId: number, data: { name: string; parent_id: number | null }) => http.post<TopicNode>(`/subjects/${subjectId}/topics`, data),
  deleteTopic: (id: number) => http.delete(`/topics/${id}`),

  // tasks
  tasks: (filters: TaskFilters = {}) => http.get<Task[]>(`/tasks${query({ ...filters })}`),
  createTask: (data: TaskInput) => http.post<Task>("/tasks", data),
  updateTask: (id: number, data: Partial<TaskInput> & { status?: TaskStatus }) => http.patch<Task>(`/tasks/${id}`, data),
  deleteTask: (id: number) => http.delete(`/tasks/${id}`),
  setCompleted: (id: number, completed: boolean) => http.post<Task>(`/tasks/${id}/complete`, { completed }),
  addDependency: (taskId: number, dependsOnId: number) => http.post<Task>(`/tasks/${taskId}/dependencies`, { depends_on_id: dependsOnId }),
  removeDependency: (taskId: number, dependsOnId: number) => http.delete<Task>(`/tasks/${taskId}/dependencies/${dependsOnId}`),
  logs: (taskId: number) => http.get<StudyLog[]>(`/tasks/${taskId}/logs`),
  addLog: (taskId: number, data: { started_at: string; minutes: number; note?: string }) => http.post<StudyLog>(`/tasks/${taskId}/logs`, data),
  deleteLog: (taskId: number, logId: number) => http.delete(`/tasks/${taskId}/logs/${logId}`),
  graph: () => http.get<GraphData>("/graph"),

  // insights
  overview: () => http.get<OverviewData>("/analytics/overview"),
  workload: () => http.get<WorkloadData>("/analytics/workload"),

  // planner
  previewSchedule: () => http.post<SchedulePreview>("/schedule/preview"),
  applySchedule: (runId: number) => http.post<{ created: number; removed: number }>("/schedule/apply", { run_id: runId }),
  sessions: (start: Date, end: Date) => http.get<StudySession[]>(`/sessions${query({ start: start.toISOString(), end: end.toISOString() })}`),
  createSession: (data: { task_id: number; starts_at: string; ends_at: string }) => http.post<StudySession>("/sessions", data),
  updateSession: (id: number, data: Partial<{ task_id: number; starts_at: string; ends_at: string; status: string; is_locked: boolean }>) =>
    http.patch<StudySession>(`/sessions/${id}`, data),
  deleteSession: (id: number) => http.delete(`/sessions/${id}`),
};
