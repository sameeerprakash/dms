/**
 * DEV ONLY. Sample props for reviewing the populated Overview layout in the UI gallery.
 * Never imported by product routes, and the gallery route is compiled out of production builds.
 */
import { addDays, startOfDay } from "@/lib/calendar";
import type { OverviewData, SubjectRef, TaskSummary } from "@/types/domain";

const dbms: SubjectRef = { id: 1, name: "Database Systems", color: 1 };
const dms: SubjectRef = { id: 2, name: "Discrete Mathematics", color: 5 };
const os: SubjectRef = { id: 3, name: "Operating Systems", color: 2 };
const cn: SubjectRef = { id: 4, name: "Computer Networks", color: 3 };

const at = (base: Date, dayOffset: number, hours: number, minutes = 0) => {
  const d = addDays(startOfDay(base), dayOffset);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
};

export function sampleTasks(now: Date): TaskSummary[] {
  return [
    { id: 1, title: "Normalization worksheet (1NF–BCNF)", category: "assignment", deadline: at(now, 1, 23, 59), estimated_hours: 3, difficulty: 3, priority: 3, status: "pending", subject: dbms },
    { id: 2, title: "Graph theory quiz prep", category: "quiz", deadline: at(now, 2, 10), estimated_hours: 2.5, difficulty: 4, priority: 3, status: "pending", subject: dms },
    { id: 3, title: "Process scheduling lab record", category: "lab_record", deadline: at(now, 0, 21), estimated_hours: 1.5, difficulty: 2, priority: 4, status: "pending", subject: os },
    { id: 4, title: "Subnetting problem set", category: "assignment", deadline: at(now, -1, 17), estimated_hours: 2, difficulty: 3, priority: 2, status: "pending", subject: cn },
    { id: 5, title: "Mid-semester exam: DBMS", category: "exam", deadline: at(now, 9, 9, 30), estimated_hours: 12, difficulty: 4, priority: 4, status: "pending", subject: dbms },
    { id: 6, title: "Read chapter 6: deadlocks", category: "personal_study", deadline: at(now, 4, 20), estimated_hours: 1, difficulty: 2, priority: 1, status: "completed", subject: os },
  ];
}

export function sampleOverview(now: Date): OverviewData {
  const tasks = sampleTasks(now);
  const byId = (id: number) => tasks.find((t) => t.id === id)!;
  return {
    profile: {
      name: "Aarav Sharma",
      college: "Sample Institute of Technology",
      semester: { id: 1, name: "Semester 4", start_date: at(now, -100, 0), end_date: at(now, 30, 0) },
    },
    stats: { total: 23, completed: 14, pending: 9, overdue: 1, completion_rate: 14 / 23, studied_hours_week: 6.5, planned_hours_week: 11 },
    focus: [
      { task: byId(3), reasons: ["Due today", "Critical priority"] },
      { task: byId(1), reasons: ["Due tomorrow", "Unlocks 1 task"] },
      { task: byId(2), reasons: ["Hard topic", "Only 3 h of slack"] },
    ],
    today_sessions: [
      { id: 1, task_id: 3, task_title: "Process scheduling lab record", subject: os, starts_at: at(now, 0, 16), ends_at: at(now, 0, 16, 50), status: "completed" },
      { id: 2, task_id: 1, task_title: "Normalization worksheet (1NF–BCNF)", subject: dbms, starts_at: at(now, 0, 17), ends_at: at(now, 0, 17, 50), status: "planned" },
      { id: 3, task_id: 2, task_title: "Graph theory quiz prep", subject: dms, starts_at: at(now, 0, 18, 30), ends_at: at(now, 0, 19, 20), status: "planned" },
      { id: 4, task_id: 2, task_title: "Graph theory quiz prep", subject: dms, starts_at: at(now, 0, 19, 30), ends_at: at(now, 0, 20, 20), status: "planned" },
    ],
    upcoming: [byId(3), byId(1), byId(2), byId(5)],
    workload: { level: "heavy", horizon_days: 14, required_hours: 31, available_hours: 34 },
    alerts: [
      { id: "overdue-4", level: "critical", title: "Subnetting problem set is overdue", detail: "It was due yesterday at 17:00. Finish it or move the deadline." },
      { id: "exam-5", level: "warning", title: "DBMS mid-sem needs 12 h", detail: "Only 9 days left, and 4 other deadlines fall before it." },
    ],
  };
}
